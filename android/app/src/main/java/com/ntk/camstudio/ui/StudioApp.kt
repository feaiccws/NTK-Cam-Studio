package com.ntk.camstudio.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.unit.dp
import com.ntk.camstudio.protocol.AutoZoomMode
import com.ntk.camstudio.protocol.LayoutMode
import com.ntk.camstudio.ui.theme.NtkStudioTheme
import com.ntk.camstudio.viewmodel.InstantPreset
import com.ntk.camstudio.viewmodel.StudioViewModel
import com.ntk.camstudio.viewmodel.WorkspaceMode

@Composable
fun StudioApp(
    viewModel: StudioViewModel,
    onRequestScreenCapture: () -> Unit
) {
    val state by viewModel.uiState.collectAsState()

    NtkStudioTheme(darkTheme = state.darkTheme) {
        Scaffold(
            containerColor = MaterialTheme.colorScheme.background,
            topBar = {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 16.dp, vertical = 12.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column {
                        Text(
                            text = "NTK Cam Studio",
                            style = MaterialTheme.typography.titleMedium,
                            color = MaterialTheme.colorScheme.onBackground
                        )
                        Text(
                            text = "${state.aspectRatio} • ${state.resolution} • ${state.targetPeakDbfs} dB • Gate ${state.noiseGateThresholdDb} dBFS",
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                    OutlinedButton(onClick = { viewModel.toggleTheme() }) {
                        Text(if (state.darkTheme) "Noir" else "Daylight")
                    }
                }
            },
            bottomBar = {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(MaterialTheme.colorScheme.surface)
                        .padding(horizontal = 12.dp, vertical = 10.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    WorkspaceMode.entries.forEach { mode ->
                        FilterChip(
                            selected = state.workspaceMode == mode,
                            onClick = { viewModel.setWorkspaceMode(mode) },
                            label = {
                                Text(
                                    when (mode) {
                                        WorkspaceMode.STAGE -> "Stage"
                                        WorkspaceMode.SLIDES -> "Slide Studio"
                                        WorkspaceMode.TAKES -> "Takes (${state.takes.size})"
                                    }
                                )
                            }
                        )
                    }
                    Button(
                        onClick = { viewModel.toggleRecording() },
                        colors = ButtonDefaults.buttonColors(
                            containerColor = MaterialTheme.colorScheme.error
                        )
                    ) {
                        Text(if (state.isRecording) "Stop" else "Rec")
                    }
                }
            }
        ) { innerPadding ->
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(innerPadding)
                    .padding(horizontal = 16.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                if (state.thermalThrottled) {
                    Card(
                        colors = CardDefaults.cardColors(
                            containerColor = MaterialTheme.colorScheme.tertiary.copy(alpha = 0.16f)
                        ),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Text(
                            text = "Thermal Guardrail Active — segmentation scaled down to protect stability.",
                            modifier = Modifier.padding(10.dp),
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onBackground
                        )
                    }
                }

                when (state.workspaceMode) {
                    WorkspaceMode.STAGE -> {
                        if (state.stagingEnabled) {
                            Card(
                                colors = CardDefaults.cardColors(
                                    containerColor = MaterialTheme.colorScheme.surface
                                ),
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .padding(12.dp),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Text(
                                        text = "Program: S${state.activeSlideIndex + 1} → Staged: S${state.stagedSlideIndex + 1} (${state.stagedLayout.name})",
                                        style = MaterialTheme.typography.labelSmall
                                    )
                                    Button(onClick = { viewModel.pushStagedLive() }) {
                                        Text("Push Live")
                                    }
                                }
                            }
                        }

                        // Centerpiece 16:9 Stage Viewport
                        Box(
                            modifier = Modifier
                                .fillMaxWidth()
                                .aspectRatio(16f / 9f)
                                .clip(RoundedCornerShape(18.dp))
                                .background(MaterialTheme.colorScheme.surfaceVariant)
                                .border(
                                    width = 1.dp,
                                    color = MaterialTheme.colorScheme.primary.copy(alpha = 0.35f),
                                    shape = RoundedCornerShape(18.dp)
                                )
                                .padding(16.dp)
                        ) {
                            val activeSlide = state.slides.getOrNull(state.activeSlideIndex)
                            Column(modifier = Modifier.align(Alignment.CenterStart)) {
                                Text(
                                    text = activeSlide?.title ?: "Live Stage",
                                    style = MaterialTheme.typography.titleMedium
                                )
                                Spacer(modifier = Modifier.height(4.dp))
                                Text(
                                    text = "Layout: ${state.layout.name} · Auto-Zoom: ${state.autoZoomMode.name}",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }
                            if (state.cameraEnabled && state.layout != LayoutMode.SCREEN_ONLY) {
                                Box(
                                    modifier = Modifier
                                        .align(Alignment.BottomEnd)
                                        .clip(RoundedCornerShape(999.dp))
                                        .background(MaterialTheme.colorScheme.primary.copy(alpha = 0.25f))
                                        .border(
                                            2.dp,
                                            MaterialTheme.colorScheme.primary,
                                            RoundedCornerShape(999.dp)
                                        )
                                        .padding(horizontal = 14.dp, vertical = 10.dp)
                                ) {
                                    Text("CAM", style = MaterialTheme.typography.labelSmall)
                                }
                            }
                        }

                        // Instant-Polish Presets
                        LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            items(InstantPreset.entries) { preset ->
                                FilterChip(
                                    selected = state.activePreset == preset,
                                    onClick = { viewModel.applyInstantPreset(preset) },
                                    label = { Text(preset.label) }
                                )
                            }
                        }

                        // Auto-Zoom, Staging & Screen Capture controls
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            AutoZoomMode.entries.forEach { mode ->
                                FilterChip(
                                    selected = state.autoZoomMode == mode,
                                    onClick = { viewModel.setAutoZoomMode(mode) },
                                    label = { Text("Zoom ${mode.name}") }
                                )
                            }
                        }

                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            OutlinedButton(
                                onClick = { viewModel.toggleStagingMode() },
                                modifier = Modifier.weight(1f)
                            ) {
                                Text(if (state.stagingEnabled) "Exit Staging" else "Preview Staging")
                            }
                            Button(
                                onClick = onRequestScreenCapture,
                                modifier = Modifier.weight(1f)
                            ) {
                                Text("Share Screen")
                            }
                        }
                    }

                    WorkspaceMode.SLIDES -> {
                        LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            itemsIndexed(state.slides) { index, slide ->
                                Card(
                                    onClick = { viewModel.selectSlide(index) },
                                    colors = CardDefaults.cardColors(
                                        containerColor = if (index == state.activeSlideIndex)
                                            MaterialTheme.colorScheme.primary.copy(alpha = 0.18f)
                                        else MaterialTheme.colorScheme.surface
                                    ),
                                    modifier = Modifier.fillMaxWidth()
                                ) {
                                    Column(modifier = Modifier.padding(14.dp)) {
                                        Text(
                                            text = "Slide ${index + 1} · ${slide.title}",
                                            style = MaterialTheme.typography.bodyMedium
                                        )
                                        Text(
                                            text = slide.notes,
                                            style = MaterialTheme.typography.labelSmall,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant
                                        )
                                    }
                                }
                            }
                        }
                    }

                    WorkspaceMode.TAKES -> {
                        if (state.takes.isEmpty()) {
                            Text(
                                text = "Tap Rec on the Stage to capture a take with chapters and zoom keyframes.",
                                style = MaterialTheme.typography.bodyMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        } else {
                            LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                items(state.takes) { take ->
                                    Card(
                                        colors = CardDefaults.cardColors(
                                            containerColor = MaterialTheme.colorScheme.surface
                                        ),
                                        modifier = Modifier.fillMaxWidth()
                                    ) {
                                        Column(modifier = Modifier.padding(14.dp)) {
                                            Text(take.label, style = MaterialTheme.typography.titleMedium)
                                            Text(
                                                text = "${take.durationSec}s · ${take.metadata.chapters.size} chapters · ${take.metadata.zoomKeyframes.size} zoom keyframes",
                                                style = MaterialTheme.typography.labelSmall,
                                                color = MaterialTheme.colorScheme.onSurfaceVariant
                                            )
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}
