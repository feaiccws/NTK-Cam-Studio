import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampSlideDurationSec,
  computeCountdownSnapshot,
  computeTotalDeckDurationSec,
  formatCountdownClock,
  formatDurationSummary,
  isBackgroundRemovalEnabled,
  isVirtualReplacementBg,
  resolveNextSlideIndex,
  resolveVirtualBgToggle,
} from './smartAutoAdvance';

test('clampSlideDurationSec handles manual hold (0), negatives, and bounds', () => {
  assert.equal(clampSlideDurationSec(0), 0);
  assert.equal(clampSlideDurationSec(-5), 0);
  assert.equal(clampSlideDurationSec(NaN), 0);
  assert.equal(clampSlideDurationSec(1), 2);
  assert.equal(clampSlideDurationSec(12.4), 12);
  assert.equal(clampSlideDurationSec(999), 600);
});

test('computeCountdownSnapshot computes progress, clock label, and completion accurately', () => {
  const hold = computeCountdownSnapshot(0, 5000);
  assert.equal(hold.formatted, 'Hold');
  assert.equal(hold.isComplete, false);
  assert.equal(hold.progress, 0);

  const mid = computeCountdownSnapshot(10, 4200);
  assert.equal(mid.totalMs, 10000);
  assert.equal(mid.remainingSecCeil, 5);
  assert.equal(mid.formatted, '0:05');
  assert.ok(Math.abs(mid.progress - 0.58) < 0.001);
  assert.equal(mid.isComplete, false);

  const done = computeCountdownSnapshot(10, 0);
  assert.equal(done.isComplete, true);
  assert.equal(done.progress, 1);
  assert.equal(done.formatted, '0:00');
});

test('resolveNextSlideIndex advances sequentially and honors loop flag', () => {
  assert.equal(resolveNextSlideIndex(0, 4, false), 1);
  assert.equal(resolveNextSlideIndex(2, 4, false), 3);
  assert.equal(resolveNextSlideIndex(3, 4, false), null);
  assert.equal(resolveNextSlideIndex(3, 4, true), 0);
  assert.equal(resolveNextSlideIndex(0, 1, true), null);
});

test('deck duration summaries and clock formatting behave consistently', () => {
  assert.equal(
    computeTotalDeckDurationSec([{ autoAdvanceSec: 10 }, { autoAdvanceSec: 0 }, { autoAdvanceSec: 15 }]),
    25
  );
  assert.equal(formatDurationSummary(0), 'Manual');
  assert.equal(formatDurationSummary(45), '45s');
  assert.equal(formatDurationSummary(120), '2m');
  assert.equal(formatDurationSummary(135), '2m 15s');
  assert.equal(formatCountdownClock(75), '1:15');
});

test('webcam background removal helpers toggle cleanly between transparent and virtual backgrounds', () => {
  assert.equal(isBackgroundRemovalEnabled('none'), false);
  assert.equal(isBackgroundRemovalEnabled('blur-light'), false);
  assert.equal(isBackgroundRemovalEnabled('remove'), true);
  assert.equal(isBackgroundRemovalEnabled('studio-dark'), true);
  assert.equal(isBackgroundRemovalEnabled('color'), true);
  assert.equal(isVirtualReplacementBg('remove'), false);
  assert.equal(isVirtualReplacementBg('color'), true);

  // Switch from transparent -> virtual restores last chosen virtual mode
  assert.equal(resolveVirtualBgToggle('remove', 'virtual', 'bokeh', false), 'bokeh');
  // Switch to virtual when custom photo exists and last virtual was custom
  assert.equal(resolveVirtualBgToggle('remove', 'virtual', 'custom', true), 'custom');
  // Switch to virtual when custom photo was cleared falls back to studio-dark
  assert.equal(resolveVirtualBgToggle('remove', 'virtual', 'custom', false), 'studio-dark');
  // Switch from virtual -> transparent returns 'remove'
  assert.equal(resolveVirtualBgToggle('modern-office', 'transparent', 'modern-office', false), 'remove');
});
