import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildChaptersFromPerformance,
  buildFillerCutRanges,
  buildInitialTakeMetadata,
  cleanFillersFromCaptions,
  deleteTakeChapter,
  detectFillerSegments,
  findActiveChapter,
  stripFillerWordsFromText,
  upsertTakeChapter,
} from './takeMetadata';
import type { CaptionCue, RecordingPerformanceSummary } from '../types/studio';

const sampleSummary: RecordingPerformanceSummary = {
  totalRecordedSec: 30,
  totalConfiguredSec: 30,
  slidesVisitedCount: 2,
  totalSlidesCount: 2,
  onTargetCount: 2,
  overTimeCount: 0,
  underTimeCount: 0,
  unvisitedCount: 0,
  unpacedCount: 0,
  pacingScorePct: 100,
  slides: [],
  segments: [
    {
      slideId: 's1',
      slideIndex: 0,
      slideTitle: 'Welcome',
      startElapsedSec: 0,
      endElapsedSec: 12,
      durationSec: 12,
    },
    {
      slideId: 's2',
      slideIndex: 1,
      slideTitle: 'Architecture',
      startElapsedSec: 12,
      endElapsedSec: 25,
      durationSec: 13,
    },
    {
      slideId: 's1',
      slideIndex: 0,
      slideTitle: 'Welcome',
      startElapsedSec: 25,
      endElapsedSec: 30,
      durationSec: 5,
    },
  ],
};

test('buildChaptersFromPerformance deduplicates slide revisits and sorts chronologically', () => {
  const chapters = buildChaptersFromPerformance(sampleSummary);
  assert.equal(chapters.length, 2);
  assert.equal(chapters[0].title, 'Welcome');
  assert.equal(chapters[0].timeSec, 0);
  assert.equal(chapters[1].title, 'Architecture');
  assert.equal(chapters[1].timeSec, 12);
});

test('upsertTakeChapter, deleteTakeChapter, and findActiveChapter work cleanly', () => {
  const initial = buildInitialTakeMetadata({
    performanceSummary: sampleSummary,
    webcamConfig: { enabled: true, shape: 'circle', scale: 0.28, x: 0.86, y: 0.77 },
    transcriptNotes: 'Intro notes',
  });
  const added = upsertTakeChapter(initial.chapters, {
    id: 'c-mid',
    timeSec: 6.5,
    title: 'Key Demo',
  });
  assert.deepEqual(
    added.map((c) => c.title),
    ['Welcome', 'Key Demo', 'Architecture']
  );
  assert.equal(findActiveChapter(added, 7.2)?.title, 'Key Demo');
  assert.equal(findActiveChapter(added, 15)?.title, 'Architecture');

  const removed = deleteTakeChapter(added, 'c-mid');
  assert.equal(removed.length, 2);
});

test('filler detection, text cleaning, and filler timeline cut generation work accurately', () => {
  assert.equal(
    stripFillerWordsFromText('Um, so yeah, basically we launch today'),
    'We launch today'
  );
  assert.equal(stripFillerWordsFromText('uh hmm'), '');

  const cues: CaptionCue[] = [
    { id: 'c1', startSec: 0.5, endSec: 2.5, text: 'Um, welcome to the studio.' },
    { id: 'c2', startSec: 3.0, endSec: 5.0, text: 'Here is our clean roadmap.' },
    { id: 'c3', startSec: 5.2, endSec: 6.0, text: 'Uh, you know' },
  ];

  const matches = detectFillerSegments(cues);
  assert.equal(matches.length, 2);
  assert.equal(matches[0].cueId, 'c1');
  assert.equal(matches[1].isMostlyFiller, true);

  const cleaned = cleanFillersFromCaptions(cues);
  assert.equal(cleaned.length, 2);
  assert.equal(cleaned[0].text, 'Welcome to the studio.');
  assert.equal(cleaned[1].text, 'Here is our clean roadmap.');

  const cuts = buildFillerCutRanges(cues);
  assert.equal(cuts.length, 2);
  assert.equal(cuts[0].start, 0.5);
  assert.equal(cuts[0].end, 2.5);
});
