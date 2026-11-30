import type {
  RecordingPerformanceSummary,
  SlideItem,
  SlidePacingStatus,
  SlidePerformanceMetric,
  SlideVisitSegment,
} from '../types/studio';
import { clampSlideDurationSec } from './smartAutoAdvance';

/** Minimum absolute tolerance (seconds) before flagging a slide as significantly over or under target */
export const PACING_MIN_TOLERANCE_SEC = 2;
/** Relative tolerance percentage (0.25 = ±25%) around configured duration */
export const PACING_TOLERANCE_RATIO = 0.25;

/**
 * Computes the allowed +/- grace window in seconds for a configured target duration.
 */
export function computePacingToleranceSec(configuredSec: number): number {
  if (!Number.isFinite(configuredSec) || configuredSec <= 0) return 0;
  return Math.max(PACING_MIN_TOLERANCE_SEC, configuredSec * PACING_TOLERANCE_RATIO);
}

/**
 * Classifies how actual time spent on a slide compares to its configured target duration.
 */
export function classifySlidePacing(
  actualSec: number,
  configuredSec: number,
  visits: number
): SlidePacingStatus {
  const safeActual = Math.max(0, Number.isFinite(actualSec) ? actualSec : 0);
  const safeConfigured = clampSlideDurationSec(configuredSec);

  if (visits <= 0 || safeActual < 0.05) {
    return 'unvisited';
  }
  if (safeConfigured <= 0) {
    return 'unpaced';
  }

  const tolerance = computePacingToleranceSec(safeConfigured);
  const delta = safeActual - safeConfigured;
  if (delta > tolerance) {
    return 'over';
  }
  if (delta < -tolerance) {
    return 'under';
  }
  return 'on-target';
}

/**
 * Formats a signed delta duration (e.g., "+4.5s", "-3.2s", "0.0s").
 */
export function formatSignedDeltaSec(deltaSec: number): string {
  const rounded = Number(deltaSec.toFixed(1));
  if (Math.abs(rounded) < 0.05) return '0.0s';
  const sign = rounded > 0 ? '+' : '−';
  return `${sign}${Math.abs(rounded).toFixed(1)}s`;
}

/**
 * Formats seconds compactly for performance rows (e.g. "4.2s" or "1m 12s").
 */
export function formatMetricSeconds(seconds: number): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  if (safe < 60) {
    return `${safe.toFixed(1)}s`;
  }
  const mins = Math.floor(safe / 60);
  const rem = Math.round(safe % 60);
  return rem === 0 ? `${mins}m` : `${mins}m ${rem}s`;
}

/**
 * Aggregates chronological slide visit segments against the deck's configured per-slide durations
 * to produce a complete post-recording Performance Summary.
 */
export function buildPerformanceSummary(
  slides: SlideItem[],
  segments: SlideVisitSegment[],
  totalRecordedSec: number
): RecordingPerformanceSummary {
  const safeTotalRecorded = Math.max(0, Number.isFinite(totalRecordedSec) ? totalRecordedSec : 0);

  // Clean valid positive segments
  const cleanSegments: SlideVisitSegment[] = segments
    .filter((seg) => Number.isFinite(seg.durationSec) && seg.durationSec >= 0.05)
    .map((seg) => ({
      ...seg,
      startElapsedSec: Number(Math.max(0, seg.startElapsedSec).toFixed(2)),
      endElapsedSec: Number(Math.max(seg.startElapsedSec, seg.endElapsedSec).toFixed(2)),
      durationSec: Number(seg.durationSec.toFixed(2)),
    }));

  // Group segments by slideId (falling back to slideIndex if IDs differ)
  const bySlideId = new Map<
    string,
    { totalSec: number; visits: number; firstVisitSec: number | null }
  >();

  for (const seg of cleanSegments) {
    const existing = bySlideId.get(seg.slideId) ?? {
      totalSec: 0,
      visits: 0,
      firstVisitSec: null,
    };
    existing.totalSec += seg.durationSec;
    existing.visits += 1;
    if (existing.firstVisitSec === null || seg.startElapsedSec < existing.firstVisitSec) {
      existing.firstVisitSec = seg.startElapsedSec;
    }
    bySlideId.set(seg.slideId, existing);
  }

  let totalConfiguredSec = 0;
  let slidesVisitedCount = 0;
  let onTargetCount = 0;
  let overTimeCount = 0;
  let underTimeCount = 0;
  let unvisitedCount = 0;
  let unpacedCount = 0;

  const metrics: SlidePerformanceMetric[] = slides.map((slide, idx) => {
    const configuredSec = clampSlideDurationSec(slide.autoAdvanceSec ?? 0);
    totalConfiguredSec += configuredSec;

    const stats = bySlideId.get(slide.id);
    const actualSec = Number((stats?.totalSec ?? 0).toFixed(2));
    const visits = stats?.visits ?? 0;
    const firstVisitSec = stats?.firstVisitSec ?? null;

    if (visits > 0 && actualSec >= 0.05) {
      slidesVisitedCount += 1;
    }

    const status = classifySlidePacing(actualSec, configuredSec, visits);
    if (status === 'on-target') onTargetCount += 1;
    else if (status === 'over') overTimeCount += 1;
    else if (status === 'under') underTimeCount += 1;
    else if (status === 'unvisited') unvisitedCount += 1;
    else if (status === 'unpaced') unpacedCount += 1;

    const deltaSec =
      configuredSec > 0 && status !== 'unvisited'
        ? Number((actualSec - configuredSec).toFixed(2))
        : null;
    const deltaPct =
      configuredSec > 0 && deltaSec !== null
        ? Math.round((deltaSec / configuredSec) * 100)
        : null;

    return {
      slideId: slide.id,
      slideIndex: idx,
      title: slide.title,
      thumbnailUrl: slide.dataUrl,
      configuredSec,
      actualSec,
      visits,
      firstVisitSec,
      deltaSec,
      deltaPct,
      status,
    };
  });

  const evaluatedPacedSlides = onTargetCount + overTimeCount + underTimeCount;
  const pacingScorePct =
    evaluatedPacedSlides > 0 ? Math.round((onTargetCount / evaluatedPacedSlides) * 100) : null;

  return {
    totalRecordedSec: Number(safeTotalRecorded.toFixed(2)),
    totalConfiguredSec,
    slidesVisitedCount,
    totalSlidesCount: slides.length,
    onTargetCount,
    overTimeCount,
    underTimeCount,
    unvisitedCount,
    unpacedCount,
    pacingScorePct,
    slides: metrics,
    segments: cleanSegments,
  };
}

/**
 * Generates a concise rule-based pacing coaching note for the Performance Summary footer.
 */
export function buildPacingInsightText(summary: RecordingPerformanceSummary): string {
  if (summary.totalSlidesCount === 0 || summary.slidesVisitedCount === 0) {
    return 'No slides were presented during this recording. Switch to Slide Deck mode to track per-slide pacing.';
  }

  const parts: string[] = [];
  if (summary.overTimeCount > 0) {
    parts.push(
      `${summary.overTimeCount} slide${summary.overTimeCount === 1 ? '' : 's'} ran over target`
    );
  }
  if (summary.underTimeCount > 0) {
    parts.push(
      `${summary.underTimeCount} slide${summary.underTimeCount === 1 ? '' : 's'} ran faster than planned`
    );
  }
  if (summary.unvisitedCount > 0) {
    parts.push(
      `${summary.unvisitedCount} slide${summary.unvisitedCount === 1 ? '' : 's'} skipped`
    );
  }

  if (parts.length === 0) {
    if (summary.onTargetCount > 0) {
      return 'Strong pacing — every presented slide stayed comfortably within its configured target duration.';
    }
    return 'All slides were presented without configured target timers. Set per-slide durations in Slides to track pacing targets.';
  }

  return `${parts.join(', ')}. Review highlighted slides below or fine-tune their target durations before your next take.`;
}
