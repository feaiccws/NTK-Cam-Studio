import test from 'node:test';
import assert from 'node:assert/strict';
import type { StageConfig, StageDesignConfig, WebcamConfig } from '../types/studio';
import { DEFAULT_STAGE_DESIGN, DEFAULT_WEBCAM_EFFECTS } from './studioEffects';
import {
  createDefaultScenePresets,
  createSceneFromStudioState,
  deleteScenePreset,
  describeSceneSummary,
  parseScenePresets,
  updateSceneFromStudioState,
} from './scenePresets';

const SAMPLE_STAGE: StageConfig = {
  aspectRatio: '16:9',
  resolution: '1080p',
  layout: 'side-by-side',
  sourceMode: 'slides',
  backdropId: 'slate-depth',
  slidePadding: 24,
  slideRadius: 12,
  transition: 'crossfade',
};

const SAMPLE_WEBCAM: WebcamConfig = {
  enabled: true,
  shape: 'rounded',
  scale: 0.3,
  x: 0.85,
  y: 0.76,
  mirror: true,
  autoCenter: false,
  backgroundBlur: false,
  borderStyle: 'accent',
  shadow: true,
  effects: {
    ...DEFAULT_WEBCAM_EFFECTS,
    filterPreset: 'cinema',
    virtualBg: 'bokeh',
  },
};

const SAMPLE_DESIGN: StageDesignConfig = {
  ...DEFAULT_STAGE_DESIGN,
  lowerThird: { ...DEFAULT_STAGE_DESIGN.lowerThird, enabled: true },
  textOverlays: [
    {
      id: 'ov-1',
      text: 'Product Walkthrough',
      style: 'headline',
      x: 0.5,
      y: 0.16,
      textColor: '#ffffff',
      bgColor: '#0f172a',
      fontSize: 38,
    },
  ],
};

test('createDefaultScenePresets includes Solo Talk, Interview, and Demo scenes', () => {
  const defaults = createDefaultScenePresets();
  const names = defaults.map((s) => s.name);
  assert.deepEqual(names, ['Solo Talk', 'Interview', 'Demo']);
  assert.equal(defaults[0].layout, 'camera-only');
  assert.equal(defaults[1].layout, 'side-by-side');
  assert.equal(defaults[2].layout, 'pip');
});

test('createSceneFromStudioState deep-clones webcam effects and text overlays', () => {
  const overlays = SAMPLE_DESIGN.textOverlays.map((o) => ({ ...o }));
  const designCopy: StageDesignConfig = { ...SAMPLE_DESIGN, textOverlays: overlays };
  const webcamCopy: WebcamConfig = { ...SAMPLE_WEBCAM, effects: { ...SAMPLE_WEBCAM.effects } };

  const saved = createSceneFromStudioState('  Keynote Pitch  ', SAMPLE_STAGE, webcamCopy, designCopy, 'custom-1');
  assert.equal(saved.name, 'Keynote Pitch');
  assert.equal(saved.layout, 'side-by-side');
  assert.equal(saved.webcam.effects.virtualBg, 'bokeh');
  assert.equal(saved.textOverlays.length, 1);

  // Mutating originals must not leak into saved scene
  webcamCopy.effects.virtualBg = 'none';
  overlays[0].text = 'Mutated';
  assert.equal(saved.webcam.effects.virtualBg, 'bokeh');
  assert.equal(saved.textOverlays[0].text, 'Product Walkthrough');
});

test('updateSceneFromStudioState preserves scene ID and built-in status', () => {
  const defaults = createDefaultScenePresets();
  const updated = updateSceneFromStudioState(
    defaults[0],
    { ...SAMPLE_STAGE, layout: 'pip' },
    SAMPLE_WEBCAM,
    SAMPLE_DESIGN
  );
  assert.equal(updated.id, defaults[0].id);
  assert.equal(updated.isBuiltIn, true);
  assert.equal(updated.layout, 'pip');
  assert.equal(updated.textOverlays[0].text, 'Product Walkthrough');
});

test('deleteScenePreset removes custom scenes while keeping built-ins safe', () => {
  const defaults = createDefaultScenePresets();
  const custom = createSceneFromStudioState('My Setup', SAMPLE_STAGE, SAMPLE_WEBCAM, SAMPLE_DESIGN, 'custom-x');
  const all = [...defaults, custom];

  const afterCustomDel = deleteScenePreset(all, 'custom-x');
  assert.equal(afterCustomDel.length, 3);

  const afterBuiltInAttempt = deleteScenePreset(afterCustomDel, defaults[0].id);
  assert.equal(afterBuiltInAttempt.length, 3);
});

test('parseScenePresets restores valid JSON and falls back cleanly on corrupt input', () => {
  const custom = createSceneFromStudioState('Podcast', SAMPLE_STAGE, SAMPLE_WEBCAM, SAMPLE_DESIGN, 'pod-1');
  const raw = JSON.stringify([...createDefaultScenePresets(), custom]);
  const parsed = parseScenePresets(raw);
  assert.equal(parsed.length, 4);
  assert.equal(parsed[3].name, 'Podcast');
  assert.equal(parsed[3].webcam.effects.virtualBg, 'bokeh');
  assert.match(describeSceneSummary(parsed[3]), /Split · Bokeh BG · 1 text/);

  assert.equal(parseScenePresets('not-json{{').length, 3);
  assert.equal(parseScenePresets('[]').length, 3);
});
