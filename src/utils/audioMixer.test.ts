import assert from 'node:assert/strict';
import test from 'node:test';
import {
  audioLevelToApproxDbfs,
  clampBgmVolume,
  clampDuckingDb,
  clampMixerVolume,
  clampNoiseGateThresholdDb,
  computeChannelLinearGain,
  computeMusicDuckingGainStep,
  computeNoiseGateGainStep,
  DEFAULT_AUDIO_MIXER,
  formatVolumePercent,
  isNoiseGateOpen,
} from './audioMixer';

test('mixer clamping and channel gain helpers bound values safely', () => {
  assert.equal(DEFAULT_AUDIO_MIXER.micNoiseSuppressionEnabled, true);
  assert.equal(DEFAULT_AUDIO_MIXER.bgmAutoDuckEnabled, true);
  assert.equal(clampMixerVolume(2.4), 1.5);
  assert.equal(clampMixerVolume(-0.3), 0);
  assert.equal(clampBgmVolume(1.8), 1.0);
  assert.equal(clampDuckingDb(-40), -24);
  assert.equal(clampDuckingDb(0), -4);
  assert.equal(clampNoiseGateThresholdDb(-80), -60);
  assert.equal(clampNoiseGateThresholdDb(-5), -20);
  assert.equal(computeChannelLinearGain(1.2, false), 1.2);
  assert.equal(computeChannelLinearGain(1.2, true), 0);
  assert.equal(formatVolumePercent(0.85, false), '85%');
  assert.equal(formatVolumePercent(0.85, true), 'Muted');
});

test('audioLevelToApproxDbfs and isNoiseGateOpen accurately reflect threshold crossings', () => {
  assert.equal(audioLevelToApproxDbfs(0), -60);
  assert.equal(audioLevelToApproxDbfs(1), 0);
  assert.equal(isNoiseGateOpen({ levelDbfs: -25, enabled: true, thresholdDb: -44 }), true);
  assert.equal(isNoiseGateOpen({ levelDbfs: -52, enabled: true, thresholdDb: -44 }), false);
  assert.equal(isNoiseGateOpen({ levelDbfs: -58, enabled: false, thresholdDb: -20 }), true);
});

test('computeNoiseGateGainStep attenuates below threshold and opens rapidly on speech', () => {
  let gain = 1.0;
  for (let i = 0; i < 15; i += 1) {
    gain = computeNoiseGateGainStep({
      peakDbfs: -58,
      enabled: true,
      thresholdDb: -42,
      currentGateGain: gain,
      dtSec: 0.05,
    });
  }
  assert.ok(gain < 0.2, `expected gate to attenuate room noise, got ${gain}`);

  const opened = computeNoiseGateGainStep({
    peakDbfs: -18,
    enabled: true,
    thresholdDb: -42,
    currentGateGain: gain,
    dtSec: 0.05,
  });
  assert.ok(opened > 0.85, `expected gate to open rapidly on speech, got ${opened}`);
});

test('computeMusicDuckingGainStep ducks background music smoothly during speech and swells back in pauses', () => {
  let duckGain = 1.0;
  for (let i = 0; i < 8; i += 1) {
    duckGain = computeMusicDuckingGainStep({
      micPeakDbfs: -18,
      enabled: true,
      duckingDb: -12,
      currentDuckGain: duckGain,
      dtSec: 0.05,
    });
  }
  assert.ok(duckGain < 0.35, `expected music to duck below 0.35 during speech, got ${duckGain}`);

  for (let i = 0; i < 20; i += 1) {
    duckGain = computeMusicDuckingGainStep({
      micPeakDbfs: -58,
      enabled: true,
      duckingDb: -12,
      currentDuckGain: duckGain,
      dtSec: 0.05,
    });
  }
  assert.ok(duckGain > 0.85, `expected music to swell back above 0.85 during silence, got ${duckGain}`);
});
