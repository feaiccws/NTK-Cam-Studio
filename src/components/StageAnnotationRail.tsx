import React from 'react';
import {
  ArrowUpRight,
  Eraser,
  Highlighter,
  MousePointer2,
  PenTool,
  Radio,
  Sparkles,
} from 'lucide-react';
import type { AnnotationTool } from '../types/studio';
import { ANNOTATION_COLORS } from '../utils/studioEffects';

interface StageAnnotationRailProps {
  activeTool: AnnotationTool;
  annotationColor: string;
  autoFadeInk: boolean;
  annotationCount: number;
  onSelectTool: (tool: AnnotationTool) => void;
  onSelectColor: (color: string) => void;
  onToggleAutoFade: () => void;
  onClearAnnotations: () => void;
}

const TOOLS: Array<{
  id: AnnotationTool;
  label: string;
  keycap: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { id: 'select', label: 'Select & Drag', keycap: 'V', icon: MousePointer2 },
  { id: 'pen', label: 'Pen', keycap: 'P', icon: PenTool },
  { id: 'highlighter', label: 'Highlighter', keycap: 'H', icon: Highlighter },
  { id: 'arrow', label: 'Arrow Callout', keycap: 'A', icon: ArrowUpRight },
  { id: 'laser', label: 'Laser Pointer', keycap: 'L', icon: Radio },
];

export const StageAnnotationRail: React.FC<StageAnnotationRailProps> = ({
  activeTool,
  annotationColor,
  autoFadeInk,
  annotationCount,
  onSelectTool,
  onSelectColor,
  onToggleAutoFade,
  onClearAnnotations,
}) => {
  const isDrawingToolActive =
    activeTool === 'pen' || activeTool === 'highlighter' || activeTool === 'arrow';

  return (
    <div
      role="toolbar"
      aria-label="Stage annotation rail"
      data-testid="stage-annotation-rail"
      className="hidden lg:flex flex-col items-center gap-1 p-1.5 rounded-2xl glass-bar shrink-0 self-center max-h-full overflow-y-auto studio-scroll z-20"
    >
      {TOOLS.map(({ id, label, keycap, icon: Icon }) => {
        const active = activeTool === id;
        return (
          <button
            key={id}
            type="button"
            data-testid={`annotation-tool-${id}`}
            aria-label={`${label} (${keycap})`}
            aria-pressed={active}
            title={`${label} (${keycap})`}
            onClick={() => onSelectTool(id)}
            className={`relative w-8 h-8 rounded-xl flex items-center justify-center shrink-0 transition-all ${
              active ? 'studio-btn-active' : 'studio-btn text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            <span
              aria-hidden="true"
              className={`absolute bottom-0.5 right-1 font-mono text-[8px] font-bold leading-none ${
                active ? 'text-white/85' : 'text-[var(--text-muted)]/75'
              }`}
            >
              {keycap}
            </span>
          </button>
        );
      })}

      {/* Progressive Disclosure: Reveal ink swatches & auto-fade ONLY when a drawing tool is active */}
      {isDrawingToolActive && (
        <>
          <div className="w-6 h-px bg-[var(--border-strong)] my-0.5 shrink-0" />
          <div
            data-testid="annotation-ink-swatches"
            className="grid grid-cols-2 place-items-center gap-1.5 py-0.5 shrink-0"
          >
            {ANNOTATION_COLORS.map((c) => {
              const selected = annotationColor === c.value;
              return (
                <button
                  key={c.id}
                  type="button"
                  aria-label={`Ink color ${c.label}`}
                  aria-pressed={selected}
                  title={c.label}
                  onClick={() => onSelectColor(c.value)}
                  className={`w-4 h-4 rounded-full border-2 transition-transform ${
                    selected
                      ? 'border-[var(--text-primary)] scale-110 ring-1 ring-[var(--accent-brand)]'
                      : 'border-black/20 dark:border-white/30 hover:scale-105'
                  }`}
                  style={{ backgroundColor: c.value }}
                />
              );
            })}

            <button
              type="button"
              data-testid="annotation-autofade-btn"
              aria-pressed={autoFadeInk}
              title={autoFadeInk ? 'Auto-fade ink enabled (4s)' : 'Enable auto-fade ink'}
              onClick={onToggleAutoFade}
              className={`w-5 h-5 rounded-md flex items-center justify-center transition-colors border ${
                autoFadeInk
                  ? 'studio-pill-active'
                  : 'border-transparent studio-btn text-[var(--text-muted)]'
              }`}
            >
              <Sparkles className="w-3 h-3" />
            </button>
          </div>
        </>
      )}

      <div className="w-6 h-px bg-[var(--border-strong)] my-0.5 shrink-0" />

      <button
        type="button"
        data-testid="annotation-clear-btn"
        disabled={annotationCount === 0}
        onClick={onClearAnnotations}
        aria-label="Clear all stage annotations"
        title="Clear Ink"
        className="w-8 h-8 rounded-xl studio-btn text-[var(--text-muted)] hover:text-rose-500 flex items-center justify-center shrink-0 disabled:opacity-30 transition-colors"
      >
        <Eraser className="w-3.5 h-3.5" />
      </button>
    </div>
  );
};
