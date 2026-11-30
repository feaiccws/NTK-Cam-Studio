import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateTotalTakeBytes,
  formatStorageBytes,
  hydrateTakeRecord,
  serializeTakeRecord,
} from './takesStorage';
import type { RecordedClip } from '../types/studio';

describe('takesStorage', () => {
  const sampleClip: RecordedClip = {
    id: 'take-101',
    label: 'Take 1 · Intro',
    blob: new Blob([new Uint8Array(2048)], { type: 'video/webm' }),
    url: 'blob:http://localhost/old-url',
    mimeType: 'video/webm',
    extension: 'webm',
    durationSec: 18.4,
    width: 1920,
    height: 1080,
    aspectRatio: '16:9',
    resolution: '1080p',
    createdAt: 1730000000000,
    captions: [{ id: 'c1', startSec: 0, endSec: 2, text: 'Hello everyone' }],
  };

  it('serializes takes without storing transient blob URLs and hydrates fresh URLs', () => {
    const serialized = serializeTakeRecord(sampleClip);
    assert.equal('url' in serialized, false);
    assert.equal(serialized.id, 'take-101');
    assert.equal(serialized.captions?.length, 1);

    const hydrated = hydrateTakeRecord(serialized, () => 'blob:http://localhost/fresh-url');
    assert.equal(hydrated.url, 'blob:http://localhost/fresh-url');
    assert.equal(hydrated.label, 'Take 1 · Intro');
    assert.equal(hydrated.durationSec, 18.4);
    assert.equal(hydrated.captions?.[0]?.text, 'Hello everyone');
  });

  it('calculates total byte footprint and formats human-readable storage sizes', () => {
    const total = calculateTotalTakeBytes([
      { blob: new Blob([new Uint8Array(1024)]) },
      { blob: new Blob([new Uint8Array(2048)]) },
    ]);
    assert.equal(total, 3072);
    assert.equal(formatStorageBytes(512), '512 B');
    assert.equal(formatStorageBytes(2048), '2.0 KB');
    assert.equal(formatStorageBytes(5.5 * 1024 * 1024), '5.5 MB');
    assert.equal(formatStorageBytes(1.25 * 1024 * 1024 * 1024), '1.25 GB');
  });
});
