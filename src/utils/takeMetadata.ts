import type {
  CaptionCue,
  RecordedClip,
  RecordingPerformanceSummary,
  TakeBubbleReframe,
  TakeChapter,
  TakeMetadata,
  TimelineCut,
  WebcamConfig,
  ZoomKeyframe,
} from '../types/studio';

const FILLER_PHRASES = [
  'you know',
  'i mean',
  'sort of',
  'kind of',
  'so yeah',
  'um',
  'uh',
  'er',
  'ah',
  'hmm',
  'basically',
  'actually',
  'literally',
] as const;

const FILLER_REGEX = new RegExp(
  `\\b(?:${FILLER_PHRASES.map((p) => p.replace(/\s+/g, '\\s+')).join('|')})\\b`,
  'gi'
);

export interface FillerDetectionMatch {
  cueId: string;
  startSec: number;
  endSec: number;
  matches: string[];
  originalText: string;
  cleanedText: string;
  isMostlyFiller: boolean;
}

export function buildChaptersFromPerformance(
  summary?: RecordingPerformanceSummary
): TakeChapter[] {
  if (!summary || !Array.isArray(summary.segments) || summary.segments.length === 0) {
    return [];
  }
  const seenSlides = new Set<string>();
  const chapters: TakeChapter[] = [];
  for (const seg of summary.segments) {
    if (seenSlides.has(seg.slideId)) continue;
    seenSlides.add(seg.slideId);
    chapters.push({
      id: `chap-${seg.slideIndex + 1}-${Math.round(seg.startElapsedSec * 10)}`,
      timeSec: Number(Math.max(0, seg.startElapsedSec).toFixed(2)),
      title: seg.slideTitle.trim() || `Slide ${seg.slideIndex + 1}`,
      slideIndex: seg.slideIndex,
    });
  }
  return chapters.sort((a, b) => a.timeSec - b.timeSec);
}

export function buildInitialTakeMetadata(params: {
  performanceSummary?: RecordingPerformanceSummary;
  webcamConfig: Pick<WebcamConfig, 'enabled' | 'shape' | 'scale' | 'x' | 'y'>;
  zoomKeyframes?: ZoomKeyframe[];
  transcriptNotes?: string;
}): TakeMetadata {
  const reframeBubble: TakeBubbleReframe = {
    enabled: params.webcamConfig.enabled,
    shape: params.webcamConfig.shape,
    scale: params.webcamConfig.scale,
    x: params.webcamConfig.x,
    y: params.webcamConfig.y,
  };
  return {
    version: 1,
    chapters: buildChaptersFromPerformance(params.performanceSummary),
    zoomKeyframes: [...(params.zoomKeyframes ?? [])].sort((a, b) => a.startSec - b.startSec),
    reframeBubble,
    savedCuts: [],
    transcriptNotes: (params.transcriptNotes ?? '').slice(0, 8000),
  };
}

export function ensureTakeMetadata(
  clip: Pick<RecordedClip, 'performanceSummary' | 'metadata'>,
  fallbackNotes = ''
): TakeMetadata {
  if (clip.metadata && clip.metadata.version === 1) {
    return {
      version: 1,
      chapters: Array.isArray(clip.metadata.chapters) ? clip.metadata.chapters : [],
      zoomKeyframes: Array.isArray(clip.metadata.zoomKeyframes) ? clip.metadata.zoomKeyframes : [],
      reframeBubble: clip.metadata.reframeBubble ?? {
        enabled: true,
        shape: 'circle',
        scale: 0.28,
        x: 0.86,
        y: 0.77,
      },
      savedCuts: Array.isArray(clip.metadata.savedCuts) ? clip.metadata.savedCuts : [],
      transcriptNotes: typeof clip.metadata.transcriptNotes === 'string'
        ? clip.metadata.transcriptNotes
        : fallbackNotes,
    };
  }
  return buildInitialTakeMetadata({
    performanceSummary: clip.performanceSummary,
    webcamConfig: {
      enabled: true,
      shape: 'circle',
      scale: 0.28,
      x: 0.86,
      y: 0.77,
    },
    transcriptNotes: fallbackNotes,
  });
}

export function upsertTakeChapter(
  chapters: ReadonlyArray<TakeChapter>,
  chapter: TakeChapter
): TakeChapter[] {
  const idx = chapters.findIndex((c) => c.id === chapter.id);
  const next = idx >= 0 ? chapters.map((c, i) => (i === idx ? chapter : c)) : [...chapters, chapter];
  return next.sort((a, b) => a.timeSec - b.timeSec);
}

export function deleteTakeChapter(
  chapters: ReadonlyArray<TakeChapter>,
  chapterId: string
): TakeChapter[] {
  return chapters.filter((c) => c.id !== chapterId);
}

export function findActiveChapter(
  chapters: ReadonlyArray<TakeChapter>,
  currentSec: number
): TakeChapter | null {
  if (chapters.length === 0) return null;
  const sorted = [...chapters].sort((a, b) => a.timeSec - b.timeSec);
  let active: TakeChapter | null = null;
  for (const ch of sorted) {
    if (ch.timeSec <= currentSec + 0.05) {
      active = ch;
    } else {
      break;
    }
  }
  return active;
}

/**
 * Strips spoken filler words cleanly while preserving punctuation and natural spacing.
 */
export function stripFillerWordsFromText(text: string): string {
  const cleaned = text
    .replace(FILLER_REGEX, ' ')
    .replace(/\s+,/g, ',')
    .replace(/,\s*,+/g, ',')
    .replace(/^\s*[,;:\-]+\s*/, '')
    .replace(/\s{2,}/g, ' ')
    .trim();

  if (!cleaned) return '';
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

/**
 * Scans caption cues for filler phrases/words and reports matches + cleaned suggestions.
 */
export function detectFillerSegments(
  captions: ReadonlyArray<CaptionCue>
): FillerDetectionMatch[] {
  const results: FillerDetectionMatch[] = [];
  for (const cue of captions) {
    const found = cue.text.match(FILLER_REGEX);
    if (!found || found.length === 0) continue;
    const cleanedText = stripFillerWordsFromText(cue.text);
    const originalWords = cue.text.trim().split(/\s+/).filter(Boolean).length;
    const cleanedWords = cleanedText.trim().split(/\s+/).filter(Boolean).length;
    const isMostlyFiller = cleanedWords === 0 || cleanedWords <= Math.floor(originalWords * 0.35);

    results.push({
      cueId: cue.id,
      startSec: cue.startSec,
      endSec: cue.endSec,
      matches: found.map((m) => m.toLowerCase()),
      originalText: cue.text,
      cleanedText,
      isMostlyFiller,
    });
  }
  return results;
}

/**
 * Non-destructively cleans filler words out of caption cues (removing cues that become empty).
 */
export function cleanFillersFromCaptions(captions: ReadonlyArray<CaptionCue>): CaptionCue[] {
  const cleaned: CaptionCue[] = [];
  for (const cue of captions) {
    const nextText = stripFillerWordsFromText(cue.text);
    if (!nextText) continue;
    cleaned.push({ ...cue, text: nextText });
  }
  return cleaned;
}

/**
 * Builds non-destructive timeline cuts for cues that contain filler hesitations.
 */
export function buildFillerCutRanges(captions: ReadonlyArray<CaptionCue>): TimelineCut[] {
  const matches = detectFillerSegments(captions);
  return matches
    .filter((m) => m.endSec - m.startSec >= 0.2)
    .map((m, idx) => ({
      id: `filler-${m.cueId}-${idx}`,
      start: Number(m.startSec.toFixed(2)),
      end: Number(m.endSec.toFixed(2)),
      reason: 'manual',
      enabled: true,
      label: `Filler (${m.matches[0]})`,
    }));
}
