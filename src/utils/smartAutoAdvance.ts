import type { VirtualBgMode } from '../types/studio';

export const DEFAULT_SLIDE_AUTO_ADVANCE_SEC = 10;
export const SLIDE_DURATION_PRESETS_SEC = [0, 5, 10, 15, 30, 60] as const;

export interface CountdownSnapshot {
  /** Total configured duration in ms (0 means manual hold / no auto-advance on this slide) */
  totalMs: number;
  /** Remaining time in ms */
  remainingMs: number;
  /** Whole seconds remaining (rounded up for human-friendly countdown display) */
  remainingSecCeil: number;
  /** Progress from 0 (just started) to 1 (finished) */
  progress: number;
  /** True when the slide timer has elapsed and should advance */
  isComplete: boolean;
  /** Human-readable countdown string (e.g. "0:08", "1:15", or "Hold") */
  formatted: string;
}

/**
 * Sanitizes and clamps a per-slide auto-advance duration in seconds.
 * 0 disables auto-advance (manual hold) for that slide; positive values clamp to [2, 600].
 */
export function clampSlideDurationSec(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  return Math.max(2, Math.min(600, Math.round(value)));
}

/**
 * Formats seconds into compact M:SS (e.g., 0:08, 1:30).
 */
export function formatCountdownClock(seconds: number): string {
  const safe = Math.max(0, Math.ceil(Number.isFinite(seconds) ? seconds : 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

/**
 * Computes deterministic countdown state for the visual slide overlay.
 */
export function computeCountdownSnapshot(
  durationSec: number | undefined,
  remainingMs: number
): CountdownSnapshot {
  const clampedSec = clampSlideDurationSec(durationSec ?? 0);
  if (clampedSec <= 0) {
    return {
      totalMs: 0,
      remainingMs: 0,
      remainingSecCeil: 0,
      progress: 0,
      isComplete: false,
      formatted: 'Hold',
    };
  }

  const totalMs = clampedSec * 1000;
  const clampedRemaining = Math.max(0, Math.min(totalMs, remainingMs));
  const progress = Math.max(0, Math.min(1, 1 - clampedRemaining / totalMs));
  const remainingSecCeil = Math.ceil(clampedRemaining / 1000);

  return {
    totalMs,
    remainingMs: clampedRemaining,
    remainingSecCeil,
    progress,
    isComplete: clampedRemaining <= 0,
    formatted: formatCountdownClock(remainingSecCeil),
  };
}

/**
 * Resolves the next slide index when Smart Auto-Advance completes a slide.
 * Returns null if the presentation has reached the final slide and looping is off.
 */
export function resolveNextSlideIndex(
  currentIndex: number,
  slideCount: number,
  loop: boolean
): number | null {
  if (slideCount <= 1) return null;
  if (currentIndex < slideCount - 1) {
    return currentIndex + 1;
  }
  return loop ? 0 : null;
}

/**
 * Computes total timed presentation duration across all slides (in seconds).
 */
export function computeTotalDeckDurationSec(
  slides: ReadonlyArray<{ autoAdvanceSec?: number }>
): number {
  return slides.reduce((sum, s) => sum + clampSlideDurationSec(s.autoAdvanceSec ?? 0), 0);
}

/**
 * Formats total duration nicely for the SlideManager summary (e.g. "40s", "2m 15s").
 */
export function formatDurationSummary(totalSec: number): string {
  const safe = Math.max(0, Math.round(totalSec));
  if (safe === 0) return 'Manual';
  if (safe < 60) return `${safe}s`;
  const mins = Math.floor(safe / 60);
  const rem = safe % 60;
  return rem === 0 ? `${mins}m` : `${mins}m ${rem}s`;
}

/**
 * Pure helpers for toggling webcam background removal between transparent cutout
 * and custom virtual backgrounds cleanly.
 */
export function isVirtualReplacementBg(mode: VirtualBgMode): boolean {
  return (
    mode === 'studio-dark' ||
    mode === 'modern-office' ||
    mode === 'bokeh' ||
    mode === 'color' ||
    mode === 'custom'
  );
}

export function isBackgroundRemovalEnabled(mode: VirtualBgMode): boolean {
  return mode === 'remove' || isVirtualReplacementBg(mode);
}

export function resolveVirtualBgToggle(
  currentMode: VirtualBgMode,
  target: 'transparent' | 'virtual',
  lastVirtualMode: VirtualBgMode,
  hasCustomPhoto: boolean
): VirtualBgMode {
  if (target === 'transparent') {
    return 'remove';
  }
  if (isVirtualReplacementBg(currentMode)) {
    return currentMode;
  }
  if (isVirtualReplacementBg(lastVirtualMode)) {
    if (lastVirtualMode === 'custom' && !hasCustomPhoto) {
      return 'studio-dark';
    }
    return lastVirtualMode;
  }
  return hasCustomPhoto ? 'custom' : 'studio-dark';
}
