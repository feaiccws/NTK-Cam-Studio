package com.ntk.camstudio.protocol

import kotlinx.serialization.Serializable

const val CLASSROOM_PROTOCOL_VERSION = 1
const val PROJECT_BUNDLE_FORMAT = "ntk-cam-studio-project"
const val PROJECT_BUNDLE_VERSION = 1

@Serializable
enum class LayoutMode {
    PIP,
    SIDE_BY_SIDE,
    SCREEN_ONLY,
    CAMERA_ONLY
}

@Serializable
enum class AutoZoomMode {
    OFF,
    SUBTLE,
    DYNAMIC
}

@Serializable
enum class CoPilotAction {
    PREV_SLIDE,
    NEXT_SLIDE,
    GOTO_SLIDE,
    TOGGLE_FACE
}

@Serializable
data class ZoomKeyframe(
    val id: String,
    val startSec: Double,
    val endSec: Double,
    val x: Double,
    val y: Double,
    val scale: Double,
    val label: String? = null
)

@Serializable
data class TakeChapter(
    val id: String,
    val title: String,
    val timeSec: Double,
    val slideIndex: Int? = null
)

@Serializable
data class TakeBubbleReframe(
    val shape: String = "circle",
    val x: Double = 0.86,
    val y: Double = 0.77,
    val scale: Double = 0.28
)

@Serializable
data class TakeMetadata(
    val chapters: List<TakeChapter> = emptyList(),
    val zoomKeyframes: List<ZoomKeyframe> = emptyList(),
    val reframeBubble: TakeBubbleReframe = TakeBubbleReframe(),
    val transcriptNotes: String = ""
)

@Serializable
data class ClassroomStageSync(
    val slideIndex: Int = 0,
    val slideCount: Int = 1,
    val slideTitle: String = "Live Stage",
    val slideNotes: String = "",
    val layout: String = "pip",
    val faceVisible: Boolean = true,
    val sourceMode: String = "slides",
    val previewDataUrl: String? = null,
    val updatedAt: Long = 0L
)

@Serializable
data class ClassroomParticipant(
    val clientId: String,
    val name: String,
    val role: String,
    val handRaised: Boolean = false,
    val isCoPilot: Boolean = false
)

@Serializable
data class CoPilotActionFrame(
    val protocolVersion: Int = CLASSROOM_PROTOCOL_VERSION,
    val type: String = "copilot:action",
    val action: String,
    val slideIndex: Int? = null
)

object RoomCodeFormatter {
    private const val ALLOWED = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"

    fun normalize(raw: String): String {
        val cleaned = raw.uppercase().filter { it in ALLOWED }.take(6)
        return if (cleaned.length > 3) "${cleaned.take(3)}-${cleaned.drop(3)}" else cleaned
    }
}
