import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeSlideTransitionFrame,
  DEFAULT_SLIDE_TRANSITION,
  getSlideTransitionDurationMs,
  getSlideTransitionShortLabel,
  resolveSlideTransition,
} from './smartTransitions';

test('resolveSlideTransition falls back to default fade when undefined', () => {
  assert.equal(resolveSlideTransition(null), DEFAULT_SLIDE_TRANSITION);
  assert.equal(resolveSlideTransition({}), 'fade');
  assert.equal(resolveSlideTransition({ transition: 'slide' }), 'slide');
  assert.equal(resolveSlideTransition({ transition: 'push' }), 'push');
  assert.equal(resolveSlideTransition({ transition: 'none' }), 'none');
});

test('getSlideTransitionDurationMs and short labels match each transition mode', () => {
  assert.equal(getSlideTransitionDurationMs('none'), 0);
  assert.ok(getSlideTransitionDurationMs('fade') > 0);
  assert.ok(getSlideTransitionDurationMs('slide') > 0);
  assert.ok(getSlideTransitionDurationMs('push') > 0);
  assert.equal(getSlideTransitionShortLabel('none'), 'Cut');
  assert.equal(getSlideTransitionShortLabel('push'), 'Push');
});

test('fade transition interpolates incoming alpha cleanly without horizontal offset', () => {
  const start = computeSlideTransitionFrame(0, 340, 'fade', 1);
  assert.equal(start.active, true);
  assert.equal(start.nextAlpha, 0);
  assert.equal(start.prevAlpha, 1);
  assert.equal(start.nextOffsetXNorm, 0);

  const mid = computeSlideTransitionFrame(170, 340, 'fade', 1);
  assert.equal(mid.active, true);
  assert.equal(mid.nextAlpha, 0.5);
  assert.equal(mid.prevOffsetXNorm, 0);

  const done = computeSlideTransitionFrame(340, 340, 'fade', 1);
  assert.equal(done.active, false);
  assert.equal(done.nextAlpha, 1);
});

test('slide transition glides incoming slide over stationary outgoing slide in both directions', () => {
  const fwdStart = computeSlideTransitionFrame(0, 380, 'slide', 1);
  assert.equal(fwdStart.active, true);
  assert.equal(fwdStart.prevOffsetXNorm, 0);
  assert.equal(fwdStart.nextOffsetXNorm, 1);

  const fwdMid = computeSlideTransitionFrame(190, 380, 'slide', 1);
  assert.equal(fwdMid.prevOffsetXNorm, 0);
  assert.ok(fwdMid.nextOffsetXNorm > 0 && fwdMid.nextOffsetXNorm < 0.5);

  const revStart = computeSlideTransitionFrame(0, 380, 'slide', -1);
  assert.equal(revStart.prevOffsetXNorm, 0);
  assert.equal(revStart.nextOffsetXNorm, -1);
});

test('push transition moves outgoing and incoming slides together edge-to-edge', () => {
  const fwdMid = computeSlideTransitionFrame(200, 400, 'push', 1);
  assert.equal(fwdMid.active, true);
  assert.equal(fwdMid.prevOffsetXNorm, -0.5);
  assert.equal(fwdMid.nextOffsetXNorm, 0.5);
  assert.equal(fwdMid.nextOffsetXNorm - fwdMid.prevOffsetXNorm, 1);

  const revMid = computeSlideTransitionFrame(200, 400, 'push', -1);
  assert.equal(revMid.prevOffsetXNorm, 0.5);
  assert.equal(revMid.nextOffsetXNorm, -0.5);
  assert.equal(revMid.prevOffsetXNorm - revMid.nextOffsetXNorm, 1);

  const noneFrame = computeSlideTransitionFrame(50, 400, 'none', 1);
  assert.equal(noneFrame.active, false);
});
