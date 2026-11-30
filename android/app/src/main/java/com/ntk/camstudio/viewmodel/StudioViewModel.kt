package com.ntk.camstudio.viewmodel

import androidx.lifecycle.ViewModel
import com.ntk.camstudio.protocol.AutoZoomMode
import com.ntk.camstudio.protocol.LayoutMode
import com.ntk.camstudio.protocol.RoomCodeFormatter
import com.ntk.camstudio.protocol.TakeChapter
import com.ntk.camstudio.protocol.TakeMetadata
import com.ntk.camstudio.protocol.ZoomKeyframe
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update

enum class WorkspaceMode { STAGE, SLIDES, TAKES }

enum class InstantPreset(val label: String, val readout: String) {
    SOLO_EXPLAINER("Solo Explainer", "16:9 · PiP · Auto-Zoom Subtle"),
    SLIDE_WALKTHROUGH("Slide Walkthrough", "16:9 · Split · Auto-Zoom Dynamic"),
    LIVE_CLASS("Live Class", "16:9 · PiP · Lower-Third On"),
    CAMERA_ONLY("Cam Only", "16:9 · Full Camera · Clean")
}

data class SlideItemState(
    val id: String,
    val title: String,
    val notes: String = ""
)

data class TakeRecordState(
    val id: String,
    val label: String,
    val durationSec: Double,
    val metadata: TakeMetadata = TakeMetadata()
)

data class StudioUiState(
    val darkTheme: Boolean = true,
    val workspaceMode: WorkspaceMode = WorkspaceMode.STAGE,
    val projectTitle: String = "Product Launch Keynote",
    val aspectRatio: String = "16:9",
    val resolution: String = "1080p",
    val layout: LayoutMode = LayoutMode.PIP,
    val autoZoomMode: AutoZoomMode = AutoZoomMode.SUBTLE,
    val activePreset: InstantPreset? = InstantPreset.SOLO_EXPLAINER,
    val stagingEnabled: Boolean = false,
    val stagedSlideIndex: Int = 0,
    val stagedLayout: LayoutMode = LayoutMode.PIP,
    val slides: List<SlideItemState> = listOf(
        SlideItemState("s1", "Welcome & Overview", "Introduce the core topic and agenda."),
        SlideItemState("s2", "Live Walkthrough", "Demonstrate the workflow step by step."),
        SlideItemState("s3", "Key Takeaways", "Recap milestones and next steps.")
    ),
    val activeSlideIndex: Int = 0,
    val cameraEnabled: Boolean = true,
    val micEnabled: Boolean = true,
    val noiseGateEnabled: Boolean = true,
    val noiseGateThresholdDb: Int = -42,
    val targetPeakDbfs: Int = -3,
    val isRecording: Boolean = false,
    val thermalThrottled: Boolean = false,
    val classroomCode: String = "",
    val takes: List<TakeRecordState> = emptyList()
)

class StudioViewModel : ViewModel() {
    private val _uiState = MutableStateFlow(StudioUiState())
    val uiState: StateFlow<StudioUiState> = _uiState.asStateFlow()

    fun setWorkspaceMode(mode: WorkspaceMode) {
        _uiState.update { it.copy(workspaceMode = mode) }
    }

    fun toggleTheme() {
        _uiState.update { it.copy(darkTheme = !it.darkTheme) }
    }

    fun applyInstantPreset(preset: InstantPreset) {
        _uiState.update { state ->
            when (preset) {
                InstantPreset.SOLO_EXPLAINER -> state.copy(
                    activePreset = preset,
                    layout = LayoutMode.PIP,
                    autoZoomMode = AutoZoomMode.SUBTLE,
                    cameraEnabled = true
                )
                InstantPreset.SLIDE_WALKTHROUGH -> state.copy(
                    activePreset = preset,
                    layout = LayoutMode.SIDE_BY_SIDE,
                    autoZoomMode = AutoZoomMode.DYNAMIC,
                    cameraEnabled = true
                )
                InstantPreset.LIVE_CLASS -> state.copy(
                    activePreset = preset,
                    layout = LayoutMode.PIP,
                    autoZoomMode = AutoZoomMode.OFF,
                    cameraEnabled = true
                )
                InstantPreset.CAMERA_ONLY -> state.copy(
                    activePreset = preset,
                    layout = LayoutMode.CAMERA_ONLY,
                    autoZoomMode = AutoZoomMode.OFF,
                    cameraEnabled = true
                )
            }
        }
    }

    fun selectSlide(index: Int) {
        _uiState.update { state ->
            val clamped = index.coerceIn(0, (state.slides.size - 1).coerceAtLeast(0))
            if (state.stagingEnabled) {
                state.copy(stagedSlideIndex = clamped)
            } else {
                state.copy(activeSlideIndex = clamped)
            }
        }
    }

    fun setLayout(layout: LayoutMode) {
        _uiState.update { state ->
            if (state.stagingEnabled) {
                state.copy(stagedLayout = layout)
            } else {
                state.copy(layout = layout)
            }
        }
    }

    fun toggleStagingMode() {
        _uiState.update { state ->
            val next = !state.stagingEnabled
            state.copy(
                stagingEnabled = next,
                stagedSlideIndex = state.activeSlideIndex,
                stagedLayout = state.layout
            )
        }
    }

    fun pushStagedLive() {
        _uiState.update { state ->
            state.copy(
                activeSlideIndex = state.stagedSlideIndex,
                layout = state.stagedLayout
            )
        }
    }

    fun setAutoZoomMode(mode: AutoZoomMode) {
        _uiState.update { it.copy(autoZoomMode = mode) }
    }

    fun toggleRecording() {
        _uiState.update { state ->
            if (!state.isRecording) {
                state.copy(isRecording = true)
            } else {
                val takeIndex = state.takes.size + 1
                val newTake = TakeRecordState(
                    id = "take-$takeIndex",
                    label = "Take $takeIndex",
                    durationSec = 14.0,
                    metadata = TakeMetadata(
                        chapters = listOf(
                            TakeChapter(
                                id = "ch-1",
                                title = state.slides.getOrNull(state.activeSlideIndex)?.title ?: "Opening",
                                timeSec = 0.0,
                                slideIndex = state.activeSlideIndex
                            )
                        ),
                        zoomKeyframes = if (state.autoZoomMode != AutoZoomMode.OFF) {
                            listOf(
                                ZoomKeyframe(
                                    id = "zkf-1",
                                    startSec = 2.0,
                                    endSec = 6.0,
                                    x = 0.5,
                                    y = 0.5,
                                    scale = if (state.autoZoomMode == AutoZoomMode.DYNAMIC) 1.72 else 1.35,
                                    label = "Auto-Focus #1"
                                )
                            )
                        } else emptyList()
                    )
                )
                state.copy(
                    isRecording = false,
                    takes = listOf(newTake) + state.takes,
                    workspaceMode = WorkspaceMode.TAKES
                )
            }
        }
    }

    fun updateClassroomCode(raw: String) {
        _uiState.update { it.copy(classroomCode = RoomCodeFormatter.normalize(raw)) }
    }

    fun setThermalThrottled(throttled: Boolean) {
        _uiState.update { it.copy(thermalThrottled = throttled) }
    }
}
