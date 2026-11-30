import test from 'node:test';
import assert from 'node:assert/strict';
import type { SlideItem, SlideVisitSegment } from '../types/studio';
import {
  buildPacingInsightText,
  buildPerformanceSummary,
  classifySlidePacing,
  computePacingToleranceSec,
  formatMetricSeconds,
  formatSignedDeltaSec,
} from './performanceSummary';

const MOCK_SLIDES: SlideItem[] = [
  {
    id: 's1',
    title: '01. Intro',
    dataUrl: 'data:image/png;base64,a',
    width: 1600,
    height: 900,
    sourceType: 'starter',
    autoAdvanceSec: 10,
  },
  {
    id: 's2',
    title: '02. Deep Dive',
    dataUrl: 'data:image/png;base64,b',
    width: 1600,
    height: 900,
    sourceType: 'starter',
    autoAdvanceSec: 10,
  },
  {
    id: 's3',
    title: '03. Metrics',
    dataUrl: 'data:image/png;base64,c',
    width: 1600,
    height: 900,
    sourceType: 'starter',
    autoAdvanceSec: 20,
  },
  {
    id: 's4',
    title: '04. Q&A',
    dataUrl: 'data:image/png;base64,d',
    width: 1600,
    height: 900,
    sourceType: 'starter',
    autoAdvanceSec: 0,
  },
];

test('computePacingToleranceSec applies 25% tolerance with 2s minimum grace buffer', () => {
  assert.equal(computePacingToleranceSec(0), 0);
  assert.equal(computePacingToleranceSec(4), 2);
  assert.equal(computePacingToleranceSec(10), 2.5);
  assert.equal(computePacingToleranceSec(40), 10);
});

test('classifySlidePacing flags over, under, on-target, unvisited, and unpaced slides accurately', () => {
  assert.equal(classifySlidePacing(0, 10, 0), 'unvisited');
  assert.equal(classifySlidePacing(12, 0, 1), 'unpaced');
  assert.equal(classifySlidePacing(11.5, 10, 1), 'on-target');
  assert.equal(classifySlidePacing(14, 10, 1), 'over');
  assert.equal(classifySlidePacing(6, 10, 1), 'under');
  // 2s grace protects short 3s targets from minor 1.5s drift
  assert.equal(classifySlidePacing(4.5, 3, 1), 'on-target');
  assert.equal(classifySlidePacing(5.5, 3, 1), 'over');
});

test('buildPerformanceSummary aggregates multi-visit slides and computes pacing score', () => {
  const segments: SlideVisitSegment[] = [
    { slideId: 's1', slideIndex: 0, slideTitle: '01. Intro', startElapsedSec: 0, endElapsedSec: 6, durationSec: 6 },
    { slideId: 's2', slideIndex: 1, slideTitle: '02. Deep Dive', startElapsedSec: 6, endElapsedSec: 22, durationSec: 16 },
    // Return visit to slide 1 (6 + 5 = 11s total -> on-target for 10s!)
    { slideId: 's1', slideIndex: 0, slideTitle: '01. Intro', startElapsedSec: 22, endElapsedSec: 27, durationSec: 5 },
    { slideId: 's4', slideIndex: 3, slideTitle: '04. Q&A', startElapsedSec: 27, endElapsedSec: 32, durationSec: 5 },
  ];

  const summary = buildPerformanceSummary(MOCK_SLIDES, segments, 32);

  assert.equal(summary.totalRecordedSec, 32);
  assert.equal(summary.totalConfiguredSec, 40);
  assert.equal(summary.slidesVisitedCount, 3);
  assert.equal(summary.onTargetCount, 1); // s1 = 11s vs 10s
  assert.equal(summary.overTimeCount, 1); // s2 = 16s vs 10s
  assert.equal(summary.underTimeCount, 0);
  assert.equal(summary.unvisitedCount, 1); // s3 never visited
  assert.equal(summary.unpacedCount, 1); // s4 had 0s target
  assert.equal(summary.pacingScorePct, 50); // 1 on-target / (1 on-target + 1 over)

  assert.equal(summary.slides[0].actualSec, 11);
  assert.equal(summary.slides[0].visits, 2);
  assert.equal(summary.slides[0].firstVisitSec, 0);
  assert.equal(summary.slides[0].status, 'on-target');

  assert.equal(summary.slides[1].status, 'over');
  assert.equal(summary.slides[1].deltaSec, 6);
  assert.equal(summary.slides[1].deltaPct, 60);

  assert.equal(summary.slides[2].status, 'unvisited');
  assert.equal(summary.slides[3].status, 'unpaced');
});

test('formatters and coaching insight text handle edge cases cleanly', () => {
  assert.equal(formatSignedDeltaSec(4.25), '+4.3s');
  assert.equal(formatSignedDeltaSec(-3.1), '−3.1s');
  assert.equal(formatSignedDeltaSec(0.01), '0.0s');
  assert.equal(formatMetricSeconds(14.4), '14.4s');
  assert.equal(formatMetricSeconds(75), '1m 15s');

  const emptySummary = buildPerformanceSummary(MOCK_SLIDES, [], 5);
  assert.match(buildPacingInsightText(emptySummary), /No slides were presented/i);
});
