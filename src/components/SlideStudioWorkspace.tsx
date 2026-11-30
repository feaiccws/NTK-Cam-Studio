import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Download,
  FileText,
  Film,
  LayoutTemplate,
  Moon,
  Pause,
  Play,
  Plus,
  Repeat,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Timer,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  SlideAdjustments,
  SlideEditorDraft,
  SlideEditorLayout,
  SlideItem,
  SlideTransitionEffect,
} from '../types/studio';
import {
  DEFAULT_SLIDE_EDITOR_DRAFT,
  deriveSlideTitleFromDraft,
  normalizeSlideEditorDraft,
  renderSlideDraftToCanvas,
  renderSlideDraftToDataUrl,
  SLIDE_ACCENT_SWATCHES,
  SLIDE_EDITOR_LAYOUT_OPTIONS,
} from '../utils/slideBuilder';
import {
  buildSlideFilterString,
  DEFAULT_SLIDE_ADJUSTMENTS,
  isSlideAdjustmentDefault,
  normalizeSlideAdjustments,
} from '../utils/studioEffects';
import {
  clampSlideDurationSec,
  computeTotalDeckDurationSec,
  formatDurationSummary,
  SLIDE_DURATION_PRESETS_SEC,
} from '../utils/smartAutoAdvance';
import {
  getSlideTransitionShortLabel,
  resolveSlideTransition,
  SLIDE_TRANSITION_OPTIONS,
} from '../utils/smartTransitions';
import { loadSlidesFromFiles } from '../utils/slideLoader';
import { buildSlideNotesFilename, formatSlideNotesText } from '../utils/slideNotesExport';
import { saveBlobToDevice } from '../utils/nativeDownload';

interface SlideStudioWorkspaceProps {
  slides: SlideItem[];
  activeSlideIndex: number;
  autoAdvanceEnabled: boolean;
  autoAdvancePaused: boolean;
  autoAdvanceLoop: boolean;
  onSelectSlide: (index: number) => void;
  onAddSlides: (newSlides: SlideItem[]) => void;
  onUpdateSlideDesign: (
    index: number,
    result: {
      title: string;
      dataUrl: string;
      width: number;
      height: number;
      draft: SlideEditorDraft;
    }
  ) => void;
  onCreateDesignedSlide: (result: {
    title: string;
    dataUrl: string;
    width: number;
    height: number;
    draft: SlideEditorDraft;
  }) => void;
  onDeleteSlide: (index: number) => void;
  onMoveSlide: (fromIndex: number, toIndex: number) => void;
  onUpdateSlideNotes: (index: number, notes: string) => void;
  onUpdateSlideAdjustments: (index: number, patch: Partial<SlideAdjustments>) => void;
  onApplyAdjustmentsToAll: (adjustments: SlideAdjustments) => void;
  onUpdateSlideDuration: (index: number, seconds: number) => void;
  onApplyDurationToAll: (seconds: number) => void;
  onUpdateSlideTransition: (index: number, transition: SlideTransitionEffect) => void;
  onApplyTransitionToAll: (transition: SlideTransitionEffect) => void;
  onToggleAutoAdvance: () => void;
  onToggleAutoAdvancePause: () => void;
  onToggleAutoAdvanceLoop: () => void;
  onBackToStage: () => void;
}

export const SlideStudioWorkspace: React.FC<SlideStudioWorkspaceProps> = ({
  slides,
  activeSlideIndex,
  autoAdvanceEnabled,
  autoAdvancePaused,
  autoAdvanceLoop,
  onSelectSlide,
  onAddSlides,
  onUpdateSlideDesign,
  onCreateDesignedSlide,
  onDeleteSlide,
  onMoveSlide,
  onUpdateSlideNotes,
  onUpdateSlideAdjustments,
  onApplyAdjustmentsToAll,
  onUpdateSlideDuration,
  onApplyDurationToAll,
  onUpdateSlideTransition,
  onApplyTransitionToAll,
  onToggleAutoAdvance,
  onToggleAutoAdvancePause,
  onToggleAutoAdvanceLoop,
  onBackToStage,
}) => {
  const activeSlide = slides[activeSlideIndex] ?? null;
  const [rightTab, setRightTab] = useState<'design' | 'playback'>('design');
  const [draft, setDraft] = useState<SlideEditorDraft>(() =>
    normalizeSlideEditorDraft(activeSlide?.editorDraft ?? DEFAULT_SLIDE_EDITOR_DRAFT)
  );
  const [isImporting, setIsImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [exportedNotes, setExportedNotes] = useState(false);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Sync draft when switching slides
  useEffect(() => {
    if (activeSlide?.editorDraft) {
      setDraft(normalizeSlideEditorDraft(activeSlide.editorDraft));
    } else if (activeSlide) {
      setDraft(
        normalizeSlideEditorDraft({
          ...DEFAULT_SLIDE_EDITOR_DRAFT,
          heading: activeSlide.title || DEFAULT_SLIDE_EDITOR_DRAFT.heading,
          subtitle: activeSlide.notes?.slice(0, 160) || DEFAULT_SLIDE_EDITOR_DRAFT.subtitle,
        })
      );
    } else {
      setDraft(normalizeSlideEditorDraft(DEFAULT_SLIDE_EDITOR_DRAFT));
    }
  }, [activeSlide?.id]);

  // Live render WYSIWYG 1080p canvas preview
  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    renderSlideDraftToCanvas(ctx, canvas.width, canvas.height, draft);
  }, [draft]);

  const currentAdjustments = normalizeSlideAdjustments(activeSlide?.adjustments);
  const isDefaultAdjustments = isSlideAdjustmentDefault(currentAdjustments);
  const filterCss = buildSlideFilterString(currentAdjustments);
  const activeSlideDurationSec = clampSlideDurationSec(activeSlide?.autoAdvanceSec ?? 0);
  const activeSlideTransition = resolveSlideTransition(activeSlide);
  const totalDeckDurationSec = computeTotalDeckDurationSec(slides);

  const updateDraft = (patch: Partial<SlideEditorDraft>) => {
    setDraft((prev) => ({ ...prev, ...patch }));
  };

  const handleUpdateActiveSlide = () => {
    const clean = normalizeSlideEditorDraft(draft);
    const dataUrl = renderSlideDraftToDataUrl(clean, 1920, 1080);
    if (!dataUrl) return;
    const payload = {
      title: deriveSlideTitleFromDraft(clean),
      dataUrl,
      width: 1920,
      height: 1080,
      draft: clean,
    };
    if (activeSlide) {
      onUpdateSlideDesign(activeSlideIndex, payload);
      setSaveNotice(`Updated Slide ${activeSlideIndex + 1} in 1080p`);
    } else {
      onCreateDesignedSlide(payload);
      setSaveNotice('Added new 1080p slide to deck');
    }
    window.setTimeout(() => setSaveNotice(null), 1800);
  };

  const handleAddAsNewSlide = () => {
    const clean = normalizeSlideEditorDraft(draft);
    const dataUrl = renderSlideDraftToDataUrl(clean, 1920, 1080);
    if (!dataUrl) return;
    onCreateDesignedSlide({
      title: deriveSlideTitleFromDraft(clean),
      dataUrl,
      width: 1920,
      height: 1080,
      draft: clean,
    });
    setSaveNotice('Created new 1080p slide in deck');
    window.setTimeout(() => setSaveNotice(null), 1800);
  };

  const handleImportFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setIsImporting(true);
    setImportError(null);
    try {
      const loaded = await loadSlidesFromFiles(files);
      if (loaded.length === 0) {
        setImportError('Supported formats: .pptx, .pdf, .png, .jpg, .webp, .mp4, .webm');
      } else {
        onAddSlides(loaded);
      }
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Unable to import selected files.');
    } finally {
      setIsImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleExportNotes = async () => {
    if (!activeSlide) return;
    const text = formatSlideNotesText(activeSlide, activeSlideIndex, slides.length);
    const filename = buildSlideNotesFilename(activeSlide, activeSlideIndex);
    await saveBlobToDevice(new Blob([text], { type: 'text/plain;charset=utf-8' }), filename);
    setExportedNotes(true);
    window.setTimeout(() => setExportedNotes(false), 1600);
  };

  return (
    <div
      data-testid="slide-studio-workspace"
      className="flex-1 min-h-0 px-3 sm:px-4 pb-3 pt-1.5 overflow-hidden"
    >
      <div className="h-full max-w-[1440px] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-3 min-h-0">
        {/* Column 1: Deck Slide List & Import */}
        <section className="lg:col-span-3 elevated-card rounded-2xl flex flex-col min-h-0 overflow-hidden">
          <div className="px-3.5 py-3 border-b border-[var(--border-hairline)] flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2">
              <LayoutTemplate className="w-4 h-4 text-[var(--accent-brand)]" />
              <h2 className="font-display text-xs font-bold text-[var(--text-primary)]">
                Deck ({slides.length})
              </h2>
            </div>
            <button
              type="button"
              disabled={isImporting}
              onClick={() => fileInputRef.current?.click()}
              className="h-7 px-2.5 rounded-lg recessed-well studio-btn text-[11px] font-semibold inline-flex items-center gap-1"
            >
              <Upload className="w-3 h-3 text-[var(--accent-brand)]" />
              <span>{isImporting ? 'Importing…' : 'Import'}</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              data-testid="slide-studio-file-input"
              accept=".pptx,.pdf,image/png,image/jpeg,image/webp,video/mp4,video/webm,.mp4,.webm"
              multiple
              onChange={(e) => void handleImportFiles(e.target.files)}
              className="hidden"
            />
          </div>

          {importError && (
            <div className="mx-3 mt-2 p-2 rounded-lg bg-rose-500/10 border border-rose-500/30 text-[11px] text-rose-600 dark:text-rose-300">
              {importError}
            </div>
          )}

          <div className="flex-1 min-h-0 overflow-y-auto p-2.5 space-y-2 studio-scroll">
            {slides.map((slide, idx) => {
              const selected = idx === activeSlideIndex;
              const thumbFilter = buildSlideFilterString(slide.adjustments);
              return (
                <div
                  key={slide.id}
                  className={`p-2 rounded-xl border transition-all flex items-center gap-2.5 ${
                    selected
                      ? 'bg-[var(--accent-brand-soft)] border-[var(--accent-brand-border)]'
                      : 'recessed-well border-transparent hover:border-[var(--border-strong)]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelectSlide(idx)}
                    className="flex items-center gap-2.5 flex-1 min-w-0 text-left"
                  >
                    <div className="relative w-16 aspect-video rounded-lg overflow-hidden bg-black shrink-0 border border-white/10">
                      <img
                        src={slide.dataUrl}
                        alt={slide.title}
                        style={thumbFilter !== 'none' ? { filter: thumbFilter } : undefined}
                        className="w-full h-full object-cover"
                      />
                      {slide.sourceType === 'video' && (
                        <Film className="w-3 h-3 text-white absolute bottom-0.5 right-0.5 drop-shadow" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold text-[var(--text-primary)] truncate">
                        {slide.title}
                      </div>
                      <div className="font-mono text-[10px] text-[var(--text-muted)] tabular-nums mt-0.5">
                        #{idx + 1} · {getSlideTransitionShortLabel(resolveSlideTransition(slide))} ·{' '}
                        {clampSlideDurationSec(slide.autoAdvanceSec ?? 0) > 0
                          ? `${clampSlideDurationSec(slide.autoAdvanceSec ?? 0)}s`
                          : 'Hold'}
                      </div>
                    </div>
                  </button>

                  <div className="flex flex-col gap-0.5 shrink-0">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => onMoveSlide(idx, idx - 1)}
                      aria-label={`Move slide ${idx + 1} up`}
                      className="w-6 h-5 rounded studio-btn text-[var(--text-muted)] flex items-center justify-center disabled:opacity-25"
                    >
                      <ArrowUp className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === slides.length - 1}
                      onClick={() => onMoveSlide(idx, idx + 1)}
                      aria-label={`Move slide ${idx + 1} down`}
                      className="w-6 h-5 rounded studio-btn text-[var(--text-muted)] flex items-center justify-center disabled:opacity-25"
                    >
                      <ArrowDown className="w-3 h-3" />
                    </button>
                  </div>

                  {slides.length > 1 && (
                    <button
                      type="button"
                      onClick={() => onDeleteSlide(idx)}
                      aria-label={`Delete slide ${idx + 1}`}
                      className="w-6 h-6 rounded studio-btn text-[var(--text-muted)] hover:text-rose-500 flex items-center justify-center shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          <div className="p-2.5 border-t border-[var(--border-hairline)] shrink-0">
            <button
              type="button"
              data-testid="slide-studio-new-btn"
              onClick={handleAddAsNewSlide}
              className="w-full h-9 rounded-xl studio-btn-active text-xs font-semibold inline-flex items-center justify-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Designed Slide to Deck</span>
            </button>
          </div>
        </section>

        {/* Column 2: Live 1080p WYSIWYG Preview Stage */}
        <section className="lg:col-span-5 flex flex-col gap-3 min-h-0">
          <div className="flex-1 min-h-0 elevated-card rounded-2xl p-4 flex flex-col justify-center gap-3.5 overflow-hidden">
            <div className="flex items-center justify-between gap-2 shrink-0">
              <div>
                <h2 className="font-display text-sm font-bold text-[var(--text-primary)]">
                  WYSIWYG 1080p Slide Studio
                </h2>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Live vector canvas renderer · Changes preview immediately
                </p>
              </div>
              <span className="px-2 py-0.5 rounded-lg recessed-well font-mono text-[10px] font-semibold tabular-nums text-[var(--text-muted)]">
                1920 × 1080
              </span>
            </div>

            <div className="w-full aspect-video rounded-[16px] overflow-hidden stage-frame-shell bg-black relative">
              <canvas
                ref={previewCanvasRef}
                width={960}
                height={540}
                data-testid="slide-studio-preview-canvas"
                style={filterCss !== 'none' ? { filter: filterCss } : undefined}
                className="w-full h-full block"
              />
            </div>

            {/* 4 Curated Slide Templates */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 shrink-0">
              {SLIDE_EDITOR_LAYOUT_OPTIONS.map((opt) => {
                const active = draft.layout === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    data-testid={`slide-studio-layout-${opt.id}`}
                    onClick={() => updateDraft({ layout: opt.id as SlideEditorLayout })}
                    className={`px-2.5 py-2 rounded-xl border text-left transition-all ${
                      active
                        ? 'studio-pill-active'
                        : 'recessed-well studio-btn text-[var(--text-primary)]'
                    }`}
                  >
                    <div className="text-[11px] font-bold leading-tight">{opt.label}</div>
                    <div className="text-[10px] text-[var(--text-muted)] line-clamp-1 mt-0.5">
                      {opt.description}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Commit & Present Actions */}
            <div className="flex items-center justify-between gap-2 pt-1 border-t border-[var(--border-hairline)] shrink-0">
              <div className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400 truncate">
                {saveNotice || `Editing Slide ${activeSlideIndex + 1} of ${slides.length}`}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  data-testid="slide-studio-update-btn"
                  onClick={handleUpdateActiveSlide}
                  className="h-9 px-3.5 rounded-xl studio-btn-active text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Update Active Slide</span>
                </button>
                <button
                  type="button"
                  onClick={onBackToStage}
                  className="h-9 px-3 rounded-xl recessed-well studio-btn text-xs font-semibold"
                >
                  Present on Stage
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Column 3: Slide Design + Color Correction + Notes & Playback */}
        <section className="lg:col-span-4 elevated-card rounded-2xl flex flex-col min-h-0 overflow-hidden">
          <div
            role="tablist"
            aria-label="Slide Studio inspector"
            className="grid grid-cols-2 gap-1 p-2 border-b border-[var(--border-hairline)] shrink-0"
          >
            <button
              type="button"
              role="tab"
              aria-selected={rightTab === 'design'}
              onClick={() => setRightTab('design')}
              className={`h-8 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-all ${
                rightTab === 'design'
                  ? 'studio-btn-active'
                  : 'studio-btn text-[var(--text-muted)]'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Design &amp; Color</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={rightTab === 'playback'}
              onClick={() => setRightTab('playback')}
              className={`h-8 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-all ${
                rightTab === 'playback'
                  ? 'studio-btn-active'
                  : 'studio-btn text-[var(--text-muted)]'
              }`}
            >
              <Timer className="w-3.5 h-3.5" />
              <span>Notes &amp; Timing</span>
            </button>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4 studio-scroll">
            {rightTab === 'design' ? (
              <>
                {/* Surface Theme & Accent */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1 p-1 rounded-xl recessed-well">
                    <button
                      type="button"
                      onClick={() => updateDraft({ theme: 'dark' })}
                      className={`h-7 px-2.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 ${
                        draft.theme === 'dark'
                          ? 'elevated-card text-[var(--text-primary)]'
                          : 'text-[var(--text-muted)]'
                      }`}
                    >
                      <Moon className="w-3 h-3" />
                      Dark
                    </button>
                    <button
                      type="button"
                      onClick={() => updateDraft({ theme: 'light' })}
                      className={`h-7 px-2.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 ${
                        draft.theme === 'light'
                          ? 'elevated-card text-[var(--text-primary)]'
                          : 'text-[var(--text-muted)]'
                      }`}
                    >
                      <Sun className="w-3 h-3" />
                      Light
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {SLIDE_ACCENT_SWATCHES.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        aria-label={`Slide accent ${hex}`}
                        onClick={() => updateDraft({ accentColor: hex })}
                        className={`w-5 h-5 rounded-full border-2 transition-transform ${
                          draft.accentColor === hex
                            ? 'border-[var(--text-primary)] scale-115'
                            : 'border-transparent hover:scale-105'
                        }`}
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                </div>

                {/* Copy Fields */}
                <div className="space-y-3">
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-[var(--text-muted)]">
                      Eyebrow Badge
                    </label>
                    <input
                      type="text"
                      value={draft.badge}
                      onChange={(e) => updateDraft({ badge: e.target.value })}
                      maxLength={48}
                      className="w-full h-8 px-2.5 rounded-lg recessed-well text-xs text-[var(--text-primary)] focus:outline-none"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-[var(--text-muted)]">
                      {draft.layout === 'split-quote' ? 'Quote Statement' : 'Headline'}
                    </label>
                    <textarea
                      data-testid="slide-studio-heading-input"
                      rows={2}
                      value={draft.heading}
                      onChange={(e) => updateDraft({ heading: e.target.value })}
                      maxLength={140}
                      className="w-full px-2.5 py-2 rounded-lg recessed-well text-xs text-[var(--text-primary)] focus:outline-none resize-none"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-[var(--text-muted)]">
                      {draft.layout === 'split-quote' ? 'Attribution' : 'Subtitle'}
                    </label>
                    <textarea
                      rows={3}
                      value={draft.subtitle}
                      onChange={(e) => updateDraft({ subtitle: e.target.value })}
                      maxLength={240}
                      className="w-full px-2.5 py-2 rounded-lg recessed-well text-xs leading-relaxed text-[var(--text-primary)] focus:outline-none resize-none"
                    />
                  </div>

                  {draft.layout === 'metric-spotlight' && (
                    <div className="grid grid-cols-2 gap-2">
                      <div className="space-y-1">
                        <label className="text-[11px] font-semibold text-[var(--text-muted)]">
                          Metric Value
                        </label>
                        <input
                          type="text"
                          value={draft.metricValue}
                          onChange={(e) => updateDraft({ metricValue: e.target.value })}
                          className="w-full h-8 px-2.5 rounded-lg recessed-well font-mono text-xs text-[var(--text-primary)]"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[11px] font-semibold text-[var(--text-muted)]">
                          Metric Label
                        </label>
                        <input
                          type="text"
                          value={draft.metricLabel}
                          onChange={(e) => updateDraft({ metricLabel: e.target.value })}
                          className="w-full h-8 px-2.5 rounded-lg recessed-well text-xs text-[var(--text-primary)]"
                        />
                      </div>
                    </div>
                  )}

                  {draft.layout === 'two-column' && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-semibold text-[var(--text-muted)]">
                          Bullet Points ({draft.bullets.length}/6)
                        </span>
                        <button
                          type="button"
                          disabled={draft.bullets.length >= 6}
                          onClick={() =>
                            updateDraft({ bullets: [...draft.bullets, 'New key point'] })
                          }
                          className="text-[11px] font-semibold text-[var(--accent-brand)] hover:underline disabled:opacity-40"
                        >
                          + Add point
                        </button>
                      </div>
                      {draft.bullets.map((bullet, idx) => (
                        <div key={idx} className="flex items-center gap-1.5">
                          <input
                            type="text"
                            value={bullet}
                            onChange={(e) => {
                              const next = [...draft.bullets];
                              next[idx] = e.target.value;
                              updateDraft({ bullets: next });
                            }}
                            className="flex-1 h-8 px-2.5 rounded-lg recessed-well text-xs text-[var(--text-primary)]"
                          />
                          <button
                            type="button"
                            disabled={draft.bullets.length <= 1}
                            onClick={() =>
                              updateDraft({
                                bullets: draft.bullets.filter((_, i) => i !== idx),
                              })
                            }
                            aria-label={`Remove bullet ${idx + 1}`}
                            className="w-7 h-7 rounded-lg studio-btn text-[var(--text-muted)] hover:text-rose-500 flex items-center justify-center disabled:opacity-30"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Slide Color Correction */}
                {activeSlide && (
                  <div className="pt-3 border-t border-[var(--border-hairline)] space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-[var(--text-primary)]">
                        Slide Color Correction
                      </span>
                      <button
                        type="button"
                        disabled={isDefaultAdjustments}
                        onClick={() =>
                          onUpdateSlideAdjustments(activeSlideIndex, DEFAULT_SLIDE_ADJUSTMENTS)
                        }
                        className="text-[11px] font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] inline-flex items-center gap-1 disabled:opacity-35"
                      >
                        <RotateCcw className="w-3 h-3" />
                        Reset
                      </button>
                    </div>

                    {(
                      [
                        { key: 'brightness', label: 'Brightness', min: 50, max: 150 },
                        { key: 'contrast', label: 'Contrast', min: 50, max: 150 },
                        { key: 'saturation', label: 'Saturation', min: 0, max: 200 },
                      ] as const
                    ).map((ctl) => (
                      <div key={ctl.key} className="space-y-1">
                        <div className="flex justify-between text-[11px]">
                          <span className="text-[var(--text-muted)]">{ctl.label}</span>
                          <span className="font-mono tabular-nums text-[var(--text-primary)]">
                            {currentAdjustments[ctl.key]}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min={ctl.min}
                          max={ctl.max}
                          step={5}
                          value={currentAdjustments[ctl.key]}
                          onChange={(e) =>
                            onUpdateSlideAdjustments(activeSlideIndex, {
                              [ctl.key]: parseInt(e.target.value, 10),
                            })
                          }
                          className="w-full studio-slider"
                        />
                      </div>
                    ))}

                    {slides.length > 1 && (
                      <button
                        type="button"
                        onClick={() => onApplyAdjustmentsToAll(currentAdjustments)}
                        className="w-full h-8 rounded-lg recessed-well studio-btn text-[11px] font-semibold"
                      >
                        Apply Color Grade to All Slides
                      </button>
                    )}
                  </div>
                )}
              </>
            ) : (
              /* Notes, Transitions & Smart Auto-Advance Tab */
              activeSlide && (
                <div className="space-y-4">
                  {/* Speaker Notes & .txt Export */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[var(--text-primary)] inline-flex items-center gap-1.5">
                        <FileText className="w-3.5 h-3.5 text-[var(--accent-brand)]" />
                        Slide {activeSlideIndex + 1} Notes
                      </span>
                      <button
                        type="button"
                        data-testid="export-slide-notes-btn"
                        onClick={() => void handleExportNotes()}
                        className="h-7 px-2.5 rounded-lg recessed-well studio-btn text-[11px] font-semibold inline-flex items-center gap-1"
                      >
                        {exportedNotes ? (
                          <>
                            <Check className="w-3 h-3 text-emerald-500" />
                            <span>Exported .txt</span>
                          </>
                        ) : (
                          <>
                            <Download className="w-3 h-3 text-[var(--accent-brand)]" />
                            <span>Export .txt</span>
                          </>
                        )}
                      </button>
                    </div>
                    <textarea
                      rows={5}
                      value={activeSlide.notes ?? ''}
                      onChange={(e) => onUpdateSlideNotes(activeSlideIndex, e.target.value)}
                      placeholder={`Speaker talking points for Slide ${activeSlideIndex + 1}…`}
                      className="w-full p-2.5 rounded-xl recessed-well text-xs text-[var(--text-primary)] leading-relaxed focus:outline-none studio-scroll"
                    />
                  </div>

                  {/* Smart Transitions */}
                  <div className="pt-3 border-t border-[var(--border-hairline)] space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-[var(--text-primary)] inline-flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-[var(--accent-brand)]" />
                        Slide Transition
                      </span>
                      {slides.length > 1 && (
                        <button
                          type="button"
                          onClick={() => onApplyTransitionToAll(activeSlideTransition)}
                          className="text-[11px] font-semibold text-[var(--accent-brand)] hover:underline"
                        >
                          Apply to All
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-4 gap-1.5">
                      {SLIDE_TRANSITION_OPTIONS.map((opt) => {
                        const active = activeSlideTransition === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => onUpdateSlideTransition(activeSlideIndex, opt.id)}
                            className={`h-8 rounded-lg border text-[11px] font-semibold transition-colors ${
                              active
                                ? 'studio-pill-active'
                                : 'recessed-well studio-btn text-[var(--text-muted)]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Smart Auto-Advance */}
                  <div className="pt-3 border-t border-[var(--border-hairline)] space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-[var(--text-primary)] inline-flex items-center gap-1.5">
                        <Timer className="w-3.5 h-3.5 text-[var(--accent-brand)]" />
                        Smart Auto-Advance
                      </span>
                      <span className="font-mono text-[10px] text-[var(--text-muted)] tabular-nums">
                        Total: {formatDurationSummary(totalDeckDurationSec)}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={slides.length < 2}
                        onClick={onToggleAutoAdvance}
                        className={`flex-1 h-9 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-40 ${
                          autoAdvanceEnabled ? 'studio-btn-active' : 'recessed-well studio-btn'
                        }`}
                      >
                        <Play className="w-3.5 h-3.5" />
                        <span>{autoAdvanceEnabled ? 'Auto-Advance Active' : 'Enable Auto-Advance'}</span>
                      </button>
                      {autoAdvanceEnabled && (
                        <button
                          type="button"
                          onClick={onToggleAutoAdvancePause}
                          aria-label={autoAdvancePaused ? 'Resume timer' : 'Pause timer'}
                          className="w-9 h-9 rounded-xl recessed-well studio-btn flex items-center justify-center"
                        >
                          {autoAdvancePaused ? (
                            <Play className="w-3.5 h-3.5" />
                          ) : (
                            <Pause className="w-3.5 h-3.5" />
                          )}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={onToggleAutoAdvanceLoop}
                        aria-pressed={autoAdvanceLoop}
                        aria-label="Loop slides"
                        className={`w-9 h-9 rounded-xl border flex items-center justify-center ${
                          autoAdvanceLoop
                            ? 'studio-pill-active'
                            : 'recessed-well studio-btn text-[var(--text-muted)]'
                        }`}
                      >
                        <Repeat className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="grid grid-cols-6 gap-1">
                      {SLIDE_DURATION_PRESETS_SEC.map((sec) => (
                        <button
                          key={sec}
                          type="button"
                          onClick={() => onUpdateSlideDuration(activeSlideIndex, sec)}
                          className={`h-7 rounded-lg border font-mono text-[10px] font-semibold ${
                            activeSlideDurationSec === sec
                              ? 'studio-pill-active'
                              : 'recessed-well studio-btn text-[var(--text-muted)]'
                          }`}
                        >
                          {sec === 0 ? 'Hold' : `${sec}s`}
                        </button>
                      ))}
                    </div>

                    {slides.length > 1 && (
                      <button
                        type="button"
                        onClick={() => onApplyDurationToAll(activeSlideDurationSec)}
                        className="w-full h-8 rounded-lg recessed-well studio-btn text-[11px] font-semibold"
                      >
                        Apply {activeSlideDurationSec === 0 ? 'Hold' : `${activeSlideDurationSec}s`} to All Slides
                      </button>
                    )}
                  </div>
                </div>
              )
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
