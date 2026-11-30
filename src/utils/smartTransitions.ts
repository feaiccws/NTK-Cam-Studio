import type { SlideItem, SlideTransitionEffect } from '../types/studio';

export const DEFAULT_SLIDE_TRANSITION: SlideTransitionEffect = 'fade';

export interface SlideTransitionOption {
  id: SlideTransitionEffect;
  label: string;
  shortLabel: string;
  description: string;
}

export const SLIDE_TRANSITION_OPTIONS: SlideTransitionOption[] = [
  {
    id: 'fade',
    label: 'Fade',
    shortLabel: 'Fade',
    description: 'Smoothly crossfade into this slide',
  },
  {
    id: 'slide',
    label: 'Slide',
    shortLabel: 'Slide',
    description: 'Glide this slide smoothly over the previous one',
  },
  {
    id: 'push',
    label: 'Push',
    shortLabel: 'Push',
    description: 'Push the outgoing slide off stage as this one enters',
  },
  {
    id: 'none',
    label: 'None',
    shortLabel: 'Cut',
    description: 'Instant cut with no transition animation',
  },
];

export interface SlideTransitionFrame {
  active: boolean;
  effect: SlideTransitionEffect;
  /** Eased 0..1 animation progress */
  progress: number;
  /** Outgoing slide alpha (0..1) */
  prevAlpha: number;
  /** Incoming slide alpha (0..1) */
  nextAlpha: number;
  /** Outgoing slide horizontal shift in slide-width units (-1..1) */
  prevOffsetXNorm: number;
  /** Incoming slide horizontal shift in slide-width units (-1..1) */
  nextOffsetXNorm: number;
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

/**
 * Safely resolves a slide's configured transition effect, falling back to 'fade'.
 */
export function resolveSlideTransition(
  slide: Pick<SlideItem, 'transition'> | null | undefined
): SlideTransitionEffect {
  const value = slide?.transition;
  if (value === 'fade' || value === 'slide' || value === 'push' || value === 'none') {
    return value;
  }
  return DEFAULT_SLIDE_TRANSITION;
}

/**
 * Returns the short display label for a per-slide transition effect.
 */
export function getSlideTransitionShortLabel(effect: SlideTransitionEffect): string {
  const found = SLIDE_TRANSITION_OPTIONS.find((opt) => opt.id === effect);
  return found ? found.shortLabel : 'Fade';
}

/**
 * Returns the animation duration in milliseconds for each slide transition effect.
 */
export function getSlideTransitionDurationMs(effect: SlideTransitionEffect): number {
  switch (effect) {
    case 'none':
      return 0;
    case 'fade':
      return 340;
    case 'slide':
      return 380;
    case 'push':
      return 400;
  }
}

/**
 * Computes deterministic frame coordinates and opacities for per-slide Smart Transitions.
 * `direction = 1` when advancing forward (entering from right), `-1` when going backward.
 */
export function computeSlideTransitionFrame(
  elapsedMs: number,
  durationMs: number,
  effect: SlideTransitionEffect,
  direction: 1 | -1 = 1
): SlideTransitionFrame {
  if (effect === 'none' || durationMs <= 0 || elapsedMs >= durationMs) {
    return {
      active: false,
      effect,
      progress: 1,
      prevAlpha: 0,
      nextAlpha: 1,
      prevOffsetXNorm: 0,
      nextOffsetXNorm: 0,
    };
  }

  const raw = Math.max(0, Math.min(1, elapsedMs / durationMs));

  if (effect === 'fade') {
    const eased = easeInOutCubic(raw);
    return {
      active: true,
      effect,
      progress: Number(eased.toFixed(4)),
      prevAlpha: 1,
      nextAlpha: Number(eased.toFixed(4)),
      prevOffsetXNorm: 0,
      nextOffsetXNorm: 0,
    };
  }

  if (effect === 'slide') {
    const eased = easeOutCubic(raw);
    const nextShift = direction * (1 - eased);
    return {
      active: true,
      effect,
      progress: Number(eased.toFixed(4)),
      prevAlpha: Number((1 - 0.18 * eased).toFixed(4)),
      nextAlpha: 1,
      prevOffsetXNorm: 0,
      nextOffsetXNorm: Number(nextShift.toFixed(4)),
    };
  }

  // 'push': incoming slide pushes outgoing slide completely across the frame
  const eased = easeInOutCubic(raw);
  const prevShift = -direction * eased;
  const nextShift = direction * (1 - eased);
  return {
    active: true,
    effect,
    progress: Number(eased.toFixed(4)),
    prevAlpha: 1,
    nextAlpha: 1,
    prevOffsetXNorm: Number(prevShift.toFixed(4)),
    nextOffsetXNorm: Number(nextShift.toFixed(4)),
  };
}
