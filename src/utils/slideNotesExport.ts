import type { SlideItem } from '../types/studio';
import { clampSlideDurationSec } from './smartAutoAdvance';
import { getSlideTransitionShortLabel, resolveSlideTransition } from './smartTransitions';

/**
 * Generates a clean, filesystem-safe .txt filename for a single slide's speaker notes.
 */
export function buildSlideNotesFilename(slide: SlideItem, slideIndex: number): string {
  const num = String(Math.max(1, slideIndex + 1)).padStart(2, '0');
  const slug = (slide.title || `slide-${num}`)
    .toLowerCase()
    .replace(/^\d+[\s._-]+/, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);

  return `slide-${num}${slug ? `-${slug}` : ''}-notes.txt`;
}

/**
 * Formats the current slide's metadata and speaker notes into a clean plain-text export.
 */
export function formatSlideNotesText(
  slide: SlideItem,
  slideIndex: number,
  totalSlides: number
): string {
  const safeTotal = Math.max(1, totalSlides);
  const safeNumber = Math.min(safeTotal, Math.max(1, slideIndex + 1));
  const title = slide.title.trim() || `Slide ${safeNumber}`;
  const durationSec = clampSlideDurationSec(slide.autoAdvanceSec ?? 0);
  const durationLabel = durationSec > 0 ? `${durationSec}s` : 'Manual hold';
  const transitionLabel = getSlideTransitionShortLabel(resolveSlideTransition(slide));
  const cleanedNotes = (slide.notes ?? '').replace(/\r\n/g, '\n').trim();

  const header = `Slide ${safeNumber} of ${safeTotal}: ${title}`;
  const divider = '='.repeat(Math.min(72, Math.max(24, header.length)));

  return [
    header,
    divider,
    `Duration: ${durationLabel} | Transition: ${transitionLabel}`,
    '',
    cleanedNotes || '(No speaker notes written for this slide yet.)',
    '',
  ].join('\n');
}

/**
 * Formats all slide notes in a presentation deck into a single plain-text file.
 */
export function formatDeckNotesText(slides: SlideItem[]): string {
  if (slides.length === 0) {
    return 'NTK Cam Studio — Slide Notes\n\n(No slides in deck.)\n';
  }
  return slides
    .map((slide, idx) => formatSlideNotesText(slide, idx, slides.length).trimEnd())
    .join('\n\n\n')
    .concat('\n');
}
