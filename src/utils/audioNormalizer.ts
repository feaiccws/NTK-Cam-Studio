export interface AudioNormalizationConfig {
  enabled: boolean;
  /** Target peak ceiling in dBFS (negative value, e.g. -3 dBFS broadcast safe) */
  targetPeakDbfs: number;
  /** Maximum boost applied to quiet microphones (dB) */
  maxGainDb: number;
  /** Maximum attenuation applied to overly loud microphones (dB) */
  minGainDb: number;
  /** Signal floor below which silence/room noise is not boosted (dBFS) */
  noiseGateDbfs: number;
}

export interface AudioNormalizerState {
  currentGainDb: number;
  smoothedPeakDbfs: number;
  clippingPrevented: boolean;
}

export interface AudioPeakMetrics {
  peakLinear: number;
  peakDbfs: number;
  rmsLinear: number;
  rmsDbfs: number;
  isClipping: boolean;
}

export const TARGET_PEAK_PRESETS: Array<{
  dbfs: number;
  label: string;
  shortLabel: string;
  description: string;
}> = [
  {
    dbfs: -3,
    label: 'Broadcast (-3 dB)',
    shortLabel: '-3dB',
    description: 'Balanced studio loudness with safe headroom',
  },
  {
    dbfs: -1,
    label: 'Loud (-1 dB)',
    shortLabel: '-1dB',
    description: 'Maximized vocal presence with brickwall peak protection',
  },
  {
    dbfs: -6,
    label: 'Gentle (-6 dB)',
    shortLabel: '-6dB',
    description: 'Natural dynamics with wide headroom for post-editing',
  },
];

export const DEFAULT_AUDIO_NORMALIZATION: AudioNormalizationConfig = {
  enabled: true,
  targetPeakDbfs: -3,
  maxGainDb: 18,
  minGainDb: -12,
  noiseGateDbfs: -48,
};

const MIN_DBFS = -96;

export function linearToDbfs(linear: number): number {
  if (!Number.isFinite(linear) || linear <= 1e-5) return MIN_DBFS;
  return Math.max(MIN_DBFS, 20 * Math.log10(linear));
}

export function dbfsToLinear(db: number): number {
  if (!Number.isFinite(db)) return 1;
  return Math.pow(10, db / 20);
}

export function clampTargetPeakDbfs(dbfs: number): number {
  if (!Number.isFinite(dbfs)) return DEFAULT_AUDIO_NORMALIZATION.targetPeakDbfs;
  return Math.max(-12, Math.min(-0.5, Number(dbfs.toFixed(1))));
}

/**
 * Cycles through the built-in target peak presets (-3 dB -> -1 dB -> -6 dB).
 */
export function getNextTargetPeakDbfs(currentDbfs: number): number {
  const idx = TARGET_PEAK_PRESETS.findIndex((p) => Math.abs(p.dbfs - currentDbfs) < 0.25);
  const nextIdx = idx === -1 ? 0 : (idx + 1) % TARGET_PEAK_PRESETS.length;
  return TARGET_PEAK_PRESETS[nextIdx].dbfs;
}

/**
 * Measures peak amplitude, RMS loudness, and clipping risk from a time-domain PCM buffer.
 */
export function measurePeakAndRms(samples: Float32Array): AudioPeakMetrics {
  if (samples.length === 0) {
    return {
      peakLinear: 0,
      peakDbfs: MIN_DBFS,
      rmsLinear: 0,
      rmsDbfs: MIN_DBFS,
      isClipping: false,
    };
  }

  let peak = 0;
  let sumSq = 0;
  for (let i = 0; i < samples.length; i++) {
    const abs = Math.abs(samples[i]);
    if (abs > peak) peak = abs;
    sumSq += abs * abs;
  }
  const rms = Math.sqrt(sumSq / samples.length);

  return {
    peakLinear: peak,
    peakDbfs: linearToDbfs(peak),
    rmsLinear: rms,
    rmsDbfs: linearToDbfs(rms),
    isClipping: peak >= 0.985,
  };
}

/**
 * Advances the adaptive auto-leveling gain controller by one analysis step.
 * - Uses fast attack when peaks exceed targetPeakDbfs to eliminate clipping immediately.
 * - Uses smooth release when speech is quiet so volume rises naturally without pumping.
 * - Holds/decays gently toward 0 dB when below noiseGateDbfs so background room hiss is never amplified.
 */
export function computeAdaptiveGainStep(
  prev: AudioNormalizerState,
  inputPeakDbfs: number,
  config: AudioNormalizationConfig,
  dtSec: number
): AudioNormalizerState {
  const safeDt = Math.max(0.01, Math.min(0.5, dtSec));

  if (!config.enabled) {
    // Smoothly return gain to unity (0 dB) when bypassed
    const alpha = 1 - Math.exp(-safeDt / 0.08);
    const nextGain = prev.currentGainDb + (0 - prev.currentGainDb) * alpha;
    return {
      currentGainDb: Math.abs(nextGain) < 0.05 ? 0 : nextGain,
      smoothedPeakDbfs: inputPeakDbfs,
      clippingPrevented: false,
    };
  }

  const targetPeak = clampTargetPeakDbfs(config.targetPeakDbfs);
  const clampedPeak = Math.max(MIN_DBFS, Math.min(6, inputPeakDbfs));

  // Below noise gate: do not boost background silence; gently relax positive boost toward 0 dB
  if (clampedPeak < config.noiseGateDbfs) {
    const idleAlpha = 1 - Math.exp(-safeDt / 1.4);
    const nextGain = prev.currentGainDb + (0 - prev.currentGainDb) * idleAlpha;
    return {
      currentGainDb: Math.abs(nextGain) < 0.05 ? 0 : nextGain,
      smoothedPeakDbfs: clampedPeak,
      clippingPrevented: false,
    };
  }

  const desiredGainDb = Math.max(
    config.minGainDb,
    Math.min(config.maxGainDb, targetPeak - clampedPeak)
  );

  const projectedOutputDbfs = clampedPeak + prev.currentGainDb;
  const isOverTarget = desiredGainDb < prev.currentGainDb;

  // Fast attack (45ms) when taming loud peaks; smooth release (320ms) when boosting quiet speech
  const timeConstantSec = isOverTarget ? 0.045 : 0.32;
  const alpha = 1 - Math.exp(-safeDt / timeConstantSec);
  const nextGainDb = Math.max(
    config.minGainDb,
    Math.min(config.maxGainDb, prev.currentGainDb + (desiredGainDb - prev.currentGainDb) * alpha)
  );

  return {
    currentGainDb: Number(nextGainDb.toFixed(2)),
    smoothedPeakDbfs: clampedPeak,
    clippingPrevented: projectedOutputDbfs > targetPeak + 0.5 || clampedPeak > targetPeak,
  };
}

export function formatGainDb(gainDb: number): string {
  if (!Number.isFinite(gainDb) || Math.abs(gainDb) < 0.05) return '0.0 dB';
  const sign = gainDb > 0 ? '+' : '';
  return `${sign}${gainDb.toFixed(1)} dB`;
}
