import type { SlideItem } from '../types/studio';
import { resolveNextSlideIndex } from './smartAutoAdvance';

export type SlideAssetStatus = 'loading' | 'ready' | 'error';

export interface SlideTextAssetCacheEntry {
  slideId: string;
  title: string;
  notesText: string;
  wordCount: number;
}

export interface PreloadedSlideEntry {
  slideId: string;
  dataUrl: string;
  image: HTMLImageElement;
  status: SlideAssetStatus;
  naturalWidth: number;
  naturalHeight: number;
  cachedAt: number;
}

export interface SlidePreloadPlanOptions {
  autoAdvanceEnabled: boolean;
  autoAdvanceLoop: boolean;
  lookaheadCount?: number;
}

export interface SlidePreloadSummary {
  readyCount: number;
  totalCount: number;
  nextSlideIndex: number | null;
  nextSlideReady: boolean;
  readySlideIds: string[];
}

/**
 * Computes the prioritized order of slide indices to preload in the background.
 * Prioritizes: active slide -> immediate upcoming slides (larger lookahead during
 * Smart Auto-Advance, including loop wrap-around) -> immediate previous slide -> remaining deck.
 */
export function computePreloadOrder(
  slideCount: number,
  activeIndex: number,
  options: SlidePreloadPlanOptions
): number[] {
  if (slideCount <= 0) return [];
  const safeActive = Math.max(0, Math.min(slideCount - 1, activeIndex));
  const lookahead = Math.max(
    1,
    options.lookaheadCount ?? (options.autoAdvanceEnabled ? 4 : 2)
  );

  const ordered: number[] = [];
  const seen = new Set<number>();
  const push = (idx: number) => {
    if (idx < 0 || idx >= slideCount || seen.has(idx)) return;
    seen.add(idx);
    ordered.push(idx);
  };

  // 1. Current slide first
  push(safeActive);

  // 2. Upcoming slides in playback order (wrap-around when Smart Auto-Advance Loop is active)
  for (let offset = 1; offset <= lookahead; offset++) {
    const forward = safeActive + offset;
    if (forward < slideCount) {
      push(forward);
    } else if (options.autoAdvanceLoop) {
      push(forward % slideCount);
    }
  }

  // 3. Immediate previous slide for instant back-navigation
  if (safeActive - 1 >= 0) {
    push(safeActive - 1);
  } else if (options.autoAdvanceLoop && slideCount > 1) {
    push(slideCount - 1);
  }

  // 4. Remaining slides at background priority
  for (let i = 0; i < slideCount; i++) {
    push(i);
  }

  return ordered;
}

/**
 * Pre-normalizes slide text metadata (title, trimmed speaker notes, word count)
 * so transitions and script lookups avoid re-parsing strings on the hot path.
 */
export function buildSlideTextCacheEntry(slide: SlideItem): SlideTextAssetCacheEntry {
  const title = (slide.title || 'Untitled Slide').trim();
  const notesText = (slide.notes || '').replace(/\r\n/g, '\n').trim();
  const combined = `${title} ${notesText}`.trim();
  const wordCount = combined ? combined.split(/\s+/).filter(Boolean).length : 0;
  return {
    slideId: slide.id,
    title,
    notesText,
    wordCount,
  };
}

/**
 * Computes cache readiness metrics for the active slide deck.
 */
export function summarizeSlideCacheReadiness(
  slides: SlideItem[],
  activeIndex: number,
  autoAdvanceLoop: boolean,
  isSlideReady: (slide: SlideItem) => boolean
): SlidePreloadSummary {
  const readySlideIds: string[] = [];
  for (const slide of slides) {
    if (isSlideReady(slide)) {
      readySlideIds.push(slide.id);
    }
  }
  const nextSlideIndex = resolveNextSlideIndex(activeIndex, slides.length, autoAdvanceLoop);
  const nextSlide = nextSlideIndex !== null ? slides[nextSlideIndex] : null;
  const nextSlideReady = nextSlide ? isSlideReady(nextSlide) : slides.length > 0;

  return {
    readyCount: readySlideIds.length,
    totalCount: slides.length,
    nextSlideIndex,
    nextSlideReady,
    readySlideIds,
  };
}

type IdleHandle = { kind: 'idle'; id: number } | { kind: 'timeout'; id: number };

function scheduleBackgroundTask(fn: () => void, delayMs: number): IdleHandle {
  const win = typeof window !== 'undefined' ? window : null;
  const ric = win as (Window & {
    requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
  }) | null;

  if (ric && typeof ric.requestIdleCallback === 'function') {
    const id = ric.requestIdleCallback(fn, { timeout: Math.max(120, delayMs + 250) });
    return { kind: 'idle', id };
  }
  const id = setTimeout(fn, delayMs) as unknown as number;
  return { kind: 'timeout', id };
}

function cancelBackgroundTask(handle: IdleHandle): void {
  if (typeof window === 'undefined') return;
  if (handle.kind === 'idle') {
    const cic = (
      window as Window & { cancelIdleCallback?: (id: number) => void }
    ).cancelIdleCallback;
    cic?.(handle.id);
  } else {
    window.clearTimeout(handle.id);
  }
}

/**
 * Shared in-memory slide asset cache that preloads and GPU-decodes upcoming slide images
 * and pre-parses text metadata in the background so transitions execute with 0ms decode delay.
 */
export class SlideAssetCache {
  private readonly imageCache = new Map<string, PreloadedSlideEntry>();
  private readonly textCache = new Map<string, SlideTextAssetCacheEntry>();
  private readonly listeners = new Set<() => void>();
  private pendingTasks: IdleHandle[] = [];
  private readonly maxEntries: number;

  constructor(maxEntries = 64) {
    this.maxEntries = maxEntries;
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(): void {
    this.listeners.forEach((fn) => {
      try {
        fn();
      } catch {
        // Ignore subscriber errors
      }
    });
  }

  private cacheKey(slideId: string, dataUrl: string): string {
    return `${slideId}::${dataUrl.length}:${dataUrl.slice(0, 48)}:${dataUrl.slice(-24)}`;
  }

  getTextAsset(slide: SlideItem): SlideTextAssetCacheEntry {
    const existing = this.textCache.get(slide.id);
    if (
      existing &&
      existing.title === (slide.title || 'Untitled Slide').trim() &&
      existing.notesText === (slide.notes || '').replace(/\r\n/g, '\n').trim()
    ) {
      return existing;
    }
    const built = buildSlideTextCacheEntry(slide);
    this.textCache.set(slide.id, built);
    return built;
  }

  getReadyImage(slide: SlideItem): HTMLImageElement | null {
    if (!slide?.dataUrl) return null;
    const key = this.cacheKey(slide.id, slide.dataUrl);
    const entry = this.imageCache.get(key);
    if (
      entry &&
      entry.status === 'ready' &&
      entry.image.complete &&
      entry.image.naturalWidth > 0
    ) {
      return entry.image;
    }
    return null;
  }

  isSlideReady(slide: SlideItem): boolean {
    return this.getReadyImage(slide) !== null;
  }

  storeLoadedImage(slide: SlideItem, image: HTMLImageElement): void {
    if (!slide?.dataUrl || !image.complete || image.naturalWidth === 0) return;
    const key = this.cacheKey(slide.id, slide.dataUrl);
    this.textCache.set(slide.id, buildSlideTextCacheEntry(slide));
    this.imageCache.set(key, {
      slideId: slide.id,
      dataUrl: slide.dataUrl,
      image,
      status: 'ready',
      naturalWidth: image.naturalWidth,
      naturalHeight: image.naturalHeight,
      cachedAt: Date.now(),
    });
    this.enforceBounds();
    this.emit();
  }

  preloadSlide(slide: SlideItem): Promise<HTMLImageElement | null> {
    if (!slide?.dataUrl || typeof Image === 'undefined') {
      return Promise.resolve(null);
    }

    // Always cache normalized text asset immediately
    this.getTextAsset(slide);

    const key = this.cacheKey(slide.id, slide.dataUrl);
    const existing = this.imageCache.get(key);
    if (existing) {
      if (existing.status === 'ready' && existing.image.complete && existing.image.naturalWidth > 0) {
        return Promise.resolve(existing.image);
      }
      if (existing.status === 'loading') {
        return Promise.resolve(null);
      }
    }

    const img = new Image();
    img.decoding = 'async';

    const entry: PreloadedSlideEntry = {
      slideId: slide.id,
      dataUrl: slide.dataUrl,
      image: img,
      status: 'loading',
      naturalWidth: 0,
      naturalHeight: 0,
      cachedAt: Date.now(),
    };
    this.imageCache.set(key, entry);

    return new Promise<HTMLImageElement | null>((resolve) => {
      const finalizeReady = () => {
        entry.status = 'ready';
        entry.naturalWidth = img.naturalWidth;
        entry.naturalHeight = img.naturalHeight;
        entry.cachedAt = Date.now();
        this.enforceBounds();
        this.emit();
        resolve(img);
      };

      img.onload = () => {
        if (typeof img.decode === 'function') {
          img
            .decode()
            .then(finalizeReady)
            .catch(() => {
              // Some SVGs/data URLs still render fine even if decode() rejects
              if (img.naturalWidth > 0) {
                finalizeReady();
              } else {
                entry.status = 'error';
                this.emit();
                resolve(null);
              }
            });
        } else {
          finalizeReady();
        }
      };

      img.onerror = () => {
        entry.status = 'error';
        this.emit();
        resolve(null);
      };

      img.src = slide.dataUrl;
    });
  }

  /**
   * Schedules background preloading of the slide deck in priority order.
   * Immediate active + next slide warm eagerly; further slides decode during idle slices.
   */
  preloadDeck(
    slides: SlideItem[],
    activeIndex: number,
    options: SlidePreloadPlanOptions
  ): void {
    this.cancelPendingTasks();
    if (slides.length === 0) return;

    const validIds = new Set(slides.map((s) => s.id));
    this.pruneRemoved(validIds);

    const order = computePreloadOrder(slides.length, activeIndex, options);
    const eagerCount = options.autoAdvanceEnabled ? 3 : 2;

    order.forEach((slideIdx, priorityRank) => {
      const slide = slides[slideIdx];
      if (!slide) return;
      // Text cache is synchronous and tiny
      this.getTextAsset(slide);

      if (this.isSlideReady(slide)) return;

      if (priorityRank < eagerCount) {
        void this.preloadSlide(slide);
      } else {
        const delayMs = Math.min(800, (priorityRank - eagerCount + 1) * 60);
        const handle = scheduleBackgroundTask(() => {
          void this.preloadSlide(slide);
        }, delayMs);
        this.pendingTasks.push(handle);
      }
    });
  }

  pruneRemoved(validSlideIds: Set<string>): void {
    let changed = false;
    for (const [key, entry] of this.imageCache.entries()) {
      if (!validSlideIds.has(entry.slideId)) {
        this.imageCache.delete(key);
        changed = true;
      }
    }
    for (const id of this.textCache.keys()) {
      if (!validSlideIds.has(id)) {
        this.textCache.delete(id);
        changed = true;
      }
    }
    if (changed) {
      this.emit();
    }
  }

  cancelPendingTasks(): void {
    for (const task of this.pendingTasks) {
      cancelBackgroundTask(task);
    }
    this.pendingTasks = [];
  }

  getSummary(
    slides: SlideItem[],
    activeIndex: number,
    autoAdvanceLoop: boolean
  ): SlidePreloadSummary {
    return summarizeSlideCacheReadiness(slides, activeIndex, autoAdvanceLoop, (s) =>
      this.isSlideReady(s)
    );
  }

  private enforceBounds(): void {
    if (this.imageCache.size <= this.maxEntries) return;
    const entries = Array.from(this.imageCache.entries()).sort(
      (a, b) => a[1].cachedAt - b[1].cachedAt
    );
    const overflow = this.imageCache.size - this.maxEntries;
    for (let i = 0; i < overflow; i++) {
      this.imageCache.delete(entries[i][0]);
    }
  }
}

export const sharedSlideAssetCache = new SlideAssetCache(64);
