package com.ntk.camstudio

import com.ntk.camstudio.protocol.AutoZoomMode
import com.ntk.camstudio.protocol.CLASSROOM_PROTOCOL_VERSION
import com.ntk.camstudio.protocol.CoPilotActionFrame
import com.ntk.camstudio.protocol.LayoutMode
import com.ntk.camstudio.protocol.RoomCodeFormatter
import com.ntk.camstudio.viewmodel.InstantPreset
import com.ntk.camstudio.viewmodel.StudioViewModel
import com.ntk.camstudio.viewmodel.WorkspaceMode
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ClassroomProtocolTest {

    @Test
    fun normalizesClassroomCodesMatchingWebAndRustClients() {
        assertEquals("AB2-9X", RoomCodeFormatter.normalize("ab20il9x"))
        assertEquals("K7M-4P2", RoomCodeFormatter.normalize("k7m-4p2"))
        assertEquals("ABC", RoomCodeFormatter.normalize("abc"))
    }

    @Test
    fun coPilotFrameUsesProtocolVersionOne() {
        val frame = CoPilotActionFrame(action = "next-slide")
        assertEquals(CLASSROOM_PROTOCOL_VERSION, frame.protocolVersion)
        assertEquals("copilot:action", frame.type)
        assertEquals("next-slide", frame.action)
    }

    @Test
    fun viewModelInstantPresetsAndPreviewStagingWorkDeterministically() {
        val vm = StudioViewModel()

        vm.applyInstantPreset(InstantPreset.SLIDE_WALKTHROUGH)
        assertEquals(LayoutMode.SIDE_BY_SIDE, vm.uiState.value.layout)
        assertEquals(AutoZoomMode.DYNAMIC, vm.uiState.value.autoZoomMode)

        // Stage a slide change without mutating active program slide until Push Live
        vm.toggleStagingMode()
        assertTrue(vm.uiState.value.stagingEnabled)
        vm.selectSlide(2)
        assertEquals(0, vm.uiState.value.activeSlideIndex)
        assertEquals(2, vm.uiState.value.stagedSlideIndex)

        vm.pushStagedLive()
        assertEquals(2, vm.uiState.value.activeSlideIndex)

        // Recording a take creates metadata with chapters + zoom keyframes and opens Takes mode
        vm.toggleRecording()
        assertTrue(vm.uiState.value.isRecording)
        vm.toggleRecording()
        assertFalse(vm.uiState.value.isRecording)
        assertEquals(WorkspaceMode.TAKES, vm.uiState.value.workspaceMode)
        assertEquals(1, vm.uiState.value.takes.size)
        assertEquals(1, vm.uiState.value.takes.first().metadata.zoomKeyframes.size)
    }
}
