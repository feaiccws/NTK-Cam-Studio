import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildProjectBackupFilename,
  parseStudioProjectBundle,
  serializeStudioProjectBundle,
} from './projectBundle';
import { DEFAULT_AUDIO_MIXER } from './audioMixer';
import { createDefaultScenePresets } from './scenePresets';
import { BACKDROP_PRESETS } from './starterSlides';
import { DEFAULT_STAGE_DESIGN, DEFAULT_WEBCAM_EFFECTS } from './studioEffects';

test('serializeStudioProjectBundle and parseStudioProjectBundle round-trip full studio state including custom media assets', () => {
  const tinyPng =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
  const fixtureSlides = [
    {
      id: 'slide-1',
      title: 'Intro',
      dataUrl: tinyPng,
      width: 1280,
      height: 720,
      sourceType: 'starter' as const,
      notes: 'Welcome everyone',
      autoAdvanceSec: 15,
      transition: 'fade' as const,
    },
    {
      id: 'slide-2',
      title: 'Demo',
      dataUrl: tinyPng,
      width: 1280,
      height: 720,
      sourceType: 'starter' as const,
      notes: 'Live walkthrough',
      autoAdvanceSec: 20,
      transition: 'slide' as const,
    },
  ];
  const json = serializeStudioProjectBundle({
    deckTitle: 'Keynote Deck 2026',
    activeSlideIndex: 1,
    autoAdvanceLoop: true,
    slides: fixtureSlides,
    scenes: createDefaultScenePresets(),
    activeSceneId: 'scene-solo-talk',
    stageConfig: {
      aspectRatio: '16:9',
      resolution: '1080p',
      layout: 'pip',
      sourceMode: 'slides',
      backdropId: BACKDROP_PRESETS[0].id,
      slidePadding: 16,
      slideRadius: 12,
      transition: 'crossfade',
    },
    webcamConfig: {
      enabled: true,
      shape: 'circle',
      scale: 0.28,
      x: 0.86,
      y: 0.77,
      mirror: true,
      autoCenter: true,
      backgroundBlur: false,
      borderStyle: 'subtle',
      shadow: true,
      effects: {
        ...DEFAULT_WEBCAM_EFFECTS,
        virtualBg: 'custom',
        customBgUrl: tinyPng,
      },
    },
    stageDesign: {
      ...DEFAULT_STAGE_DESIGN,
      watermark: {
        ...DEFAULT_STAGE_DESIGN.watermark,
        enabled: true,
        logoDataUrl: tinyPng,
      },
    },
    teleprompter: {
      script: 'Hello world',
      fontSize: 24,
      scrollSpeed: 40,
      opacity: 0.85,
      mirror: true,
    },
    audioNormalizationEnabled: true,
    audioTargetPeakDbfs: -1.5,
    audioMixer: { ...DEFAULT_AUDIO_MIXER, screenAudioVolume: 0.6 },
    autoZoomConfig: { mode: 'dynamic', easingMs: 420, holdSec: 4 },
    themePreference: 'dark',
  });

  const restored = parseStudioProjectBundle(json);
  assert.equal(restored.deckTitle, 'Keynote Deck 2026');
  assert.equal(restored.activeSlideIndex, 1);
  assert.equal(restored.autoAdvanceLoop, true);
  assert.equal(restored.stageDesign.watermark.logoDataUrl, tinyPng);
  assert.equal(restored.webcamConfig.effects.customBgUrl, tinyPng);
  assert.equal(restored.teleprompter.mirror, true);
  assert.equal(restored.autoZoomConfig?.mode, 'dynamic');
  assert.equal(restored.audioMixer.screenAudioVolume, 0.6);
  assert.equal(restored.themePreference, 'dark');

  assert.match(
    buildProjectBackupFilename('Keynote Deck 2026', new Date('2026-11-29T10:00:00Z')),
    /^keynote-deck-2026-2026-11-29\.ntkstudio\.json$/
  );
});

test('parseStudioProjectBundle rejects corrupted or wrong-format files cleanly', () => {
  assert.throws(() => parseStudioProjectBundle('{not json'), /Invalid project file/);
  assert.throws(() => parseStudioProjectBundle('{"format":"other","version":1}'), /Unsupported/);
});
