import test from 'node:test';
import assert from 'node:assert/strict';
import { applyInstantPreset, INSTANT_POLISH_PRESETS } from './studioPresets';
import { DEFAULT_STAGE_DESIGN, DEFAULT_WEBCAM_EFFECTS } from './studioEffects';
import type { StageConfig, WebcamConfig } from '../types/studio';

const baseStage: StageConfig = {
  aspectRatio: '16:9',
  resolution: '1080p',
  layout: 'pip',
  sourceMode: 'slides',
  backdropId: 'obsidian-studio',
  slidePadding: 0,
  slideRadius: 0,
  transition: 'crossfade',
};

const baseWebcam: WebcamConfig = {
  enabled: true,
  shape: 'circle',
  scale: 0.28,
  x: 0.86,
  y: 0.77,
  mirror: true,
  autoCenter: false,
  backgroundBlur: false,
  borderStyle: 'subtle',
  shadow: true,
  effects: { ...DEFAULT_WEBCAM_EFFECTS },
};

test('INSTANT_POLISH_PRESETS exposes all 4 required studio presets', () => {
  assert.deepEqual(
    INSTANT_POLISH_PRESETS.map((p) => p.id),
    ['solo-explainer', 'slide-walkthrough', 'live-class', 'cam-only']
  );
  for (const preset of INSTANT_POLISH_PRESETS) {
    assert.ok(preset.name.length > 0);
    assert.ok(preset.summary.length > 0);
    assert.ok(preset.techReadout.length > 0);
  }
});

test('applyInstantPreset applies layout, zoom mode, and preserves resolution and camera effects', () => {
  const result = applyInstantPreset('live-class', { ...baseStage, resolution: '2160p' }, baseWebcam, DEFAULT_STAGE_DESIGN);
  assert.equal(result.stageConfig.layout, 'side-by-side');
  assert.equal(result.stageConfig.resolution, '2160p');
  assert.equal(result.autoZoomMode, 'off');
  assert.equal(result.stageDesign.lowerThird.enabled, true);

  const walkthrough = applyInstantPreset('slide-walkthrough', baseStage, baseWebcam, DEFAULT_STAGE_DESIGN);
  assert.equal(walkthrough.autoZoomMode, 'dynamic');
  assert.equal(walkthrough.stageConfig.slidePadding, 0);

  const camOnly = applyInstantPreset('cam-only', baseStage, baseWebcam, DEFAULT_STAGE_DESIGN);
  assert.equal(camOnly.stageConfig.layout, 'camera-only');
  assert.equal(camOnly.webcamConfig.autoCenter, true);
});
