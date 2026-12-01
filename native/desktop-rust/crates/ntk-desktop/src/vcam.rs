//! Virtual camera & clean program output module boundary for `ntk-desktop`.
//!
//! Status: **PLATFORM STUB (Antigravity Milestone 2)**
//! - Windows primary: Media Foundation Virtual Camera (`MFVCam`, Windows 11 / registered COM source).
//! - Windows fallback: OBS virtual camera shared-memory queue or borderless clean program window.
//! - Linux primary: `v4l2loopback` `mmap` output (`/dev/video*`) when kernel module is loaded.
//! - Linux fallback: borderless clean program window (`VirtualCameraBackend::CleanProgramWindowFallback`).

use ntk_core::VirtualCameraBackend;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct VirtualOutputFormat {
    pub width: u32,
    pub height: u32,
    pub fps: u32,
}

impl Default for VirtualOutputFormat {
    fn default() -> Self {
        Self {
            width: 1920,
            height: 1080,
            fps: 30,
        }
    }
}

/// Platform virtual camera sink boundary to be implemented in Antigravity.
pub trait VirtualCameraSink: Send {
    fn backend(&self) -> VirtualCameraBackend;
    fn start(&mut self, format: VirtualOutputFormat) -> Result<(), String>;
    fn push_rgba_frame(&mut self, rgba: &[u8], format: VirtualOutputFormat) -> Result<(), String>;
    fn stop(&mut self);
}
