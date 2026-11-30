import assert from 'node:assert/strict';
import test from 'node:test';
import {
  clampTeleprompterScrollSpeed,
  computeTeleprompterReadProgress,
  estimateTeleprompterScrollDistancePx,
  formatTeleprompterTimer,
} from './teleprompterTimer';

test('clampTeleprompterScrollSpeed bounds invalid and extreme scroll speeds', () => {
  assert.equal(clampTeleprompterScrollSpeed(5), 10);
  assert.equal(clampTeleprompterScrollSpeed(250), 110);
  assert.equal(clampTeleprompterScrollSpeed(Number.NaN), 32);
  assert.equal(clampTeleprompterScrollSpeed(45), 45);
});

test('computeTeleprompterReadProgress returns zeroed progress for empty script', () => {
  const result = computeTeleprompterReadProgress({
    script: '   ',
    fontSize: 22,
    scrollSpeed: 35,
    liveMetrics: null,
  });
  assert.equal(result.progressPct, 0);
  assert.equal(result.totalDurationSec, 0);
  assert.equal(result.readDurationSec, 0);
  assert.equal(result.remainingDurationSec, 0);
});

test('computeTeleprompterReadProgress uses live scroll metrics and scales inversely with scrollSpeed', () => {
  const slow = computeTeleprompterReadProgress({
    script: 'Hello presentation script',
    fontSize: 22,
    scrollSpeed: 20,
    liveMetrics: { scrollTop: 300, maxScroll: 600, clientHeight: 160, scrollHeight: 760 },
  });
  assert.equal(slow.isLiveMeasured, true);
  assert.equal(slow.progressPct, 50);
  assert.equal(slow.totalDurationSec, 30);
  assert.equal(slow.readDurationSec, 15);
  assert.equal(slow.remainingDurationSec, 15);

  const fast = computeTeleprompterReadProgress({
    script: 'Hello presentation script',
    fontSize: 22,
    scrollSpeed: 60,
    liveMetrics: { scrollTop: 300, maxScroll: 600, clientHeight: 160, scrollHeight: 760 },
  });
  assert.equal(fast.progressPct, 50);
  assert.equal(fast.totalDurationSec, 10);
  assert.equal(fast.readDurationSec, 5);
  assert.equal(fast.remainingDurationSec, 5);
});

test('estimateTeleprompterScrollDistancePx increases with longer text and larger font size', () => {
  const shortDist = estimateTeleprompterScrollDistancePx('Short intro line.', 20);
  const longText = Array.from({ length: 10 }, () => 'This is a full presenter sentence with details.').join('\n\n');
  const longDist = estimateTeleprompterScrollDistancePx(longText, 20);
  const bigFontDist = estimateTeleprompterScrollDistancePx(longText, 36);

  assert.ok(longDist > shortDist);
  assert.ok(bigFontDist > longDist);
});

test('formatTeleprompterTimer formats M:SS cleanly', () => {
  assert.equal(formatTeleprompterTimer(0), '0:00');
  assert.equal(formatTeleprompterTimer(-3), '0:00');
  assert.equal(formatTeleprompterTimer(7.4), '0:07');
  assert.equal(formatTeleprompterTimer(65), '1:05');
  assert.equal(formatTeleprompterTimer(125.6), '2:06');
});
