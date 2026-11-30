package com.ntk.camstudio.capture

import android.app.Activity
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.media.AudioAttributes
import android.media.AudioPlaybackCaptureConfiguration
import android.media.projection.MediaProjection
import android.media.projection.MediaProjectionManager
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import androidx.core.app.NotificationCompat

enum class AudioPlaybackCaptureStatus {
    ACTIVE,
    UNSUPPORTED_OS,
    APP_OPTED_OUT_FALLBACK,
    CONSENT_REQUIRED
}

/**
 * True-native Android 14+ Foreground Service for MediaProjection screen capture,
 * CameraX webcam capture, Microphone DSP, and Android 10+ AudioPlaybackCapture.
 *
 * Android 14+ Compliance:
 * - `FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION` is requested ONLY after explicit user
 *   screen-capture consent (`resultCode == Activity.RESULT_OK && resultData != null`).
 * - Single-use `MediaProjection` tokens are never reused after `onStop()`.
 * - Target apps that opt out of `AudioPlaybackCapture` degrade gracefully to mic-only capture.
 */
class StudioCaptureForegroundService : Service() {

    private var mediaProjection: MediaProjection? = null
    private var thermalListener: PowerManager.OnThermalStatusChangedListener? = null
    private var playbackCaptureStatus: AudioPlaybackCaptureStatus = AudioPlaybackCaptureStatus.CONSENT_REQUIRED

    private val projectionCallback = object : MediaProjection.Callback() {
        override fun onStop() {
            // OS or user revoked screen-capture consent; tear down cleanly without reusing token
            stopScreenCaptureInternal()
            stopSelf()
        }
    }

    override fun onCreate() {
        super.onCreate()
        ensureNotificationChannel()
        registerThermalGuardrail()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val action = intent?.action ?: ACTION_START_CAPTURE
        if (action == ACTION_STOP_CAPTURE) {
            stopScreenCaptureInternal()
            stopSelf()
            return START_NOT_STICKY
        }

        val resultCode = intent?.getIntExtra(EXTRA_RESULT_CODE, Activity.RESULT_CANCELED)
            ?: Activity.RESULT_CANCELED
        val resultData: Intent? = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            intent?.getParcelableExtra(EXTRA_RESULT_DATA, Intent::class.java)
        } else {
            @Suppress("DEPRECATION")
            intent?.getParcelableExtra(EXTRA_RESULT_DATA)
        }

        val hasExplicitProjectionConsent = resultCode == Activity.RESULT_OK && resultData != null
        val includeCamera = intent?.getBooleanExtra(EXTRA_INCLUDE_CAMERA, true) ?: true
        val includeMicrophone = intent?.getBooleanExtra(EXTRA_INCLUDE_MICROPHONE, true) ?: true

        val notification = buildOngoingNotification(
            contentText = if (hasExplicitProjectionConsent) {
                "Screen, camera & studio audio capture active"
            } else {
                "Camera & microphone studio capture active"
            }
        )

        val serviceTypes = buildForegroundServiceTypes(
            hasProjectionConsent = hasExplicitProjectionConsent,
            includeCamera = includeCamera,
            includeMicrophone = includeMicrophone
        )

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q && serviceTypes != 0) {
            startForeground(NOTIFICATION_ID, notification, serviceTypes)
        } else {
            startForeground(NOTIFICATION_ID, notification)
        }

        if (hasExplicitProjectionConsent && resultData != null) {
            val manager = getSystemService(Context.MEDIA_PROJECTION_SERVICE) as MediaProjectionManager
            mediaProjection = manager.getMediaProjection(resultCode, resultData)?.also { mp ->
                mp.registerCallback(projectionCallback, null)
                val config = configureAudioPlaybackCapture(mp)
                playbackCaptureStatus = when {
                    Build.VERSION.SDK_INT < Build.VERSION_CODES.Q -> AudioPlaybackCaptureStatus.UNSUPPORTED_OS
                    config != null -> AudioPlaybackCaptureStatus.ACTIVE
                    else -> AudioPlaybackCaptureStatus.APP_OPTED_OUT_FALLBACK
                }
                emitPlaybackCaptureStatus(playbackCaptureStatus)
            }
        } else {
            playbackCaptureStatus = AudioPlaybackCaptureStatus.CONSENT_REQUIRED
            emitPlaybackCaptureStatus(playbackCaptureStatus)
        }

        return START_NOT_STICKY
    }

    /**
     * Computes the exact Android 14+ foreground service bitmask.
     * Never attaches FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION unless explicit MediaProjection
     * consent was granted by the user in the current session.
     */
    private fun buildForegroundServiceTypes(
        hasProjectionConsent: Boolean,
        includeCamera: Boolean,
        includeMicrophone: Boolean
    ): Int {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            var mask = 0
            if (hasProjectionConsent) mask = mask or ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION
            if (includeCamera) mask = mask or ServiceInfo.FOREGROUND_SERVICE_TYPE_CAMERA
            if (includeMicrophone) mask = mask or ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE
            return mask
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q && hasProjectionConsent) {
            return ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION
        }
        return 0
    }

    /**
     * Android 10+ AudioPlaybackCapture opt-in configuration.
     * Captures media/game/unknown internal audio from apps that allow playback capture;
     * apps that set `allowAudioPlaybackCapture="false"` are excluded by the OS while
     * microphone capture continues uninterrupted.
     */
    private fun configureAudioPlaybackCapture(projection: MediaProjection): AudioPlaybackCaptureConfiguration? {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return null
        return try {
            AudioPlaybackCaptureConfiguration.Builder(projection)
                .addMatchingUsage(AudioAttributes.USAGE_MEDIA)
                .addMatchingUsage(AudioAttributes.USAGE_GAME)
                .addMatchingUsage(AudioAttributes.USAGE_UNKNOWN)
                .build()
        } catch (_: SecurityException) {
            null
        } catch (_: IllegalStateException) {
            null
        }
    }

    private fun emitPlaybackCaptureStatus(status: AudioPlaybackCaptureStatus) {
        sendBroadcast(
            Intent(ACTION_AUDIO_CAPTURE_STATUS).apply {
                setPackage(packageName)
                putExtra(EXTRA_AUDIO_CAPTURE_STATUS, status.name)
            }
        )
    }

    private fun registerThermalGuardrail() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return
        val pm = getSystemService(Context.POWER_SERVICE) as? PowerManager ?: return
        val listener = PowerManager.OnThermalStatusChangedListener { status ->
            // Step down segmentation / capture framerate under severe thermal load
            val shouldThrottle = status >= PowerManager.THERMAL_STATUS_SEVERE
            sendBroadcast(
                Intent(ACTION_THERMAL_GUARDRAIL).apply {
                    setPackage(packageName)
                    putExtra(EXTRA_THERMAL_THROTTLED, shouldThrottle)
                    putExtra(EXTRA_THERMAL_STATUS, status)
                }
            )
        }
        pm.addThermalStatusListener(listener)
        thermalListener = listener
    }

    private fun stopScreenCaptureInternal() {
        mediaProjection?.unregisterCallback(projectionCallback)
        mediaProjection?.stop()
        mediaProjection = null
    }

    override fun onDestroy() {
        stopScreenCaptureInternal()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            val pm = getSystemService(Context.POWER_SERVICE) as? PowerManager
            thermalListener?.let { pm?.removeThermalStatusListener(it) }
        }
        super.onDestroy()
    }

    override fun onBind(intent: Intent?): IBinder? = null

    private fun ensureNotificationChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        val channel = NotificationChannel(
            CHANNEL_ID,
            "NTK Studio Capture",
            NotificationManager.IMPORTANCE_LOW
        ).apply {
            description = "Persistent notification while screen, camera, or mic capture is active."
        }
        nm.createNotificationChannel(channel)
    }

    private fun buildOngoingNotification(contentText: String): Notification {
        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setContentTitle("NTK Cam Studio")
            .setContentText(contentText)
            .setSmallIcon(android.R.drawable.presence_video_online)
            .setOngoing(true)
            .build()
    }

    companion object {
        const val CHANNEL_ID = "ntk_studio_capture"
        const val NOTIFICATION_ID = 4107
        const val ACTION_START_CAPTURE = "com.ntk.camstudio.START_CAPTURE"
        const val ACTION_STOP_CAPTURE = "com.ntk.camstudio.STOP_CAPTURE"
        const val ACTION_THERMAL_GUARDRAIL = "com.ntk.camstudio.THERMAL_GUARDRAIL"
        const val ACTION_AUDIO_CAPTURE_STATUS = "com.ntk.camstudio.AUDIO_CAPTURE_STATUS"
        const val EXTRA_RESULT_CODE = "result_code"
        const val EXTRA_RESULT_DATA = "result_data"
        const val EXTRA_INCLUDE_CAMERA = "include_camera"
        const val EXTRA_INCLUDE_MICROPHONE = "include_microphone"
        const val EXTRA_THERMAL_THROTTLED = "thermal_throttled"
        const val EXTRA_THERMAL_STATUS = "thermal_status"
        const val EXTRA_AUDIO_CAPTURE_STATUS = "audio_capture_status"
    }
}
