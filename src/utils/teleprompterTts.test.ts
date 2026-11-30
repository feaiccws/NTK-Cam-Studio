import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampTtsRate,
  clampTtsVolume,
  estimateSpeechDurationSec,
  formatSpeechDuration,
  prepareSpeechChunks,
} from './teleprompterTts';

test('clampTtsRate and clampTtsVolume enforce safe rehearsal bounds', () => {
  assert.equal(clampTtsRate(0.2), 0.6);
  assert.equal(clampTtsRate(3.0), 1.8);
  assert.equal(clampTtsRate(1.25), 1.25);
  assert.equal(clampTtsRate(Number.NaN), 1.0);

  assert.equal(clampTtsVolume(0), 0.1);
  assert.equal(clampTtsVolume(1.5), 1.0);
  assert.equal(clampTtsVolume(0.65), 0.65);
});

test('prepareSpeechChunks splits paragraphs and sentences while stripping bracketed slide cues', () => {
  const script = `[Slide 1: Intro]
Welcome everyone to our demo. Today we cover three updates!

[Slide 2: Architecture]
First, latency dropped sharply. Next, exports run locally.`;

  const chunks = prepareSpeechChunks(script);
  assert.equal(chunks.length, 4);
  assert.equal(chunks[0].text, 'Welcome everyone to our demo.');
  assert.equal(chunks[1].text, 'Today we cover three updates!');
  assert.equal(chunks[2].text, 'First, latency dropped sharply.');
  assert.equal(chunks[3].text, 'Next, exports run locally.');
  assert.equal(prepareSpeechChunks('   \n  ').length, 0);
});

test('estimateSpeechDurationSec scales inversely with speaking rate and formats cleanly', () => {
  const text = Array(145).fill('word').join(' '); // 145 words = ~60s at 1.0x
  const normal = estimateSpeechDurationSec(text, 1.0);
  const fast = estimateSpeechDurationSec(text, 1.5);
  const slow = estimateSpeechDurationSec(text, 0.8);

  assert.equal(normal, 60);
  assert.ok(fast < normal);
  assert.ok(slow > normal);

  assert.equal(formatSpeechDuration(0), '0s');
  assert.equal(formatSpeechDuration(42), '~42s');
  assert.equal(formatSpeechDuration(60), '~1m');
  assert.equal(formatSpeechDuration(78), '~1m 18s');
});
