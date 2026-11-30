import assert from 'node:assert/strict';
import test from 'node:test';
import type { SlideItem } from '../types/studio';
import {
  buildSlideNotesFilename,
  formatDeckNotesText,
  formatSlideNotesText,
} from './slideNotesExport';

const SAMPLE_SLIDE: SlideItem = {
  id: 'starter-1',
  title: '01. Q4 Product Launch!',
  dataUrl: 'data:image/png;base64,AAAA',
  width: 1600,
  height: 900,
  sourceType: 'starter',
  notes: 'Welcome everyone.\r\nToday we review Q4 milestones.',
  autoAdvanceSec: 15,
  transition: 'push',
};

test('buildSlideNotesFilename produces clean slugged .txt filenames', () => {
  assert.equal(
    buildSlideNotesFilename(SAMPLE_SLIDE, 0),
    'slide-01-q4-product-launch-notes.txt'
  );
  assert.equal(
    buildSlideNotesFilename({ ...SAMPLE_SLIDE, title: '   ' }, 2),
    'slide-03-notes.txt'
  );
  assert.equal(
    buildSlideNotesFilename({ ...SAMPLE_SLIDE, title: 'Architecture / Overview (2026)' }, 9),
    'slide-10-architecture-overview-2026-notes.txt'
  );
});

test('formatSlideNotesText includes slide number, title, pacing metadata, and normalized notes', () => {
  const txt = formatSlideNotesText(SAMPLE_SLIDE, 0, 4);
  assert.match(txt, /^Slide 1 of 4: 01\. Q4 Product Launch!/);
  assert.match(txt, /Duration: 15s \| Transition: Push/);
  assert.match(txt, /Welcome everyone\.\nToday we review Q4 milestones\./);
  assert.equal(txt.includes('\r'), false);
});

test('formatSlideNotesText handles slides without notes and manual hold cleanly', () => {
  const txt = formatSlideNotesText(
    { ...SAMPLE_SLIDE, notes: '   ', autoAdvanceSec: 0, transition: 'none' },
    1,
    3
  );
  assert.match(txt, /Slide 2 of 3:/);
  assert.match(txt, /Duration: Manual hold \| Transition: Cut/);
  assert.match(txt, /\(No speaker notes written for this slide yet\.\)/);
});

test('formatDeckNotesText combines multiple slides cleanly', () => {
  const deckTxt = formatDeckNotesText([
    SAMPLE_SLIDE,
    { ...SAMPLE_SLIDE, id: 's2', title: '02. Summary', notes: 'Closing remarks.' },
  ]);
  assert.match(deckTxt, /Slide 1 of 2/);
  assert.match(deckTxt, /Slide 2 of 2: 02\. Summary/);
  assert.match(deckTxt, /Closing remarks\./);
});
