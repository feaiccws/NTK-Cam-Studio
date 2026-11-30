import test from 'node:test';
import assert from 'node:assert/strict';
import type { SlideItem } from '../types/studio';
import {
  buildSlideTextCacheEntry,
  computePreloadOrder,
  summarizeSlideCacheReadiness,
} from './slidePreloader';

function makeSlide(id: string, title: string, notes?: string): SlideItem {
  return {
    id,
    title,
    dataUrl: `data:image/png;base64,${id}`,
    width: 1920,
    height: 1080,
    sourceType: 'template',
    notes,
  };
}

test('computePreloadOrder prioritizes current, upcoming lookahead, previous, then rest', () => {
  const order = computePreloadOrder(6, 2, {
    autoAdvanceEnabled: false,
    autoAdvanceLoop: false,
  });

  // Active (2), forward lookahead (3, 4), previous (1), remaining (0, 5)
  assert.deepEqual(order, [2, 3, 4, 1, 0, 5]);
});

test('computePreloadOrder expands lookahead and wraps around when Smart Auto-Advance loop is active', () => {
  const order = computePreloadOrder(4, 2, {
    autoAdvanceEnabled: true,
    autoAdvanceLoop: true,
  });

  // Active (2), forward + wrap (3, 0, 1) — all 4 slides covered in playback order
  assert.deepEqual(order, [2, 3, 0, 1]);
  assert.deepEqual(
    computePreloadOrder(0, 0, { autoAdvanceEnabled: true, autoAdvanceLoop: false }),
    []
  );
});

test('buildSlideTextCacheEntry normalizes whitespace and counts words accurately', () => {
  const entry = buildSlideTextCacheEntry(
    makeSlide('s1', '  Q4 Architecture  ', 'Welcome everyone.\r\nLet us review the metrics.')
  );
  assert.equal(entry.slideId, 's1');
  assert.equal(entry.title, 'Q4 Architecture');
  assert.equal(entry.notesText, 'Welcome everyone.\nLet us review the metrics.');
  assert.equal(entry.wordCount, 9);
});

test('summarizeSlideCacheReadiness reports total cached slides and next-slide readiness', () => {
  const slides = [
    makeSlide('s1', 'Slide 1'),
    makeSlide('s2', 'Slide 2'),
    makeSlide('s3', 'Slide 3'),
  ];
  const readySet = new Set(['s1', 's2']);

  const summaryAt0 = summarizeSlideCacheReadiness(slides, 0, false, (s) => readySet.has(s.id));
  assert.equal(summaryAt0.readyCount, 2);
  assert.equal(summaryAt0.totalCount, 3);
  assert.equal(summaryAt0.nextSlideIndex, 1);
  assert.equal(summaryAt0.nextSlideReady, true);

  const summaryAt1 = summarizeSlideCacheReadiness(slides, 1, false, (s) => readySet.has(s.id));
  assert.equal(summaryAt1.nextSlideIndex, 2);
  assert.equal(summaryAt1.nextSlideReady, false);

  // At end with loop enabled, next slide wraps to slide 0 (which is ready)
  const summaryAtEndLoop = summarizeSlideCacheReadiness(slides, 2, true, (s) =>
    readySet.has(s.id)
  );
  assert.equal(summaryAtEndLoop.nextSlideIndex, 0);
  assert.equal(summaryAtEndLoop.nextSlideReady, true);
});
