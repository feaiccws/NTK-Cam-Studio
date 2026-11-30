import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Film,
  PanelLeftClose,
  PanelLeftOpen,
  Pause,
  Play,
  Plus,
  Timer,
  Trash2,
  Upload,
} from 'lucide-react';
import type { SlideItem } from '../types/studio';
import { clampSlideDurationSec } from '../utils/smartAutoAdvance';
import { getSlideTransitionShortLabel, resolveSlideTransition } from '../utils/smartTransitions';
import { buildSlideFilterString } from '../utils/studioEffects';
import { sharedSlideAssetCache } from '../utils/slidePreloader';
import { loadSlidesFromFiles } from '../utils/slideLoader';

interface FloatingSlideStripProps {
  slides: SlideItem[];
  activeSlideIndex: number;
  autoAdvanceEnabled: boolean;
  autoAdvancePaused: boolean;
  autoAdvanceLoop: boolean;
  onSelectSlide: (index: number) => void;
  onPrevSlide: () => void;
  onNextSlide: () => void;
  onDeleteSlide: (index: number) => void;
  onAddSlides: (newSlides: SlideItem[]) => void;
  onToggleAutoAdvance: () => void;
  onToggleAutoAdvancePause: () => void;
  onOpenSlideStudio: () => void;
}

export const FloatingSlideStrip: React.FC<FloatingSlideStripProps> = ({
  slides,
  activeSlideIndex,
  autoAdvanceEnabled,
  autoAdvancePaused,
  autoAdvanceLoop,
  onSelectSlide,
  onPrevSlide,
  onNextSlide,
  onDeleteSlide,
  onAddSlides,
  onToggleAutoAdvance,
  onToggleAutoAdvancePause,
  onOpenSlideStudio,
}) => {
  const [collapsed, setCollapsed] = useState(false);
  const [importing, setImporting] = useState(false);
  const [, setCacheVersion] = useState(0);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    return sharedSlideAssetCache.subscribe(() => {
      setCacheVersion((v) => v + 1);
    });
  }, []);

  const preloadSummary = sharedSlideAssetCache.getSummary(
    slides,
    activeSlideIndex,
    autoAdvanceLoop
  );
  const readySet = new Set(preloadSummary.readySlideIds);

  const handleImportFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setImporting(true);
    try {
      const loaded = await loadSlidesFromFiles(files);
      if (loaded.length > 0) {
        onAddSlides(loaded);
      }
    } finally {
      setImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  if (collapsed) {
    return (
      <div className="hidden lg:flex flex-col items-center gap-2 shrink-0 self-center">
        <button
          type="button"
          data-testid="slide-strip-toggle"
          onClick={() => setCollapsed(false)}
          aria-label="Expand slide strip"
          title="Expand Slide Strip"
          className="glass-bar rounded-2xl p-2.5 flex flex-col items-center gap-2 studio-btn"
        >
          <PanelLeftOpen className="w-4 h-4 text-[var(--accent-brand)]" />
          <span
            data-testid="slide-counter"
            className="font-mono text-[10px] font-semibold tabular-nums text-[var(--text-muted)]"
          >
            {slides.length > 0 ? `${activeSlideIndex + 1}/${slides.length}` : '0/0'}
          </span>
        </button>
      </div>
    );
  }

  return (
    <aside
      aria-label="Slide deck strip"
      data-testid="floating-slide-strip"
      className="hidden lg:flex flex-col w-52 xl:w-56 max-h-full glass-bar rounded-2xl overflow-hidden shrink-0"
    >
      {/* Strip Header */}
      <div className="px-3 py-2.5 border-b border-[var(--border-hairline)] flex items-center justify-between gap-1.5 shrink-0">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="text-[11px] font-bold tracking-tight text-[var(--text-primary)]">
            Slides
          </span>
          <span
            data-testid="slide-counter"
            className="px-1.5 py-0.5 rounded-md recessed-well font-mono text-[10px] font-semibold tabular-nums text-[var(--text-muted)]"
          >
            {slides.length > 0 ? `${activeSlideIndex + 1} / ${slides.length}` : '0 / 0'}
          </span>
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={onPrevSlide}
            disabled={activeSlideIndex <= 0}
            aria-label="Previous slide"
            className="w-6 h-6 rounded-md studio-btn flex items-center justify-center disabled:opacity-30"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onNextSlide}
            disabled={activeSlideIndex >= slides.length - 1}
            aria-label="Next slide"
            className="w-6 h-6 rounded-md studio-btn flex items-center justify-center disabled:opacity-30"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            data-testid="slide-strip-toggle"
            onClick={() => setCollapsed(true)}
            aria-label="Collapse slide strip"
            title="Collapse Slide Strip"
            className="w-6 h-6 rounded-md studio-btn text-[var(--text-muted)] flex items-center justify-center"
          >
            <PanelLeftClose className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Slide Cards List */}
      <div className="flex-1 min-h-0 overflow-y-auto p-2 space-y-2 studio-scroll">
        {slides.length === 0 ? (
          <div className="p-4 rounded-xl recessed-well text-center space-y-2">
            <p className="text-[11px] font-medium text-[var(--text-muted)]">No slides yet</p>
            <button
              type="button"
              onClick={onOpenSlideStudio}
              className="w-full h-7 rounded-lg studio-btn-active text-[11px] font-semibold"
            >
              Design Slide
            </button>
          </div>
        ) : (
          slides.map((slide, idx) => {
            const active = idx === activeSlideIndex;
            const durationSec = clampSlideDurationSec(slide.autoAdvanceSec ?? 0);
            const transitionShort = getSlideTransitionShortLabel(resolveSlideTransition(slide));
            const thumbFilter = buildSlideFilterString(slide.adjustments);
            const isCached = readySet.has(slide.id);

            return (
              <div
                key={slide.id}
                data-testid={`slide-strip-item-${idx}`}
                className={`group relative rounded-xl p-1.5 border transition-all ${
                  active
                    ? 'bg-[var(--accent-brand-soft)] border-[var(--accent-brand-border)] shadow-sm'
                    : 'bg-[var(--bg-well)]/75 border-transparent hover:border-[var(--border-strong)]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectSlide(idx)}
                  aria-label={`Select slide ${idx + 1}: ${slide.title}`}
                  className="w-full text-left space-y-1.5 focus:outline-none"
                >
                  <div className="relative aspect-video rounded-lg overflow-hidden bg-black/80 border border-white/10">
                    <img
                      src={slide.dataUrl}
                      alt={slide.title}
                      style={thumbFilter !== 'none' ? { filter: thumbFilter } : undefined}
                      className="w-full h-full object-cover"
                    />
                    <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded-md bg-black/70 backdrop-blur-xs font-mono text-[9px] font-bold text-white tabular-nums">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    {slide.sourceType === 'video' && (
                      <span className="absolute top-1 right-1 w-4 h-4 rounded-md bg-indigo-600/90 text-white flex items-center justify-center">
                        <Film className="w-2.5 h-2.5" />
                      </span>
                    )}
                    {isCached && (
                      <span
                        title="Preloaded in cache"
                        className="absolute bottom-1 right-1 w-1.5 h-1.5 rounded-full led-emerald"
                      />
                    )}
                  </div>

                  <div className="px-0.5 flex items-center justify-between gap-1">
                    <span className="text-[11px] font-semibold text-[var(--text-primary)] truncate">
                      {slide.title}
                    </span>
                  </div>

                  <div className="px-0.5 flex items-center gap-1 font-mono text-[9px] tabular-nums">
                    <span className="px-1.5 py-0.5 rounded bg-[var(--bg-elevated)] text-[var(--text-muted)] border border-[var(--border-hairline)]">
                      {transitionShort}
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-[var(--bg-elevated)] text-[var(--text-muted)] border border-[var(--border-hairline)] inline-flex items-center gap-0.5">
                      <Timer className="w-2.5 h-2.5 text-[var(--accent-brand)]" />
                      {durationSec > 0 ? `${durationSec}s` : 'Hold'}
                    </span>
                  </div>
                </button>

                {slides.length > 1 && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteSlide(idx);
                    }}
                    aria-label={`Remove slide ${idx + 1}`}
                    className="opacity-0 group-hover:opacity-100 focus:opacity-100 absolute top-2.5 right-2.5 w-6 h-6 rounded-md bg-black/75 hover:bg-rose-600 text-white flex items-center justify-center transition-all"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Footer Actions: Auto-Advance Quick Control + Add / Import */}
      <div className="p-2 border-t border-[var(--border-hairline)] space-y-1.5 shrink-0 bg-[var(--bg-well)]/40">
        {slides.length > 1 && (
          <div className="flex items-center gap-1">
            <button
              type="button"
              data-testid="strip-auto-advance-btn"
              onClick={onToggleAutoAdvance}
              aria-pressed={autoAdvanceEnabled}
              className={`flex-1 h-7 px-2 rounded-lg text-[10px] font-semibold inline-flex items-center justify-center gap-1 transition-colors border ${
                autoAdvanceEnabled
                  ? 'studio-pill-active'
                  : 'recessed-well studio-btn text-[var(--text-muted)]'
              }`}
            >
              <Timer className="w-3 h-3" />
              <span>{autoAdvanceEnabled ? 'Auto-Adv On' : 'Auto-Advance'}</span>
            </button>
            {autoAdvanceEnabled && (
              <button
                type="button"
                onClick={onToggleAutoAdvancePause}
                aria-label={autoAdvancePaused ? 'Resume auto-advance' : 'Pause auto-advance'}
                className="w-7 h-7 rounded-lg recessed-well studio-btn flex items-center justify-center shrink-0"
              >
                {autoAdvancePaused ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
              </button>
            )}
          </div>
        )}

        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            data-testid="strip-add-slide-btn"
            onClick={onOpenSlideStudio}
            className="h-8 px-2 rounded-xl studio-btn-active text-[11px] font-semibold inline-flex items-center justify-center gap-1 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add</span>
          </button>
          <button
            type="button"
            disabled={importing}
            onClick={() => fileInputRef.current?.click()}
            className="h-8 px-2 rounded-xl recessed-well studio-btn text-[11px] font-semibold inline-flex items-center justify-center gap-1 whitespace-nowrap disabled:opacity-50"
          >
            <Upload className="w-3.5 h-3.5 text-[var(--accent-brand)]" />
            <span>{importing ? '…' : 'Import'}</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".pptx,.pdf,image/png,image/jpeg,image/webp,video/mp4,video/webm,.mp4,.webm"
            multiple
            onChange={(e) => void handleImportFiles(e.target.files)}
            className="hidden"
          />
        </div>
      </div>
    </aside>
  );
};
