import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_SLIDE_EDITOR_DRAFT,
  deriveSlideTitleFromDraft,
  normalizeSlideEditorDraft,
} from './slideBuilder';

describe('slideBuilder', () => {
  it('normalizes partial or invalid drafts safely', () => {
    const normalized = normalizeSlideEditorDraft({
      layout: 'metric-spotlight',
      theme: 'light',
      heading: '  Q4 Growth Highlights  ',
      accentColor: 'not-a-hex',
      bullets: ['  First point ', '', 'Second point'],
    });

    assert.equal(normalized.layout, 'metric-spotlight');
    assert.equal(normalized.theme, 'light');
    assert.equal(normalized.heading, 'Q4 Growth Highlights');
    assert.equal(normalized.accentColor, DEFAULT_SLIDE_EDITOR_DRAFT.accentColor);
    assert.deepEqual(normalized.bullets, ['First point', 'Second point']);
  });

  it('derives concise slide titles from long headings', () => {
    const shortTitle = deriveSlideTitleFromDraft({
      ...DEFAULT_SLIDE_EDITOR_DRAFT,
      heading: 'Product Roadmap',
    });
    assert.equal(shortTitle, 'Product Roadmap');

    const longTitle = deriveSlideTitleFromDraft({
      ...DEFAULT_SLIDE_EDITOR_DRAFT,
      heading: 'A very long presentation heading that exceeds forty eight characters cleanly',
    });
    assert.ok(longTitle.length <= 49);
    assert.ok(longTitle.endsWith('…'));
  });
});
