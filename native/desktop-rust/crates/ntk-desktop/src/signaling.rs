//! Live Classroom `/ws/classroom` v1 signaling & `webrtc-rs` session boundary.
//!
//! Status: **PLATFORM STUB (Antigravity Milestone 2)**
//! - Connects to `ws(s)://<host>/ws/classroom` via `tokio-tungstenite`.
//! - Consumes `ntk_core::CLASSROOM_PROTOCOL_VERSION`, `ntk_core::build_ice_servers`,
//!   and `ntk_core::CoPilotActionEnvelope` for 100% wire parity with Web/PWA and Android.

use ntk_core::{build_ice_servers, IceServerConfig, CLASSROOM_PROTOCOL_VERSION};

#[derive(Debug, Clone)]
pub struct ClassroomEndpointConfig {
    pub signaling_ws_url: String,
    pub ice_servers: Vec<IceServerConfig>,
    pub sfu_endpoint: Option<String>,
}

impl ClassroomEndpointConfig {
    pub fn from_env(default_ws_url: impl Into<String>) -> Self {
        let turn_raw = std::env::var("VITE_WEBRTC_TURN_URL").unwrap_or_default();
        let turn_urls: Vec<String> = turn_raw
            .split(',')
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty())
            .collect();
        let turn_user = std::env::var("VITE_WEBRTC_TURN_USERNAME").ok();
        let turn_cred = std::env::var("VITE_WEBRTC_TURN_CREDENTIAL").ok();
        let sfu_endpoint = std::env::var("VITE_WEBRTC_SFU_ENDPOINT")
            .ok()
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty());

        Self {
            signaling_ws_url: default_ws_url.into(),
            ice_servers: build_ice_servers(
                &turn_urls,
                turn_user.as_deref(),
                turn_cred.as_deref(),
            ),
            sfu_endpoint,
        }
    }

    pub fn protocol_version(&self) -> u32 {
        CLASSROOM_PROTOCOL_VERSION
    }
}
