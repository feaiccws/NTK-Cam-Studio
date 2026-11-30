import test from 'node:test';
import assert from 'node:assert/strict';
import { buildVirtualOutputDescriptor, formatVirtualOutputReadout } from './virtualOutput';

test('buildVirtualOutputDescriptor resolves exact dimensions and clamps fps', () => {
  const desc = buildVirtualOutputDescriptor({
    aspectRatio: '16:9',
    resolution: '1080p',
    fps: 30,
    state: 'pip-monitor',
  });
  assert.equal(desc.width, 1920);
  assert.equal(desc.height, 1080);
  assert.equal(desc.fps, 30);
  assert.equal(formatVirtualOutputReadout(desc), '1920×1080 · 30fps · CLEAN MONITOR');

  const vertical = buildVirtualOutputDescriptor({
    aspectRatio: '9:16',
    resolution: '720p',
    fps: 120,
    state: 'standby',
  });
  assert.equal(vertical.width, 720);
  assert.equal(vertical.height, 1280);
  assert.equal(vertical.fps, 60);
  assert.equal(formatVirtualOutputReadout(vertical), '720×1280 · 60fps · READY');
});
