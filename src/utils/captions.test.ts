import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildSidecarSrtFilename,
  findActiveCaptionState,
  findActiveCaptionText,
  formatSrt,
  formatSrtTimestamp,
  formatVtt,
  formatVttTimestamp,
  generateCaptionsFromScript,
  remapCaptionsForKeptSegments,
} from './captions';

test('formatSrtTimestamp and formatVttTimestamp format exact millisecond codes', () => {
  assert.equal(formatSrtTimestamp(0), '00:00:00,000');
  assert.equal(formatSrtTimestamp(65.432), '00:01:05,432');
  assert.equal(formatVttTimestamp(3661.05), '01:01:01.050');
  assert.equal(
    buildSidecarSrtFilename('ntk-cam-studio-1080p-2026-11-29.mp4'),
    'ntk-cam-studio-1080p-2026-11-29.srt'
  );
  assert.equal(buildSidecarSrtFilename('my-clip'), 'my-clip.srt');
});

test('formatSrt and formatVtt produce valid subtitle tracks', () => {
  const cues = [
    { id: 'c2', startSec: 3.5, endSec: 6.0, text: 'Second line' },
    { id: 'c1', startSec: 0.2, endSec: 3.1, text: 'First line' },
  ];

  const srt = formatSrt(cues);
  assert.match(srt, /^1\n00:00:00,200 --> 00:00:03,100\nFirst line/);
  assert.match(srt, /\n\n2\n00:00:03,500 --> 00:00:06,000\nSecond line\n$/);

  const vtt = formatVtt(cues);
  assert.match(vtt, /^WEBVTT\n\n00:00:00\.200 --> 00:00:03\.100\nFirst line/);
});

test('findActiveCaptionState computes word-level karaoke index cleanly', () => {
  const cues = [{ id: 'c1', startSec: 1.0, endSec: 5.0, text: 'One two three four' }];
  const startState = findActiveCaptionState(cues, 1.1);
  assert.ok(startState);
  assert.equal(startState.activeWordIndex, 0);
  assert.equal(startState.words[0], 'One');

  const midState = findActiveCaptionState(cues, 3.5);
  assert.ok(midState);
  assert.equal(midState.activeWordIndex, 2);
  assert.equal(midState.words[2], 'three');

  assert.equal(findActiveCaptionState(cues, 0.2), null);
});

test('remapCaptionsForKeptSegments shifts cue timing after silence cuts', () => {
  const cues = [
    { id: 'c1', startSec: 0.5, endSec: 2.0, text: 'Hello everyone' },
    { id: 'c2', startSec: 5.0, endSec: 7.0, text: 'Next point' },
  ];
  const kept = [
    { start: 0, end: 2.5 },
    { start: 4.5, end: 8.0 },
  ];
  const remapped = remapCaptionsForKeptSegments(cues, kept);
  assert.equal(remapped.length, 2);
  assert.equal(remapped[0].startSec, 0.5);
  assert.equal(remapped[1].startSec, 3.0);
  assert.equal(remapped[1].endSec, 5.0);
  assert.equal(findActiveCaptionText(remapped, 3.5), 'Next point');
  assert.equal(findActiveCaptionText(remapped, 2.6), null);
});

test('generateCaptionsFromScript creates timed cues from teleprompter script', () => {
  const generated = generateCaptionsFromScript({
    script: '[Slide 1: Intro]\nWelcome to NTK Cam Studio. Today we ship real-time captions.',
    slides: [],
    totalDurationSec: 10,
  });
  assert.ok(generated.length >= 2);
  assert.equal(generated[0].startSec, 0);
  assert.equal(generated[generated.length - 1].endSec, 10);
});
