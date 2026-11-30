import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildPreferencesMutableFields,
  buildScenePresetMutableFields,
  buildSlideDeckMutableFields,
  buildSlideDocMutableFields,
  buildWorkspaceMutableFields,
  computeSyncFingerprint,
  fromCloudFilterPreset,
  fromCloudResolution,
  fromCloudWatermarkSize,
  hydratePreferencesFromCloud,
  hydrateScenePresetFromCloud,
  hydrateSlideFromCloud,
  isValidCloudImageDataUrl,
  MAX_CLOUD_TEXT_OVERLAYS,
  sanitizeFirestoreId,
  sanitizeHexColor,
  sanitizeOptionalFirestoreId,
  toCloudFilterPreset,
  toCloudResolution,
  toCloudSlideSourceType,
  toCloudWatermarkSize,
} from './cloudSync';
import { createDefaultScenePresets } from './scenePresets';
import { DEFAULT_STAGE_DESIGN, DEFAULT_WEBCAM_EFFECTS } from './studioEffects';
import type { SlideItem, StageConfig } from '../types/studio';

const SAMPLE_PNG_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

test('sanitizeFirestoreId strips invalid characters and enforces 1..128 bounds', () => {
  assert.equal(sanitizeFirestoreId('deck/../evil!@#id', 'fallback'), 'deck-evil-id');
  assert.equal(sanitizeFirestoreId('   ', 'default-deck'), 'default-deck');
  assert.equal(sanitizeFirestoreId('a'.repeat(200), 'fallback').length, 128);
  assert.equal(sanitizeOptionalFirestoreId(null), '');
  assert.equal(sanitizeOptionalFirestoreId('scene-solo-talk'), 'scene-solo-talk');
});

test('sanitizeHexColor validates 6-digit hex strings and falls back safely', () => {
  assert.equal(sanitizeHexColor('#2563eb'), '#2563eb');
  assert.equal(sanitizeHexColor('#AABBCC'), '#AABBCC');
  assert.equal(sanitizeHexColor('rgb(0,0,0)', '#112233'), '#112233');
  assert.equal(sanitizeHexColor('#123', '#0f172a'), '#0f172a');
});

test('isValidCloudImageDataUrl mirrors Firestore O(1) prefix and 450KB limit', () => {
  assert.equal(isValidCloudImageDataUrl(SAMPLE_PNG_DATA_URL), true);
  assert.equal(isValidCloudImageDataUrl('data:image/jpeg;base64,AAAA123456'), true);
  assert.equal(isValidCloudImageDataUrl('data:image/webp;base64,AAAA123456'), true);
  assert.equal(isValidCloudImageDataUrl('data:image/svg+xml;base64,PHN2Zz4='), false);
  assert.equal(isValidCloudImageDataUrl('https://evil.example/img.png'), false);
  assert.equal(
    isValidCloudImageDataUrl('data:image/png;base64,' + 'A'.repeat(450001)),
    false
  );
});

test('bidirectional enum mappers round-trip resolution, watermark size, and camera filters', () => {
  assert.equal(toCloudResolution('2160p'), '4k');
  assert.equal(fromCloudResolution('4k'), '2160p');
  assert.equal(fromCloudResolution('1080p'), '1080p');

  assert.equal(toCloudWatermarkSize(0.7), 'sm');
  assert.equal(toCloudWatermarkSize(1.0), 'md');
  assert.equal(toCloudWatermarkSize(1.6), 'lg');
  assert.equal(fromCloudWatermarkSize('sm'), 0.75);
  assert.equal(fromCloudWatermarkSize('md'), 1.0);
  assert.equal(fromCloudWatermarkSize('lg'), 1.45);

  assert.equal(toCloudFilterPreset('cinema'), 'cinematic');
  assert.equal(fromCloudFilterPreset('cinematic'), 'cinema');
  assert.equal(toCloudFilterPreset('bw'), 'monochrome');
  assert.equal(fromCloudFilterPreset('monochrome'), 'bw');
  assert.equal(toCloudFilterPreset('vintage'), 'soft-glow');
  assert.equal(fromCloudFilterPreset('soft-glow'), 'vintage');

  assert.equal(toCloudSlideSourceType('starter'), 'template');
  assert.equal(toCloudSlideSourceType('pdf'), 'pdf');
});

test('buildWorkspaceMutableFields emits exact allowed keys and clamps lengths', () => {
  const payload = buildWorkspaceMutableFields({
    displayName: 'N'.repeat(120),
    activeDeckId: 'my deck!',
    activeSceneId: 'scene-demo',
  });
  assert.deepEqual(Object.keys(payload).sort(), ['activeDeckId', 'activeSceneId', 'displayName']);
  assert.equal(payload.displayName.length, 80);
  assert.equal(payload.activeDeckId, 'my-deck');
  assert.equal(payload.activeSceneId, 'scene-demo');
});

test('buildPreferencesMutableFields & hydratePreferencesFromCloud round-trip exact rule keys', () => {
  const stageConfig: StageConfig = {
    aspectRatio: '9:16',
    resolution: '2160p',
    layout: 'side-by-side',
    sourceMode: 'slides',
    backdropId: 'slate-depth',
    slidePadding: 999,
    slideRadius: -5,
    transition: 'crossfade',
  };

  const payload = buildPreferencesMutableFields({
    themePreference: 'dark',
    stageConfig,
    stageDesign: {
      ...DEFAULT_STAGE_DESIGN,
      lowerThird: {
        ...DEFAULT_STAGE_DESIGN.lowerThird,
        name: 'Alex Morgan',
        title: 'Principal Engineer',
        style: 'glass',
        accentColor: '#10b981',
      },
      watermark: {
        ...DEFAULT_STAGE_DESIGN.watermark,
        text: 'NTK STUDIO',
        opacity: 0.75,
        size: 1.5,
      },
    },
    teleprompter: {
      script: 'Hello world script',
      fontSize: 28,
      scrollSpeed: 48,
      isScrolling: false,
      isFloatingOpen: false,
      opacity: 0.9,
    },
    audioNormalizationEnabled: true,
    audioTargetPeakDbfs: -2.0,
  });

  // Exact 19 mutable keys matching firestore.rules affectedKeys().hasOnly(...)
  assert.equal(Object.keys(payload).length, 19);
  assert.equal(payload.resolution, '4k');
  assert.equal(payload.slidePadding, 80);
  assert.equal(payload.slideRadius, 0);
  assert.equal(payload.watermarkSize, 'lg');

  const hydrated = hydratePreferencesFromCloud(payload as unknown as Record<string, unknown>);
  assert.equal(hydrated.themePreference, 'dark');
  assert.equal(hydrated.stagePatch.resolution, '2160p');
  assert.equal(hydrated.stagePatch.aspectRatio, '9:16');
  assert.equal(hydrated.stagePatch.layout, 'side-by-side');
  assert.equal(hydrated.lowerThirdPatch.name, 'Alex Morgan');
  assert.equal(hydrated.lowerThirdPatch.accentColor, '#10b981');
  assert.equal(hydrated.watermarkPatch.size, 1.45);
  assert.equal(hydrated.teleprompterPatch.script, 'Hello world script');
});

test('buildScenePresetMutableFields omits customBgUrl, clamps overlays to 12, and round-trips', () => {
  const starter = createDefaultScenePresets()[0];
  const bloatedScene = {
    ...starter,
    webcam: {
      ...starter.webcam,
      effects: {
        ...DEFAULT_WEBCAM_EFFECTS,
        filterPreset: 'cinema' as const,
        brightness: 180,
        virtualBg: 'custom' as const,
        customBgUrl: 'data:image/png;base64,HUGE_LOCAL_FILE',
      },
    },
    textOverlays: Array.from({ length: 18 }, (_, i) => ({
      id: `ov-${i}`,
      text: `Overlay ${i}`,
      style: 'badge' as const,
      x: 0.5,
      y: 0.2,
      textColor: '#ffffff',
      bgColor: 'not-a-hex',
      fontSize: 20,
    })),
  };

  const payload = buildScenePresetMutableFields(bloatedScene);
  assert.equal(Object.keys(payload.webcam.effects).length, 10);
  assert.equal('customBgUrl' in payload.webcam.effects, false);
  assert.equal(payload.webcam.effects.virtualBg, 'custom');
  assert.equal(payload.webcam.effects.brightness, 160);
  assert.equal(payload.webcam.effects.filterPreset, 'cinematic');
  assert.equal(payload.textOverlays.length, MAX_CLOUD_TEXT_OVERLAYS);
  assert.equal(payload.textOverlays[0].bgColor, '#0f172a');

  const hydrated = hydrateScenePresetFromCloud(
    starter.id,
    payload as unknown as Record<string, unknown>
  );
  assert.ok(hydrated);
  assert.equal(hydrated.webcam.effects.filterPreset, 'cinema');
  assert.equal(hydrated.textOverlays.length, MAX_CLOUD_TEXT_OVERLAYS);
});

test('buildSlideDeckMutableFields and buildSlideDocMutableFields clamp and round-trip cleanly', () => {
  const deckPayload = buildSlideDeckMutableFields({
    title: '  Keynote Deck  ',
    slideCount: 4,
    activeSlideIndex: 10,
    autoAdvanceLoop: true,
  });
  assert.equal(deckPayload.title, 'Keynote Deck');
  assert.equal(deckPayload.activeSlideIndex, 3);
  assert.equal(deckPayload.autoAdvanceLoop, true);

  const slide: SlideItem = {
    id: 'starter-1',
    title: '01. Cover',
    dataUrl: SAMPLE_PNG_DATA_URL,
    width: 1600,
    height: 900,
    sourceType: 'starter',
    notes: 'Welcome everyone',
    autoAdvanceSec: 15,
    transition: 'push',
    adjustments: { brightness: 110, contrast: 105, saturation: 95 },
  };

  const slidePayload = buildSlideDocMutableFields(slide, 0, SAMPLE_PNG_DATA_URL);
  assert.equal(slidePayload.sourceType, 'template');
  assert.equal(slidePayload.transition, 'push');
  assert.equal(slidePayload.autoAdvanceSec, 15);

  const hydrated = hydrateSlideFromCloud(
    slide.id,
    slidePayload as unknown as Record<string, unknown>
  );
  assert.ok(hydrated);
  assert.equal(hydrated.orderIndex, 0);
  assert.equal(hydrated.slide.title, '01. Cover');
  assert.equal(hydrated.slide.transition, 'push');
  assert.equal(hydrated.slide.notes, 'Welcome everyone');

  // Fingerprint determinism check
  assert.equal(
    computeSyncFingerprint(slidePayload),
    computeSyncFingerprint(buildSlideDocMutableFields(hydrated.slide, 0, SAMPLE_PNG_DATA_URL))
  );
});
