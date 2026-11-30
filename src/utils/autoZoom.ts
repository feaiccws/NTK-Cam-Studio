import type { AutoZoomConfig, AutoZoomMode, Rect, ZoomKeyframe } from '../types/studio';

export const DEFAULT_AUTO_ZOOM_CONFIG: AutoZoomConfig = {
  mode: 'off',
  easingMs: 520,
  holdSec: 4.5,
};

export interface ZoomTransform {
  scale: number;
  focusX: number;
  focusY: number;
}

export function getModeTargetScale(mode: AutoZoomMode): number {
  if (mode === 'subtle') return 1.35;
  if (mode === 'dynamic') return 1.72;
  return 1.0;
}

export function clampZoomScale(scale: number): number {
  if (!Number.isFinite(scale)) return 1;
  return Number(Math.max(1, Math.min(2.4, scale)).toFixed(2));
}

/**
 * Clamps normalized focus coordinates so zoomed viewports never reveal out-of-bounds edges.
 */
export function clampZoomFocus(
  x: number,
  y: number,
  scale: number
): { focusX: number; focusY: number } {
  const safeScale = clampZoomScale(scale);
  if (safeScale <= 1.001) {
    return { focusX: 0.5, focusY: 0.5 };
  }
  const halfSpan = 0.5 / safeScale;
  const min = halfSpan;
  const max = 1 - halfSpan;
  const safeX = Number.isFinite(x) ? Math.max(min, Math.min(max, x)) : 0.5;
  const safeY = Number.isFinite(y) ? Math.max(min, Math.min(max, y)) : 0.5;
  return { focusX: safeX, focusY: safeY };
}

/**
 * Smooth cubic ease-in-out curve for camera zoom and pan transitions.
 */
export function easeInOutCubic(t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  return clamped < 0.5
    ? 4 * clamped * clamped * clamped
    : 1 - Math.pow(-2 * clamped + 2, 3) / 2;
}

/**
 * Computes the cropped source rectangle on a canvas/video of size (width, height)
 * corresponding to a smooth zoom transform.
 */
export function computeZoomSourceRect(
  width: number,
  height: number,
  scale: number,
  focusX: number,
  focusY: number
): Rect {
  const safeW = Math.max(1, width);
  const safeH = Math.max(1, height);
  const safeScale = clampZoomScale(scale);
  if (safeScale <= 1.001) {
    return { x: 0, y: 0, width: safeW, height: safeH };
  }
  const { focusX: cx, focusY: cy } = clampZoomFocus(focusX, focusY, safeScale);
  const cropW = safeW / safeScale;
  const cropH = safeH / safeScale;
  const x = Math.max(0, Math.min(safeW - cropW, cx * safeW - cropW / 2));
  const y = Math.max(0, Math.min(safeH - cropH, cy * safeH - cropH / 2));
  return { x, y, width: cropW, height: cropH };
}

/**
 * Evaluates the eased zoom transform at `timeSec` against a sorted list of ZoomKeyframes.
 */
export function evaluateZoomTransform(
  timeSec: number,
  keyframes: ReadonlyArray<ZoomKeyframe>,
  rampSec = 0.45
): ZoomTransform {
  if (!Number.isFinite(timeSec) || keyframes.length === 0) {
    return { scale: 1, focusX: 0.5, focusY: 0.5 };
  }

  const safeRamp = Math.max(0.08, Math.min(1.5, rampSec));
  const sorted = [...keyframes]
    .filter((k) => Number.isFinite(k.startSec) && Number.isFinite(k.endSec) && k.endSec > k.startSec)
    .sort((a, b) => a.startSec - b.startSec);

  for (const kf of sorted) {
    if (timeSec < kf.startSec || timeSec > kf.endSec) continue;
    const targetScale = clampZoomScale(kf.scale);
    const { focusX: tx, focusY: ty } = clampZoomFocus(kf.x, kf.y, targetScale);
    const duration = kf.endSec - kf.startSec;
    const effectiveRamp = Math.min(safeRamp, duration / 2);

    let weight = 1;
    if (timeSec - kf.startSec < effectiveRamp) {
      weight = easeInOutCubic((timeSec - kf.startSec) / effectiveRamp);
    } else if (kf.endSec - timeSec < effectiveRamp) {
      weight = easeInOutCubic((kf.endSec - timeSec) / effectiveRamp);
    }

    const scale = 1 + (targetScale - 1) * weight;
    const focusX = 0.5 + (tx - 0.5) * weight;
    const focusY = 0.5 + (ty - 0.5) * weight;
    return {
      scale: Number(scale.toFixed(4)),
      focusX: Number(focusX.toFixed(4)),
      focusY: Number(focusY.toFixed(4)),
    };
  }

  return { scale: 1, focusX: 0.5, focusY: 0.5 };
}

export function createZoomKeyframe(params: {
  id?: string;
  startSec: number;
  endSec?: number;
  durationSec?: number;
  maxDurationSec?: number;
  x: number;
  y: number;
  scale: number;
  label?: string;
}): ZoomKeyframe {
  const safeScale = clampZoomScale(params.scale);
  const { focusX, focusY } = clampZoomFocus(params.x, params.y, safeScale);
  const start = Math.max(0, Number(params.startSec.toFixed(2)));
  const rawEnd =
    typeof params.endSec === 'number'
      ? params.endSec
      : start + Math.max(0.6, params.durationSec ?? 3.5);
  const maxEnd =
    typeof params.maxDurationSec === 'number' && params.maxDurationSec > 0
      ? params.maxDurationSec
      : Math.max(rawEnd, start + 0.6);
  const end = Number(Math.min(maxEnd, Math.max(start + 0.4, rawEnd)).toFixed(2));

  return {
    id: params.id ?? `zkf-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    startSec: Math.min(start, Math.max(0, end - 0.4)),
    endSec: end,
    x: Number(focusX.toFixed(3)),
    y: Number(focusY.toFixed(3)),
    scale: safeScale,
    label: params.label?.trim() || `Focus ${safeScale.toFixed(1)}×`,
  };
}

export function upsertZoomKeyframe(
  list: ReadonlyArray<ZoomKeyframe>,
  next: ZoomKeyframe
): ZoomKeyframe[] {
  const idx = list.findIndex((k) => k.id === next.id);
  const merged = idx >= 0 ? list.map((k, i) => (i === idx ? next : k)) : [...list, next];
  return merged.sort((a, b) => a.startSec - b.startSec);
}

export function deleteZoomKeyframe(
  list: ReadonlyArray<ZoomKeyframe>,
  id: string
): ZoomKeyframe[] {
  return list.filter((k) => k.id !== id);
}

/**
 * Converts a ZoomTransform into CSS transform + transformOrigin for post-recording preview playback.
 */
export function zoomTransformToCss(transform: ZoomTransform): {
  transform: string;
  transformOrigin: string;
} {
  if (transform.scale <= 1.001) {
    return { transform: 'scale(1)', transformOrigin: '50% 50%' };
  }
  const ox = (transform.focusX * 100).toFixed(2);
  const oy = (transform.focusY * 100).toFixed(2);
  return {
    transform: `scale(${transform.scale.toFixed(4)})`,
    transformOrigin: `${ox}% ${oy}%`,
  };
}
