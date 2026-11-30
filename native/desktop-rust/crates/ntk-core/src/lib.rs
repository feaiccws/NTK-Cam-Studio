use serde::{Deserialize, Serialize};

pub const CLASSROOM_PROTOCOL_VERSION: u32 = 1;
pub const PROJECT_BUNDLE_FORMAT: &str = "ntk-cam-studio-project";
pub const PROJECT_BUNDLE_VERSION: u32 = 1;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum LayoutMode {
    Pip,
    SideBySide,
    ScreenOnly,
    CameraOnly,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum AutoZoomMode {
    Off,
    Subtle,
    Dynamic,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AutoZoomConfig {
    pub mode: AutoZoomMode,
    pub max_scale: f64,
    pub hold_sec: f64,
    pub easing_ms: u32,
}

impl Default for AutoZoomConfig {
    fn default() -> Self {
        Self {
            mode: AutoZoomMode::Off,
            max_scale: 1.65,
            hold_sec: 4.5,
            easing_ms: 420,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ZoomKeyframe {
    pub id: String,
    pub start_sec: f64,
    pub end_sec: f64,
    pub x: f64,
    pub y: f64,
    pub scale: f64,
    pub label: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TakeChapter {
    pub id: String,
    pub title: String,
    pub time_sec: f64,
    pub slide_index: Option<usize>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TakeBubbleReframe {
    pub shape: String,
    pub x: f64,
    pub y: f64,
    pub scale: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TakeMetadata {
    pub chapters: Vec<TakeChapter>,
    pub zoom_keyframes: Vec<ZoomKeyframe>,
    pub reframe_bubble: TakeBubbleReframe,
    pub transcript_notes: String,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum CoPilotAction {
    PrevSlide,
    NextSlide,
    GotoSlide,
    ToggleFace,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CoPilotActionEnvelope {
    pub protocol_version: u32,
    #[serde(rename = "type")]
    pub kind: String,
    pub action: CoPilotAction,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub slide_index: Option<usize>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProjectBundleHeader {
    pub format: String,
    pub version: u32,
    pub deck_title: String,
    pub active_slide_index: usize,
    pub auto_advance_loop: bool,
    pub auto_zoom_config: Option<AutoZoomConfig>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum VirtualCameraBackend {
    WindowsMediaFoundationVCam,
    ObsVirtualCameraQueue,
    LinuxV4l2LoopbackMmap,
    CleanProgramWindowFallback,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct IceServerConfig {
    pub urls: Vec<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub username: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub credential: Option<String>,
}

pub fn build_ice_servers(
    turn_urls: &[String],
    turn_username: Option<&str>,
    turn_credential: Option<&str>,
) -> Vec<IceServerConfig> {
    let mut servers = vec![
        IceServerConfig {
            urls: vec!["stun:stun.l.google.com:19302".into()],
            username: None,
            credential: None,
        },
        IceServerConfig {
            urls: vec!["stun:stun1.l.google.com:19302".into()],
            username: None,
            credential: None,
        },
    ];
    let valid_turn: Vec<String> = turn_urls
        .iter()
        .map(|s| s.trim().to_string())
        .filter(|s| s.starts_with("turn:") || s.starts_with("turns:"))
        .collect();
    if !valid_turn.is_empty() {
        servers.push(IceServerConfig {
            urls: valid_turn,
            username: turn_username.map(|s| s.trim().to_string()).filter(|s| !s.is_empty()),
            credential: turn_credential.map(|s| s.trim().to_string()).filter(|s| !s.is_empty()),
        });
    }
    servers
}

pub fn normalize_room_code(raw: &str) -> String {
    const ALLOWED: &str = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let cleaned: String = raw
        .to_uppercase()
        .chars()
        .filter(|c| ALLOWED.contains(*c))
        .take(6)
        .collect();
    if cleaned.len() > 3 {
        format!("{}-{}", &cleaned[..3], &cleaned[3..])
    } else {
        cleaned
    }
}

pub fn ease_in_out_cubic(t: f64) -> f64 {
    let clamped = t.clamp(0.0, 1.0);
    if clamped < 0.5 {
        4.0 * clamped * clamped * clamped
    } else {
        1.0 - (-2.0 * clamped + 2.0).powi(3) / 2.0
    }
}

pub fn evaluate_zoom_scale(time_sec: f64, keyframes: &[ZoomKeyframe], transition_sec: f64) -> f64 {
    for kf in keyframes {
        if time_sec >= kf.start_sec && time_sec <= kf.end_sec {
            let dur = (kf.end_sec - kf.start_sec).max(0.05);
            let ramp = transition_sec.min(dur * 0.4).max(0.05);
            let elapsed = time_sec - kf.start_sec;
            let remaining = kf.end_sec - time_sec;
            let blend = if elapsed < ramp {
                ease_in_out_cubic(elapsed / ramp)
            } else if remaining < ramp {
                ease_in_out_cubic(remaining / ramp)
            } else {
                1.0
            };
            return 1.0 + (kf.scale.clamp(1.0, 2.5) - 1.0) * blend;
        }
    }
    1.0
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn normalizes_classroom_codes_with_unambiguous_alphabet() {
        assert_eq!(normalize_room_code("ab20il9x"), "AB2-9X");
        assert_eq!(normalize_room_code("k7m-4p2"), "K7M-4P2");
    }

    #[test]
    fn evaluates_eased_zoom_keyframe_scale() {
        let kfs = vec![ZoomKeyframe {
            id: "zk1".into(),
            start_sec: 1.0,
            end_sec: 5.0,
            x: 0.5,
            y: 0.5,
            scale: 1.6,
            label: None,
        }];
        assert_eq!(evaluate_zoom_scale(0.2, &kfs, 0.4), 1.0);
        assert!((evaluate_zoom_scale(3.0, &kfs, 0.4) - 1.6).abs() < 1e-6);
    }

    #[test]
    fn builds_stun_and_optional_turn_ice_servers() {
        let default_ice = build_ice_servers(&[], None, None);
        assert_eq!(default_ice.len(), 2);

        let with_turn = build_ice_servers(
            &["turn:turn.example.org:3478".into(), "turns:turn.example.org:5349".into()],
            Some("tutor"),
            Some("secret"),
        );
        assert_eq!(with_turn.len(), 3);
        assert_eq!(with_turn[2].urls.len(), 2);
        assert_eq!(with_turn[2].username.as_deref(), Some("tutor"));
    }
}
