//! Audio capture & DSP pipeline boundary for `ntk-desktop` (`cpal` / PipeWire / PulseAudio / ALSA / WASAPI).
//!
//! Status: **PLATFORM STUB (Antigravity Milestone 1/2)**
//! - Defines exact DSP parameters matching the Web/PWA Studio Audio Console (`src/utils/audioMixer.ts`).
//! - Implement real-time `cpal` mic stream, WASAPI loopback (Windows), and PipeWire/PulseAudio sink
//!   capture (Linux) behind `AudioCaptureEngine`.

#[derive(Debug, Clone)]
pub struct AudioDspConfig {
    pub mic_volume: f32,
    pub mic_muted: bool,
    pub noise_suppression_hpf_hz: f32,
    pub noise_gate_enabled: bool,
    pub noise_gate_threshold_dbfs: f32,
    pub auto_norm_enabled: bool,
    pub target_peak_dbfs: f32,
    pub system_audio_volume: f32,
    pub system_audio_muted: bool,
    pub bgm_volume: f32,
    pub bgm_auto_duck_enabled: bool,
    pub bgm_ducking_db: f32,
}

impl Default for AudioDspConfig {
    fn default() -> Self {
        Self {
            mic_volume: 1.0,
            mic_muted: false,
            noise_suppression_hpf_hz: 85.0,
            noise_gate_enabled: true,
            noise_gate_threshold_dbfs: -42.0,
            auto_norm_enabled: true,
            target_peak_dbfs: -3.0,
            system_audio_volume: 1.0,
            system_audio_muted: false,
            bgm_volume: 0.28,
            bgm_auto_duck_enabled: true,
            bgm_ducking_db: -12.0,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum NoiseGateState {
    Bypass,
    Open,
    Gated,
}

impl AudioDspConfig {
    pub fn evaluate_noise_gate(&self, input_dbfs: f32) -> NoiseGateState {
        if !self.noise_gate_enabled {
            return NoiseGateState::Bypass;
        }
        if input_dbfs >= self.noise_gate_threshold_dbfs {
            NoiseGateState::Open
        } else {
            NoiseGateState::Gated
        }
    }
}

/// Platform audio engine boundary to be implemented in Antigravity per OS backend.
pub trait AudioCaptureEngine: Send {
    fn start(&mut self, config: &AudioDspConfig) -> Result<(), String>;
    fn update_config(&mut self, config: &AudioDspConfig);
    fn stop(&mut self);
}
