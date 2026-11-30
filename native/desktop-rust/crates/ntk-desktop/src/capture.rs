//! Platform-native capture & virtual camera abstractions for Windows and Linux (zero Electron).
//!
//! - Windows: Windows Graphics Capture API (`windows-capture`) / DXGI Desktop Duplication,
//!   WASAPI loopback & mic (`cpal`), and Windows Media Foundation Virtual Camera (MFVCam)
//!   with OBS virtual camera shared-memory queue fallback.
//! - Linux: Wayland `xdg-desktop-portal` ScreenCast (`ashpd`) + PipeWire audio/video alongside
//!   X11 XShm/XComposite fallback, ALSA/PulseAudio/PipeWire-Pulse (`cpal`), and
//!   `v4l2loopback` `mmap` virtual camera output (`/dev/video*`).
//! - Live WebRTC: `webrtc` (`webrtc-rs`) using versioned `/ws/classroom` v1 signaling.

use ntk_core::VirtualCameraBackend;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum DesktopCaptureBackend {
    WindowsGraphicsCaptureDxgi,
    LinuxWaylandPortalPipeWire,
    LinuxX11Fallback,
    Unsupported,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum AudioBackend {
    WasapiLoopbackAndMic,
    PipeWireNative,
    PulseAudioOrAlsa,
}

#[derive(Debug, Clone)]
pub struct CaptureCapabilities {
    pub display_backend: DesktopCaptureBackend,
    pub audio_backend: AudioBackend,
    pub virtual_camera_backend: VirtualCameraBackend,
    pub virtual_camera_fallback: VirtualCameraBackend,
    pub hardware_encoder_hint: &'static str,
    pub webrtc_engine: &'static str,
}

pub fn detect_capture_capabilities() -> CaptureCapabilities {
    #[cfg(target_os = "windows")]
    {
        return CaptureCapabilities {
            display_backend: DesktopCaptureBackend::WindowsGraphicsCaptureDxgi,
            audio_backend: AudioBackend::WasapiLoopbackAndMic,
            virtual_camera_backend: VirtualCameraBackend::WindowsMediaFoundationVCam,
            virtual_camera_fallback: VirtualCameraBackend::ObsVirtualCameraQueue,
            hardware_encoder_hint: "Media Foundation (NVENC / QuickSync / AMF)",
            webrtc_engine: "webrtc-rs (STUN + optional TURN/SFU)",
        };
    }

    #[cfg(target_os = "linux")]
    {
        let is_wayland = std::env::var("WAYLAND_DISPLAY").is_ok()
            || std::env::var("XDG_SESSION_TYPE")
                .map(|v| v.eq_ignore_ascii_case("wayland"))
                .unwrap_or(false);
        let has_v4l2_loopback = std::path::Path::new("/sys/module/v4l2loopback").exists();
        return CaptureCapabilities {
            display_backend: if is_wayland {
                DesktopCaptureBackend::LinuxWaylandPortalPipeWire
            } else {
                DesktopCaptureBackend::LinuxX11Fallback
            },
            audio_backend: if is_wayland {
                AudioBackend::PipeWireNative
            } else {
                AudioBackend::PulseAudioOrAlsa
            },
            virtual_camera_backend: if has_v4l2_loopback {
                VirtualCameraBackend::LinuxV4l2LoopbackMmap
            } else {
                VirtualCameraBackend::CleanProgramWindowFallback
            },
            virtual_camera_fallback: VirtualCameraBackend::CleanProgramWindowFallback,
            hardware_encoder_hint: "VA-API / NVENC (with libx264 fallback)",
            webrtc_engine: "webrtc-rs (STUN + optional TURN/SFU)",
        };
    }

    #[cfg(not(any(target_os = "windows", target_os = "linux")))]
    {
        CaptureCapabilities {
            display_backend: DesktopCaptureBackend::Unsupported,
            audio_backend: AudioBackend::PulseAudioOrAlsa,
            virtual_camera_backend: VirtualCameraBackend::CleanProgramWindowFallback,
            virtual_camera_fallback: VirtualCameraBackend::CleanProgramWindowFallback,
            hardware_encoder_hint: "Software / Platform Encoder",
            webrtc_engine: "webrtc-rs (STUN + optional TURN/SFU)",
        }
    }
}
