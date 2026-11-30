//! GPU-accelerated stage compositing contract (`wgpu`) matching Web CanvasCompositor geometry.

use ntk_core::{AutoZoomConfig, LayoutMode};

#[derive(Debug, Clone, Copy)]
pub struct StageRect {
    pub x: f32,
    pub y: f32,
    pub width: f32,
    pub height: f32,
}

#[derive(Debug, Clone)]
pub struct ProgramStageState {
    pub width: u32,
    pub height: u32,
    pub layout: LayoutMode,
    pub auto_zoom: AutoZoomConfig,
    pub active_slide_index: usize,
    pub staging_enabled: bool,
    pub staged_slide_index: usize,
    pub staged_layout: LayoutMode,
}

impl Default for ProgramStageState {
    fn default() -> Self {
        Self {
            width: 1920,
            height: 1080,
            layout: LayoutMode::Pip,
            auto_zoom: AutoZoomConfig::default(),
            active_slide_index: 0,
            staging_enabled: false,
            staged_slide_index: 0,
            staged_layout: LayoutMode::Pip,
        }
    }
}

impl ProgramStageState {
    pub fn push_staged_live(&mut self) {
        if self.staging_enabled {
            self.active_slide_index = self.staged_slide_index;
            self.layout = self.staged_layout;
        }
    }

    pub fn compute_primary_content_rect(&self) -> StageRect {
        let w = self.width as f32;
        let h = self.height as f32;
        match self.layout {
            LayoutMode::SideBySide => StageRect {
                x: 24.0,
                y: 24.0,
                width: w * 0.68 - 32.0,
                height: h - 48.0,
            },
            LayoutMode::CameraOnly => StageRect {
                x: 0.0,
                y: 0.0,
                width: 0.0,
                height: 0.0,
            },
            LayoutMode::Pip | LayoutMode::ScreenOnly => StageRect {
                x: 0.0,
                y: 0.0,
                width: w,
                height: h,
            },
        }
    }
}
