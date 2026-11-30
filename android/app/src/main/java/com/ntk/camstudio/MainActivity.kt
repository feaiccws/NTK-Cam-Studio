package com.ntk.camstudio

import android.Manifest
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.media.projection.MediaProjectionManager
import android.os.Build
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.activity.viewModels
import androidx.core.content.ContextCompat
import com.ntk.camstudio.capture.StudioCaptureForegroundService
import com.ntk.camstudio.ui.StudioApp
import com.ntk.camstudio.viewmodel.StudioViewModel

class MainActivity : ComponentActivity() {

    private val studioViewModel: StudioViewModel by viewModels()

    private val runtimePermissionsLauncher = registerForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { _ ->
        // Individual feature toggles check granted state gracefully without crashing on denial
    }

    private val mediaProjectionLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        val data = result.data
        if (result.resultCode == RESULT_OK && data != null) {
            val serviceIntent = Intent(this, StudioCaptureForegroundService::class.java).apply {
                action = StudioCaptureForegroundService.ACTION_START_CAPTURE
                putExtra(StudioCaptureForegroundService.EXTRA_RESULT_CODE, result.resultCode)
                putExtra(StudioCaptureForegroundService.EXTRA_RESULT_DATA, data)
            }
            ContextCompat.startForegroundService(this, serviceIntent)
        }
    }

    private val thermalReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            if (intent?.action == StudioCaptureForegroundService.ACTION_THERMAL_GUARDRAIL) {
                val throttled = intent.getBooleanExtra(
                    StudioCaptureForegroundService.EXTRA_THERMAL_THROTTLED,
                    false
                )
                studioViewModel.setThermalThrottled(throttled)
            }
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        val permissions = buildList {
            add(Manifest.permission.CAMERA)
            add(Manifest.permission.RECORD_AUDIO)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                add(Manifest.permission.POST_NOTIFICATIONS)
            }
        }.toTypedArray()
        runtimePermissionsLauncher.launch(permissions)

        ContextCompat.registerReceiver(
            this,
            thermalReceiver,
            IntentFilter(StudioCaptureForegroundService.ACTION_THERMAL_GUARDRAIL),
            ContextCompat.RECEIVER_NOT_EXPORTED
        )

        setContent {
            StudioApp(
                viewModel = studioViewModel,
                onRequestScreenCapture = { launchMediaProjectionConsent() }
            )
        }
    }

    private fun launchMediaProjectionConsent() {
        val manager = getSystemService(Context.MEDIA_PROJECTION_SERVICE) as MediaProjectionManager
        mediaProjectionLauncher.launch(manager.createScreenCaptureIntent())
    }

    override fun onDestroy() {
        unregisterReceiver(thermalReceiver)
        super.onDestroy()
    }
}
