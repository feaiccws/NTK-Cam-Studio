import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_INTRO_BUMPER,
  DEFAULT_OUTRO_BUMPER,
  planStitchedTimeline,
} from './multiTakeStitcher';

describe('multiTakeStitcher', () => {
  it('plans intro, takes, outro and shifts captions accurately across segments', () => {
    const plan = planStitchedTimeline(
      [
        {
          id: 't1',
          label: 'Take 1',
          durationSec: 10,
          width: 1920,
          height: 1080,
          captions: [{ id: 'c1', startSec: 1, endSec: 4, text: 'Welcome everyone' }],
        },
        {
          id: 't2',
          label: 'Take 2',
          durationSec: 8,
          width: 1920,
          height: 1080,
          captions: [{ id: 'c2', startSec: 2, endSec: 6, text: 'Here is the demo' }],
        },
      ],
      { ...DEFAULT_INTRO_BUMPER, enabled: true, durationSec: 2.5 },
      { ...DEFAULT_OUTRO_BUMPER, enabled: true, durationSec: 3 }
    );

    assert.equal(plan.segments.length, 4);
    assert.equal(plan.segments[0].kind, 'intro');
    assert.equal(plan.segments[1].startSec, 2.5);
    assert.equal(plan.segments[2].startSec, 12.5);
    assert.equal(plan.segments[3].kind, 'outro');
    assert.equal(plan.totalDurationSec, 23.5);

    assert.equal(plan.mergedCaptions.length, 2);
    assert.equal(plan.mergedCaptions[0].startSec, 3.5);
    assert.equal(plan.mergedCaptions[0].endSec, 6.5);
    assert.equal(plan.mergedCaptions[1].startSec, 14.5);
    assert.equal(plan.mergedCaptions[1].endSec, 18.5);
  });

  it('omits bumpers when disabled', () => {
    const plan = planStitchedTimeline(
      [
        { id: 't1', durationSec: 5, width: 1280, height: 720 },
      ],
      { ...DEFAULT_INTRO_BUMPER, enabled: false },
      { ...DEFAULT_OUTRO_BUMPER, enabled: false }
    );

    assert.equal(plan.segments.length, 1);
    assert.equal(plan.totalDurationSec, 5);
    assert.equal(plan.width, 1280);
  });
});
