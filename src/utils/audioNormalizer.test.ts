import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeAdaptiveGainStep,
  DEFAULT_AUDIO_NORMALIZATION,
  dbfsToLinear,
  formatGainDb,
  getNextTargetPeakDbfs,
  linearToDbfs,
  measurePeakAndRms,
  type AudioNormalizerState,
} from './audioNormalizer';

test('linearToDbfs and dbfsToLinear round-trip accurately and guard silence', () => {
  assert.equal(linearToDbfs(0), -96);
  assert.ok(Math.abs(linearToDbfs(1) - 0) < 0.001);
  assert.ok(Math.abs(linearToDbfs(0.5) - -6.0206) < 0.01);
  assert.ok(Math.abs(dbfsToLinear(-6.0206) - 0.5) < 0.002);
});

test('measurePeakAndRms detects quiet signal, active speech, and clipping risk', () => {
  const silent = new Float32Array(256);
  const silentMetrics = measurePeakAndRms(silent);
  assert.equal(silentMetrics.peakLinear, 0);
  assert.equal(silentMetrics.isClipping, false);

  const hot = new Float32Array(256);
  hot[12] = 0.995;
  const hotMetrics = measurePeakAndRms(hot);
  assert.equal(hotMetrics.isClipping, true);
  assert.ok(hotMetrics.peakDbfs > -0.2);
});

test('computeAdaptiveGainStep boosts quiet speech toward target peak without exceeding maxGainDb', () => {
  let state: AudioNormalizerState = {
    currentGainDb: 0,
    smoothedPeakDbfs: -24,
    clippingPrevented: false,
  };

  // Simulate 2 seconds of quiet speech peaking at -24 dBFS (target is -3 dBFS, max boost +18 dB)
  for (let i = 0; i < 40; i++) {
    state = computeAdaptiveGainStep(state, -24, DEFAULT_AUDIO_NORMALIZATION, 0.05);
  }

  assert.ok(
    state.currentGainDb > 14 && state.currentGainDb <= DEFAULT_AUDIO_NORMALIZATION.maxGainDb,
    `Expected boosted gain near +18 dB, got ${state.currentGainDb}`
  );
  assert.equal(state.clippingPrevented, false);
});

test('computeAdaptiveGainStep attenuates hot peaks quickly to prevent clipping', () => {
  let state: AudioNormalizerState = {
    currentGainDb: 8,
    smoothedPeakDbfs: -11,
    clippingPrevented: false,
  };

  // Sudden loud peak at -0.5 dBFS: fast attack should slash gain within ~200ms
  for (let i = 0; i < 5; i++) {
    state = computeAdaptiveGainStep(state, -0.5, DEFAULT_AUDIO_NORMALIZATION, 0.05);
  }

  assert.ok(
    state.currentGainDb < 0,
    `Expected negative gain to protect -3 dBFS ceiling, got ${state.currentGainDb}`
  );
  assert.equal(state.clippingPrevented, true);
});

test('computeAdaptiveGainStep does not boost room silence below noiseGateDbfs and resets when disabled', () => {
  const quietRoom = computeAdaptiveGainStep(
    { currentGainDb: 0, smoothedPeakDbfs: -60, clippingPrevented: false },
    -62,
    DEFAULT_AUDIO_NORMALIZATION,
    0.05
  );
  assert.equal(quietRoom.currentGainDb, 0);

  let bypassed: AudioNormalizerState = {
    currentGainDb: 10,
    smoothedPeakDbfs: -15,
    clippingPrevented: false,
  };
  for (let i = 0; i < 15; i++) {
    bypassed = computeAdaptiveGainStep(
      bypassed,
      -15,
      { ...DEFAULT_AUDIO_NORMALIZATION, enabled: false },
      0.05
    );
  }
  assert.equal(bypassed.currentGainDb, 0);
});

test('target peak preset cycling and dB formatting behave consistently', () => {
  assert.equal(getNextTargetPeakDbfs(-3), -1);
  assert.equal(getNextTargetPeakDbfs(-1), -6);
  assert.equal(getNextTargetPeakDbfs(-6), -3);
  assert.equal(formatGainDb(0.01), '0.0 dB');
  assert.equal(formatGainDb(4.25), '+4.3 dB');
  assert.equal(formatGainDb(-2.4), '-2.4 dB');
});
