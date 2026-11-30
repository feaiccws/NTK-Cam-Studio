import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampZoomFocus,
  computeZoomSourceRect,
  createZoomKeyframe,
  deleteZoomKeyframe,
  easeInOutCubic,
  evaluateZoomTransform,
  getModeTargetScale,
  upsertZoomKeyframe,
  zoomTransformToCss,
} from './autoZoom';

test('getModeTargetScale returns deterministic scales for off/subtle/dynamic', () => {
  assert.equal(getModeTargetScale('off'), 1);
  assert.equal(getModeTargetScale('subtle'), 1.35);
  assert.equal(getModeTargetScale('dynamic'), 1.72);
});

test('clampZoomFocus prevents edge reveal when focusing near corners', () => {
  const clamped = clampZoomFocus(0.02, 0.99, 2.0);
  // At 2x zoom, halfSpan = 0.25 -> focus must stay within [0.25, 0.75]
  assert.equal(clamped.focusX, 0.25);
  assert.equal(clamped.focusY, 0.75);

  const identity = clampZoomFocus(0.1, 0.9, 1.0);
  assert.deepEqual(identity, { focusX: 0.5, focusY: 0.5 });
});

test('computeZoomSourceRect stays inside canvas dimensions', () => {
  const rect = computeZoomSourceRect(1920, 1080, 1.5, 0.95, 0.1);
  assert.equal(rect.width, 1280);
  assert.equal(rect.height, 720);
  assert.ok(rect.x >= 0 && rect.x + rect.width <= 1920.001);
  assert.ok(rect.y >= 0 && rect.y + rect.height <= 1080.001);
});

test('evaluateZoomTransform eases smoothly into peak scale and back out', () => {
  const kf = createZoomKeyframe({
    id: 'k1',
    startSec: 2,
    endSec: 6,
    x: 0.3,
    y: 0.4,
    scale: 1.6,
  });

  // Before keyframe
  assert.equal(evaluateZoomTransform(1.0, [kf]).scale, 1);
  // Mid-ramp in
  const rampIn = evaluateZoomTransform(2.2, [kf], 0.4);
  assert.ok(rampIn.scale > 1.05 && rampIn.scale < 1.55);
  // Sustained hold
  const hold = evaluateZoomTransform(4.0, [kf], 0.4);
  assert.equal(hold.scale, 1.6);
  // After keyframe
  assert.equal(evaluateZoomTransform(6.5, [kf]).scale, 1);
});

test('upsertZoomKeyframe sorts by startSec and deleteZoomKeyframe removes target', () => {
  const a = createZoomKeyframe({ id: 'a', startSec: 8, endSec: 11, x: 0.5, y: 0.5, scale: 1.4 });
  const b = createZoomKeyframe({ id: 'b', startSec: 2, endSec: 5, x: 0.4, y: 0.4, scale: 1.5 });
  const merged = upsertZoomKeyframe([a], b);
  assert.deepEqual(
    merged.map((k) => k.id),
    ['b', 'a']
  );
  const updated = upsertZoomKeyframe(merged, { ...a, scale: 1.8 });
  assert.equal(updated.find((k) => k.id === 'a')?.scale, 1.8);
  const deleted = deleteZoomKeyframe(updated, 'b');
  assert.deepEqual(
    deleted.map((k) => k.id),
    ['a']
  );
});

test('easeInOutCubic and zoomTransformToCss produce valid outputs', () => {
  assert.equal(easeInOutCubic(0), 0);
  assert.equal(easeInOutCubic(0.5), 0.5);
  assert.equal(easeInOutCubic(1), 1);

  const css = zoomTransformToCss({ scale: 1.5, focusX: 0.35, focusY: 0.6 });
  assert.equal(css.transform, 'scale(1.5000)');
  assert.equal(css.transformOrigin, '35.00% 60.00%');
});
