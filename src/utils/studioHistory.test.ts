import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createStudioHistory,
  pushStudioSnapshot,
  redoStudioHistory,
  undoStudioHistory,
  type StudioSnapshot,
} from './studioHistory';
import { DEFAULT_STAGE_DESIGN } from './studioEffects';
import { BACKDROP_PRESETS } from './starterSlides';

const TINY_PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

function makeFixtureSlides() {
  return [
    {
      id: 'slide-1',
      title: 'Opening',
      dataUrl: TINY_PNG,
      width: 1280,
      height: 720,
      sourceType: 'starter' as const,
    },
    {
      id: 'slide-2',
      title: 'Agenda',
      dataUrl: TINY_PNG,
      width: 1280,
      height: 720,
      sourceType: 'starter' as const,
    },
    {
      id: 'slide-3',
      title: 'Wrap Up',
      dataUrl: TINY_PNG,
      width: 1280,
      height: 720,
      sourceType: 'starter' as const,
    },
  ];
}

function makeSnapshot(overrides?: Partial<StudioSnapshot>): StudioSnapshot {
  return {
    deck: {
      slides: makeFixtureSlides(),
      activeIndex: 0,
    },
    stageConfig: {
      aspectRatio: '16:9',
      resolution: '1080p',
      layout: 'pip',
      sourceMode: 'slides',
      backdropId: BACKDROP_PRESETS[0].id,
      slidePadding: 0,
      slideRadius: 0,
      transition: 'crossfade',
    },
    stageDesign: {
      ...DEFAULT_STAGE_DESIGN,
      lowerThird: { ...DEFAULT_STAGE_DESIGN.lowerThird },
      watermark: { ...DEFAULT_STAGE_DESIGN.watermark },
      textOverlays: [],
    },
    annotations: [],
    ...overrides,
  };
}

test('pushStudioSnapshot records slide deletions and overlay edits, and undo/redo restores them cleanly', () => {
  const s0 = makeSnapshot();
  let history = createStudioHistory(s0);

  // Delete a slide
  const s1 = makeSnapshot({
    deck: {
      slides: s0.deck.slides.slice(1),
      activeIndex: 0,
    },
  });
  history = pushStudioSnapshot(history, s1);
  assert.equal(history.past.length, 1);
  assert.equal(history.present.deck.slides.length, s0.deck.slides.length - 1);

  // Add a text overlay
  const s2 = makeSnapshot({
    deck: s1.deck,
    stageDesign: {
      ...s1.stageDesign,
      textOverlays: [
        {
          id: 'ov-1',
          text: 'Key Point',
          style: 'callout',
          x: 0.5,
          y: 0.2,
          textColor: '#ffffff',
          bgColor: '#2563eb',
          fontSize: 24,
        },
      ],
    },
  });
  history = pushStudioSnapshot(history, s2);
  assert.equal(history.past.length, 2);

  // Undo overlay addition
  const u1 = undoStudioHistory(history);
  assert.ok(u1.snapshot);
  assert.equal(u1.snapshot.stageDesign.textOverlays.length, 0);
  assert.equal(u1.history.future.length, 1);

  // Undo slide deletion
  const u2 = undoStudioHistory(u1.history);
  assert.ok(u2.snapshot);
  assert.equal(u2.snapshot.deck.slides.length, s0.deck.slides.length);
  assert.equal(u2.history.past.length, 0);

  // Redo slide deletion
  const r1 = redoStudioHistory(u2.history);
  assert.ok(r1.snapshot);
  assert.equal(r1.snapshot.deck.slides.length, s0.deck.slides.length - 1);
});

test('pushStudioSnapshot skips identical snapshots and clears redo stack on new branch', () => {
  const s0 = makeSnapshot();
  let history = createStudioHistory(s0, 10);
  const unchanged = pushStudioSnapshot(history, makeSnapshot());
  assert.equal(unchanged.past.length, 0);

  const s1 = makeSnapshot({
    stageConfig: { ...s0.stageConfig, layout: 'side-by-side' },
  });
  history = pushStudioSnapshot(history, s1);
  const undone = undoStudioHistory(history).history;
  assert.equal(undone.future.length, 1);

  const s2 = makeSnapshot({
    stageConfig: { ...s0.stageConfig, layout: 'camera-only' },
  });
  const branched = pushStudioSnapshot(undone, s2);
  assert.equal(branched.future.length, 0);
  assert.equal(branched.present.stageConfig.layout, 'camera-only');
});
