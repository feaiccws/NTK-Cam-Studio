import { useEffect, useRef, useState } from 'react';
import { Check, LayoutTemplate, Moon, Plus, Sun, Trash2, X } from 'lucide-react';
import type { SlideEditorDraft, SlideEditorLayout } from '../types/studio';
import {
  DEFAULT_SLIDE_EDITOR_DRAFT,
  deriveSlideTitleFromDraft,
  normalizeSlideEditorDraft,
  renderSlideDraftToCanvas,
  renderSlideDraftToDataUrl,
  SLIDE_ACCENT_SWATCHES,
  SLIDE_EDITOR_LAYOUT_OPTIONS,
} from '../utils/slideBuilder';

interface SlideEditorModalProps {
  open: boolean;
  initialDraft?: SlideEditorDraft | null;
  mode: 'create' | 'edit';
  onClose: () => void;
  onSave: (result: {
    title: string;
    dataUrl: string;
    width: number;
    height: number;
    draft: SlideEditorDraft;
  }) => void;
}

export function SlideEditorModal({
  open,
  initialDraft,
  mode,
  onClose,
  onSave,
}: SlideEditorModalProps) {
  const [draft, setDraft] = useState<SlideEditorDraft>(() =>
    normalizeSlideEditorDraft(initialDraft ?? DEFAULT_SLIDE_EDITOR_DRAFT)
  );
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setDraft(normalizeSlideEditorDraft(initialDraft ?? DEFAULT_SLIDE_EDITOR_DRAFT));
  }, [open, initialDraft]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    renderSlideDraftToCanvas(ctx, canvas.width, canvas.height, draft);
  }, [open, draft]);

  if (!open) return null;

  const updateDraft = (patch: Partial<SlideEditorDraft>) => {
    setDraft((prev) => ({ ...prev, ...patch }));
  };

  const updateBullet = (index: number, value: string) => {
    setDraft((prev) => {
      const next = [...prev.bullets];
      next[index] = value;
      return { ...prev, bullets: next };
    });
  };

  const addBullet = () => {
    setDraft((prev) => ({
      ...prev,
      bullets: prev.bullets.length < 6 ? [...prev.bullets, 'New talking point'] : prev.bullets,
    }));
  };

  const removeBullet = (index: number) => {
    setDraft((prev) => ({
      ...prev,
      bullets: prev.bullets.length > 1 ? prev.bullets.filter((_, i) => i !== index) : prev.bullets,
    }));
  };

  const handleSave = () => {
    const clean = normalizeSlideEditorDraft(draft);
    const dataUrl = renderSlideDraftToDataUrl(clean, 1920, 1080);
    if (!dataUrl) return;
    onSave({
      title: deriveSlideTitleFromDraft(clean),
      dataUrl,
      width: 1920,
      height: 1080,
      draft: clean,
    });
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="slide-editor-title"
      data-testid="slide-editor-modal"
      onClick={onClose}
      className="fixed inset-0 z-50 bg-slate-950/65 dark:bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl max-h-[90vh] rounded-2xl bg-white dark:bg-[#12151C] border border-slate-200 dark:border-[#242936] shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-[#1F232D] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-600/20 border border-blue-200 dark:border-blue-500/40 text-blue-600 dark:text-blue-400 flex items-center justify-center">
              <LayoutTemplate className="w-4 h-4" />
            </div>
            <div>
              <h2
                id="slide-editor-title"
                className="font-display text-sm font-semibold text-slate-900 dark:text-white"
              >
                {mode === 'edit' ? 'Edit Slide Design' : 'Visual Slide Creator'}
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Design crisp 1080p presentation slides live and add them straight to your deck
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Visual Slide Creator"
            className="w-8 h-8 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.06] flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
          {/* Left: Live 16:9 Preview */}
          <div className="lg:col-span-7 p-4 bg-slate-100 dark:bg-[#0B0D12] border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-[#1F232D] flex flex-col justify-center gap-3">
            <div className="rounded-xl overflow-hidden border border-slate-300 dark:border-[#242936] shadow-lg bg-black aspect-video">
              <canvas
                ref={previewCanvasRef}
                width={960}
                height={540}
                data-testid="slide-editor-preview-canvas"
                className="w-full h-full block"
              />
            </div>

            {/* Layout Selector */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {SLIDE_EDITOR_LAYOUT_OPTIONS.map((opt) => {
                const active = draft.layout === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    data-testid={`slide-layout-${opt.id}`}
                    onClick={() => updateDraft({ layout: opt.id as SlideEditorLayout })}
                    className={`px-2.5 py-2 rounded-lg border text-left transition-colors ${
                      active
                        ? 'bg-blue-50 dark:bg-blue-500/15 border-blue-500 text-blue-900 dark:text-blue-200'
                        : 'bg-white dark:bg-[#141720] border-slate-200 dark:border-[#252A36] text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-600'
                    }`}
                  >
                    <div className="text-[11px] font-semibold leading-tight">{opt.label}</div>
                    <div className="text-[10px] text-slate-500 dark:text-slate-400 leading-tight mt-0.5 line-clamp-1">
                      {opt.description}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right: Structured Content Controls */}
          <div className="lg:col-span-5 p-4 overflow-y-auto studio-scroll space-y-3.5">
            {/* Theme & Accent */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#161920] border border-slate-200 dark:border-[#252A36]">
                <button
                  type="button"
                  onClick={() => updateDraft({ theme: 'dark' })}
                  className={`h-7 px-2.5 rounded-md text-[11px] font-medium inline-flex items-center gap-1 ${
                    draft.theme === 'dark'
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <Moon className="w-3 h-3" />
                  Dark
                </button>
                <button
                  type="button"
                  onClick={() => updateDraft({ theme: 'light' })}
                  className={`h-7 px-2.5 rounded-md text-[11px] font-medium inline-flex items-center gap-1 ${
                    draft.theme === 'light'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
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
                    aria-label={`Accent color ${hex}`}
                    onClick={() => updateDraft({ accentColor: hex })}
                    className={`w-5 h-5 rounded-full border-2 transition-transform ${
                      draft.accentColor === hex
                        ? 'border-slate-900 dark:border-white scale-110'
                        : 'border-transparent'
                    }`}
                    style={{ backgroundColor: hex }}
                  />
                ))}
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                Section Label
              </label>
              <input
                type="text"
                data-testid="slide-editor-badge-input"
                value={draft.badge}
                onChange={(e) => updateDraft({ badge: e.target.value })}
                maxLength={48}
                placeholder="e.g. Q4 ROADMAP"
                className="w-full h-8 px-2.5 rounded-lg bg-slate-50 dark:bg-[#0E1117] border border-slate-200 dark:border-[#262B36] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                {draft.layout === 'split-quote' ? 'Quote Statement' : 'Headline'}
              </label>
              <textarea
                data-testid="slide-editor-heading-input"
                rows={2}
                value={draft.heading}
                onChange={(e) => updateDraft({ heading: e.target.value })}
                maxLength={140}
                className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-[#0E1117] border border-slate-200 dark:border-[#262B36] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500 resize-none"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                {draft.layout === 'split-quote' ? 'Attribution' : 'Subtitle / Supporting Note'}
              </label>
              <textarea
                data-testid="slide-editor-subtitle-input"
                rows={2}
                value={draft.subtitle}
                onChange={(e) => updateDraft({ subtitle: e.target.value })}
                maxLength={240}
                className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-[#0E1117] border border-slate-200 dark:border-[#262B36] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500 resize-none"
              />
            </div>

            {draft.layout === 'metric-spotlight' && (
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                    Metric Value
                  </label>
                  <input
                    type="text"
                    value={draft.metricValue}
                    onChange={(e) => updateDraft({ metricValue: e.target.value })}
                    maxLength={24}
                    className="w-full h-8 px-2.5 rounded-lg bg-slate-50 dark:bg-[#0E1117] border border-slate-200 dark:border-[#262B36] text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                    Metric Label
                  </label>
                  <input
                    type="text"
                    value={draft.metricLabel}
                    onChange={(e) => updateDraft({ metricLabel: e.target.value })}
                    maxLength={80}
                    className="w-full h-8 px-2.5 rounded-lg bg-slate-50 dark:bg-[#0E1117] border border-slate-200 dark:border-[#262B36] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>
            )}

            {draft.layout === 'two-column' && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                    Bullet Points ({draft.bullets.length}/6)
                  </label>
                  <button
                    type="button"
                    disabled={draft.bullets.length >= 6}
                    onClick={addBullet}
                    className="text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-0.5 disabled:opacity-40"
                  >
                    <Plus className="w-3 h-3" />
                    Add point
                  </button>
                </div>
                <div className="space-y-1.5">
                  {draft.bullets.map((bullet, idx) => (
                    <div key={idx} className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={bullet}
                        onChange={(e) => updateBullet(idx, e.target.value)}
                        maxLength={140}
                        className="flex-1 h-8 px-2.5 rounded-lg bg-slate-50 dark:bg-[#0E1117] border border-slate-200 dark:border-[#262B36] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                      />
                      <button
                        type="button"
                        disabled={draft.bullets.length <= 1}
                        onClick={() => removeBullet(idx)}
                        aria-label={`Remove bullet ${idx + 1}`}
                        className="w-8 h-8 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/15 disabled:opacity-30 flex items-center justify-center shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-slate-200 dark:border-[#1F232D] bg-slate-50/70 dark:bg-[#0D1016] flex items-center justify-end gap-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-3.5 rounded-lg border border-slate-200 dark:border-[#262B36] text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.06]"
          >
            Cancel
          </button>
          <button
            type="button"
            data-testid="slide-editor-save-btn"
            onClick={handleSave}
            className="h-9 px-4 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Check className="w-3.5 h-3.5" />
            <span>{mode === 'edit' ? 'Update Slide' : 'Add Slide to Deck'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
