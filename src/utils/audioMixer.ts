import type { AudioMixerConfig, BgmPresetId } from '../types/studio';

export const DEFAULT_AUDIO_MIXER: AudioMixerConfig = {
  micVolume: 1.0,
  micMuted: false,
  micNoiseSuppressionEnabled: true,
  micNoiseGateEnabled: true,
  micNoiseGateThresholdDb: -44,
  screenAudioVolume: 0.85,
  screenAudioMuted: false,
  bgmPreset: 'none',
  bgmVolume: 0.22,
  bgmMuted: false,
  bgmAutoDuckEnabled: true,
  bgmDuckingDb: -12,
};

export interface BgmPresetOption {
  id: BgmPresetId;
  label: string;
  description: string;
  chordHz: number[];
  pulseHz: number;
}

export const BGM_PRESET_OPTIONS: BgmPresetOption[] = [
  {
    id: 'none',
    label: 'Off',
    description: 'No background music bed',
    chordHz: [],
    pulseHz: 0,
  },
  {
    id: 'warm-studio',
    label: 'Warm Studio',
    description: 'Soft ambient major-7th synth pad',
    chordHz: [220, 277.18, 329.63, 415.3],
    pulseHz: 0.25,
  },
  {
    id: 'focus-pulse',
    label: 'Focus Pulse',
    description: 'Subtle rhythmic keynote underscore',
    chordHz: [196, 246.94, 293.66, 392],
    pulseHz: 0.65,
  },
  {
    id: 'minimal-chord',
    label: 'Minimal Air',
    description: 'Clean airy fifths for tutorials',
    chordHz: [261.63, 392.0, 523.25],
    pulseHz: 0.18,
  },
];

export function clampMixerVolume(value: number): number {
  if (!Number.isFinite(value)) return 1.0;
  return Math.max(0, Math.min(1.5, Number(value.toFixed(2))));
}

export function clampBgmVolume(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_AUDIO_MIXER.bgmVolume;
  return Math.max(0, Math.min(1.0, Number(value.toFixed(2))));
}

export function clampNoiseGateThresholdDb(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_AUDIO_MIXER.micNoiseGateThresholdDb;
  return Math.max(-60, Math.min(-20, Math.round(value)));
}

export function clampDuckingDb(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_AUDIO_MIXER.bgmDuckingDb;
  return Math.max(-24, Math.min(-4, Math.round(value)));
}

export function computeChannelLinearGain(volume: number, muted: boolean): number {
  if (muted) return 0;
  return clampMixerVolume(volume);
}

/**
 * Converts normalized 0..1 UI microphone meter level into an approximate dBFS reading (-60..0)
 * so presenters can visually tune their Noise Gate threshold before and during recording.
 */
export function audioLevelToApproxDbfs(audioLevel: number): number {
  if (!Number.isFinite(audioLevel) || audioLevel <= 0.001) return -60;
  const clamped = Math.max(0.001, Math.min(1, audioLevel));
  const db = 20 * Math.log10(clamped);
  return Math.max(-60, Math.min(0, Math.round(db)));
}

export function isNoiseGateOpen(params: {
  levelDbfs: number;
  enabled: boolean;
  thresholdDb: number;
}): boolean {
  if (!params.enabled) return true;
  return params.levelDbfs >= clampNoiseGateThresholdDb(params.thresholdDb);
}

/**
 * Smooth speech-friendly noise gate step: keeps gate open (1.0) during speech and smoothly
 * attenuates ambient room hiss (down to 0.06) when signal stays below thresholdDb.
 */
export function computeNoiseGateGainStep(params: {
  peakDbfs: number;
  enabled: boolean;
  thresholdDb: number;
  currentGateGain: number;
  dtSec: number;
}): number {
  if (!params.enabled) return 1.0;
  const threshold = clampNoiseGateThresholdDb(params.thresholdDb);
  const dt = Math.max(0.01, Math.min(0.25, params.dtSec));
  const target = params.peakDbfs >= threshold ? 1.0 : 0.06;
  // Fast open (25ms) so first syllables are never clipped; gentle release (220ms) to avoid choppy cutoffs
  const timeConst = target > params.currentGateGain ? 0.025 : 0.22;
  const alpha = 1 - Math.exp(-dt / timeConst);
  const next = params.currentGateGain + (target - params.currentGateGain) * alpha;
  return Math.max(0.06, Math.min(1.0, next));
}

/**
 * Voice-reactive background music auto-ducking step: smoothly lowers music gain by duckingDb
 * whenever presenter voice exceeds speechThresholdDb, and swells back smoothly during pauses.
 */
export function computeMusicDuckingGainStep(params: {
  micPeakDbfs: number;
  enabled: boolean;
  duckingDb: number;
  speechThresholdDb?: number;
  currentDuckGain: number;
  dtSec: number;
}): number {
  if (!params.enabled) return 1.0;
  const threshold = params.speechThresholdDb ?? -38;
  const duckDb = clampDuckingDb(params.duckingDb);
  const duckedLinear = Math.pow(10, duckDb / 20);
  const dt = Math.max(0.01, Math.min(0.25, params.dtSec));
  const target = params.micPeakDbfs >= threshold ? duckedLinear : 1.0;
  // Fast duck-down (65ms), smooth musical swell-up (420ms)
  const timeConst = target < params.currentDuckGain ? 0.065 : 0.42;
  const alpha = 1 - Math.exp(-dt / timeConst);
  const next = params.currentDuckGain + (target - params.currentDuckGain) * alpha;
  return Math.max(duckedLinear, Math.min(1.0, next));
}

export function formatVolumePercent(volume: number, muted: boolean): string {
  if (muted) return 'Muted';
  return `${Math.round(clampMixerVolume(volume) * 100)}%`;
}
