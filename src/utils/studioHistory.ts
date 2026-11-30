import type { AnnotationStroke, StageConfig, StageDesignConfig } from '../types/studio';
import type { SlideDeckState } from './slideDeck';

export interface StudioSnapshot {
  deck: SlideDeckState;
  stageConfig: StageConfig;
  stageDesign: StageDesignConfig;
  annotations: AnnotationStroke[];
}

export interface StudioHistoryState {
  past: StudioSnapshot[];
  present: StudioSnapshot;
  future: StudioSnapshot[];
  maxEntries: number;
}

export const DEFAULT_MAX_HISTORY = 40;

export function cloneStudioSnapshot(snapshot: StudioSnapshot): StudioSnapshot {
  return {
    deck: {
      activeIndex: snapshot.deck.activeIndex,
      slides: snapshot.deck.slides.map((s) => ({
        ...s,
        adjustments: s.adjustments ? { ...s.adjustments } : undefined,
      })),
    },
    stageConfig: { ...snapshot.stageConfig },
    stageDesign: {
      lowerThird: { ...snapshot.stageDesign.lowerThird },
      textOverlays: snapshot.stageDesign.textOverlays.map((ov) => ({ ...ov })),
      watermark: { ...snapshot.stageDesign.watermark },
      handRaised: snapshot.stageDesign.handRaised,
    },
    annotations: snapshot.annotations.map((st) => ({
      ...st,
      points: st.points.map((pt) => ({ ...pt })),
    })),
  };
}

export function createStudioHistory(
  initial: StudioSnapshot,
  maxEntries = DEFAULT_MAX_HISTORY
): StudioHistoryState {
  return {
    past: [],
    present: cloneStudioSnapshot(initial),
    future: [],
    maxEntries: Math.max(5, maxEntries),
  };
}

export function computeSnapshotFingerprint(snapshot: StudioSnapshot): string {
  return JSON.stringify({
    activeIndex: snapshot.deck.activeIndex,
    slides: snapshot.deck.slides.map((s) => ({
      id: s.id,
      title: s.title,
      len: s.dataUrl.length,
      head: s.dataUrl.slice(0, 32),
      notes: s.notes ?? '',
      sec: s.autoAdvanceSec ?? 0,
      tr: s.transition ?? 'fade',
      adj: s.adjustments ?? null,
    })),
    stageConfig: snapshot.stageConfig,
    stageDesign: {
      lowerThird: snapshot.stageDesign.lowerThird,
      textOverlays: snapshot.stageDesign.textOverlays,
      watermark: {
        ...snapshot.stageDesign.watermark,
        logoDataUrl: snapshot.stageDesign.watermark.logoDataUrl
          ? `${snapshot.stageDesign.watermark.logoDataUrl.length}:${snapshot.stageDesign.watermark.logoDataUrl.slice(0, 32)}`
          : null,
      },
      handRaised: snapshot.stageDesign.handRaised,
    },
    annotations: snapshot.annotations.map((a) => ({
      id: a.id,
      pts: a.points.length,
      color: a.color,
    })),
  });
}

export function pushStudioSnapshot(
  history: StudioHistoryState,
  next: StudioSnapshot
): StudioHistoryState {
  if (computeSnapshotFingerprint(history.present) === computeSnapshotFingerprint(next)) {
    return history;
  }
  const nextPast = [...history.past, history.present];
  const trimmedPast =
    nextPast.length > history.maxEntries
      ? nextPast.slice(nextPast.length - history.maxEntries)
      : nextPast;

  return {
    ...history,
    past: trimmedPast,
    present: cloneStudioSnapshot(next),
    future: [],
  };
}

export function undoStudioHistory(history: StudioHistoryState): {
  history: StudioHistoryState;
  snapshot: StudioSnapshot | null;
} {
  if (history.past.length === 0) {
    return { history, snapshot: null };
  }
  const previous = history.past[history.past.length - 1];
  const nextPast = history.past.slice(0, -1);
  const nextFuture = [history.present, ...history.future].slice(0, history.maxEntries);
  return {
    history: {
      ...history,
      past: nextPast,
      present: previous,
      future: nextFuture,
    },
    snapshot: cloneStudioSnapshot(previous),
  };
}

export function redoStudioHistory(history: StudioHistoryState): {
  history: StudioHistoryState;
  snapshot: StudioSnapshot | null;
} {
  if (history.future.length === 0) {
    return { history, snapshot: null };
  }
  const next = history.future[0];
  const nextFuture = history.future.slice(1);
  const nextPast = [...history.past, history.present].slice(-history.maxEntries);
  return {
    history: {
      ...history,
      past: nextPast,
      present: next,
      future: nextFuture,
    },
    snapshot: cloneStudioSnapshot(next),
  };
}

export function replacePresentSnapshot(
  history: StudioHistoryState,
  next: StudioSnapshot
): StudioHistoryState {
  return {
    ...history,
    present: cloneStudioSnapshot(next),
  };
}
