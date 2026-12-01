//! NTK Cam Studio — True-Native Desktop Entrypoint (Windows & Linux, zero Electron).
//! Uses `eframe` + `wgpu` for GPU-accelerated rendering and `ntk-core` for 100% protocol
//! and `.ntkstudio.json` compatibility with Web PWA and Native Android builds.

#[allow(dead_code)]
mod audio;
mod capture;
mod compositor;
#[allow(dead_code)]
mod signaling;
#[allow(dead_code)]
mod vcam;

use capture::detect_capture_capabilities;
use compositor::ProgramStageState;
use eframe::egui;
use ntk_core::{AutoZoomMode, LayoutMode};

struct NtkDesktopApp {
    dark_mode: bool,
    stage: ProgramStageState,
    capabilities: capture::CaptureCapabilities,
    status_line: String,
}

impl NtkDesktopApp {
    fn new() -> Self {
        let capabilities = detect_capture_capabilities();
        let status_line = format!(
            "{:?} · {:?} · {}",
            capabilities.display_backend,
            capabilities.audio_backend,
            capabilities.hardware_encoder_hint
        );
        Self {
            dark_mode: true,
            stage: ProgramStageState::default(),
            capabilities,
            status_line,
        }
    }
}

impl eframe::App for NtkDesktopApp {
    fn update(&mut self, ctx: &egui::Context, _frame: &mut eframe::Frame) {
        // Apply Studio Noir (#0B0C10) or Daylight Atelier (#F5F4F0)
        let mut visuals = if self.dark_mode {
            egui::Visuals::dark()
        } else {
            egui::Visuals::light()
        };
        visuals.panel_fill = if self.dark_mode {
            egui::Color32::from_rgb(11, 12, 16)
        } else {
            egui::Color32::from_rgb(245, 244, 240)
        };
        ctx.set_visuals(visuals);

        egui::TopBottomPanel::top("studio_header").show(ctx, |ui| {
            ui.horizontal(|ui| {
                ui.heading("NTK Cam Studio Native");
                ui.separator();
                ui.monospace(format!(
                    "{}×{} · {:?} · Auto-Zoom {:?}",
                    self.stage.width,
                    self.stage.height,
                    self.stage.layout,
                    self.stage.auto_zoom.mode
                ));
                ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                    if ui
                        .button(if self.dark_mode { "Daylight" } else { "Studio Noir" })
                        .clicked()
                    {
                        self.dark_mode = !self.dark_mode;
                    }
                    if ui
                        .selectable_label(self.stage.staging_enabled, "Preview / Program")
                        .clicked()
                    {
                        self.stage.staging_enabled = !self.stage.staging_enabled;
                    }
                });
            });
        });

        egui::TopBottomPanel::bottom("studio_dock").show(ctx, |ui| {
            ui.horizontal(|ui| {
                for (label, layout) in [
                    ("1 PiP", LayoutMode::Pip),
                    ("2 Split", LayoutMode::SideBySide),
                    ("3 Slides", LayoutMode::ScreenOnly),
                    ("4 Cam", LayoutMode::CameraOnly),
                ] {
                    if ui.selectable_label(self.stage.layout == layout, label).clicked() {
                        if self.stage.staging_enabled {
                            self.stage.staged_layout = layout;
                        } else {
                            self.stage.layout = layout;
                        }
                    }
                }
                ui.separator();
                for (label, mode) in [
                    ("Zoom Off", AutoZoomMode::Off),
                    ("Subtle", AutoZoomMode::Subtle),
                    ("Dynamic", AutoZoomMode::Dynamic),
                ] {
                    if ui
                        .selectable_label(self.stage.auto_zoom.mode == mode, label)
                        .clicked()
                    {
                        self.stage.auto_zoom.mode = mode;
                    }
                }
                if self.stage.staging_enabled && ui.button("Push Live (Cut)").clicked() {
                    self.stage.push_staged_live();
                }
            });
        });

        egui::CentralPanel::default().show(ctx, |ui| {
            ui.vertical_centered(|ui| {
                ui.add_space(16.0);
                ui.label("GPU Stage Compositor Ready (wgpu)");
                ui.monospace(&self.status_line);
                let rect = self.stage.compute_primary_content_rect();
                ui.monospace(format!(
                    "Primary Surface: {:.0}×{:.0} @ ({:.0}, {:.0}) · Slide #{}",
                    rect.width,
                    rect.height,
                    rect.x,
                    rect.y,
                    self.stage.active_slide_index + 1
                ));
                ui.monospace(format!(
                    "Capture Backend: {:?} · VCam: {:?} (fallback: {:?})",
                    self.capabilities.display_backend,
                    self.capabilities.virtual_camera_backend,
                    self.capabilities.virtual_camera_fallback
                ));
                ui.monospace(format!("Live WebRTC Engine: {}", self.capabilities.webrtc_engine));
            });
        });
    }
}

fn main() -> eframe::Result<()> {
    let options = eframe::NativeOptions {
        viewport: egui::ViewportBuilder::default()
            .with_title("NTK Cam Studio")
            .with_inner_size([1360.0, 840.0]),
        ..Default::default()
    };
    eframe::run_native(
        "NTK Cam Studio",
        options,
        Box::new(|_cc| Ok(Box::new(NtkDesktopApp::new()))),
    )
}
