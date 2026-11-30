import assert from 'node:assert/strict';
import test from 'node:test';
import { buildProjectShareUrl, parseSharedProjectFromUrl } from './quickShare';

test('buildProjectShareUrl and parseSharedProjectFromUrl round-trip compact project metadata safely', () => {
  const url = buildProjectShareUrl('https://studio.example.com/app', {
    title: 'Q4 Roadmap Presentation',
    deckId: 'deck-q4',
    layout: 'side-by-side',
    aspectRatio: '16:9',
    resolution: '1080p',
    backdropId: 'obsidian-studio',
    theme: 'dark',
    slideCount: 4,
    slideTitles: ['Cover', 'Metrics', 'Launch Plan', 'Q&A'],
    scriptPreview: 'Welcome everyone to our Q4 roadmap walkthrough.',
  });

  assert.ok(url.startsWith('https://studio.example.com/app?project='));
  const parsed = parseSharedProjectFromUrl(url);
  assert.ok(parsed);
  assert.equal(parsed.title, 'Q4 Roadmap Presentation');
  assert.equal(parsed.deckId, 'deck-q4');
  assert.equal(parsed.layout, 'side-by-side');
  assert.equal(parsed.theme, 'dark');
  assert.equal(parsed.slideCount, 4);
  assert.deepEqual(parsed.slideTitles, ['Cover', 'Metrics', 'Launch Plan', 'Q&A']);
});

test('parseSharedProjectFromUrl safely rejects malformed or missing tokens', () => {
  assert.equal(parseSharedProjectFromUrl(''), null);
  assert.equal(parseSharedProjectFromUrl('?project=not-valid-base64!!!'), null);
});
