import { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Clock,
  Combine,
  Film,
  HardDrive,
  Loader2,
  Pencil,
  Play,
  Share2,
  Subtitles,
  Trash2,
  X,
} from 'lucide-react';
import type { BumperCardConfig, RecordedClip } from '../types/studio';
import { formatTimecode } from '../utils/compositorMath';
import { calculateTotalTakeBytes, formatStorageBytes } from '../utils/takesStorage';
import {
  DEFAULT_INTRO_BUMPER,
  DEFAULT_OUTRO_BUMPER,
  planStitchedTimeline,
  stitchTakesToClip,
} from '../utils/multiTakeStitcher';

interface TakesLibraryDrawerProps {
  open: boolean;
  takes: RecordedClip[];
  activeTakeId: string | null;
  deckTitle?: string;
  onClose: () => void;
  onOpenTake: (takeId: string) => void;
  onRenameTake: (takeId: string, label: string) => void;
  onDeleteTake: (takeId: string) => void;
  onQuickShareTake: (take: RecordedClip) => void;
  onAddStitchedTake: (stitchedClip: RecordedClip) => void;
}

export function TakesLibraryDrawer({
  open,
  takes,
  activeTakeId,
  deckTitle,
  onClose,
  onOpenTake,
  onRenameTake,
  onDeleteTake,
  onQuickShareTake,
  onAddStitchedTake,
}: TakesLibraryDrawerProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftLabel, setDraftLabel] = useState('');
  const [stitchOpen, setStitchOpen] = useState(false);
  const [stitchOrderIds, setStitchOrderIds] = useState<string[]>([]);
  const [introBumper, setIntroBumper] = useState<BumperCardConfig>(() => ({
    ...DEFAULT_INTRO_BUMPER,
    title: deckTitle?.trim() || DEFAULT_INTRO_BUMPER.title,
  }));
  const [outroBumper, setOutroBumper] = useState<BumperCardConfig>(() => ({
    ...DEFAULT_OUTRO_BUMPER,
  }));
  const [stitching, setStitching] = useState(false);
  const [stitchProgress, setStitchProgress] = useState(0);
  const [stitchStage, setStitchStage] = useState('');
  const [stitchError, setStitchError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !stitching) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose, stitching]);

  // Keep stitch selection synced with available takes (oldest -> newest chronological default)
  useEffect(() => {
    const validIds = new Set(takes.map((t) => t.id));
    setStitchOrderIds((prev) => {
      const kept = prev.filter((id) => validIds.has(id));
      if (kept.length > 0) return kept;
      return [...takes].reverse().map((t) => t.id);
    });
  }, [takes]);

  const totalStorageLabel = useMemo(
    () => formatStorageBytes(calculateTotalTakeBytes(takes)),
    [takes]
  );

  const selectedTakesForStitch = useMemo(() => {
    const byId = new Map(takes.map((t) => [t.id, t]));
    return stitchOrderIds
      .map((id) => byId.get(id))
      .filter((t): t is RecordedClip => Boolean(t));
  }, [takes, stitchOrderIds]);

  const stitchPlan = useMemo(
    () => planStitchedTimeline(selectedTakesForStitch, introBumper, outroBumper),
    [selectedTakesForStitch, introBumper, outroBumper]
  );

  if (!open) return null;

  const commitRename = (takeId: string) => {
    const trimmed = draftLabel.trim();
    if (trimmed) {
      onRenameTake(takeId, trimmed);
    }
    setEditingId(null);
  };

  const toggleTakeInStitch = (takeId: string) => {
    setStitchOrderIds((prev) =>
      prev.includes(takeId) ? prev.filter((id) => id !== takeId) : [...prev, takeId]
    );
  };

  const moveTakeInStitch = (takeId: string, dir: -1 | 1) => {
    setStitchOrderIds((prev) => {
      const idx = prev.indexOf(takeId);
      const nextIdx = idx + dir;
      if (idx < 0 || nextIdx < 0 || nextIdx >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(idx, 1);
      copy.splice(nextIdx, 0, moved);
      return copy;
    });
  };

  const handleRunStitch = async () => {
    if (stitching || selectedTakesForStitch.length === 0) return;
    setStitching(true);
    setStitchError(null);
    setStitchProgress(2);
    setStitchStage('Preparing stitched timeline…');
    try {
      const stitched = await stitchTakesToClip(
        selectedTakesForStitch,
        introBumper,
        outroBumper,
        (pct, label) => {
          setStitchProgress(pct);
          setStitchStage(label);
        }
      );
      onAddStitchedTake(stitched);
      setStitchOpen(false);
    } catch (err) {
      setStitchError(err instanceof Error ? err.message : 'Unable to stitch takes.');
    } finally {
      setStitching(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="takes-library-title"
      data-testid="takes-library-drawer"
      onClick={() => {
        if (!stitching) onClose();
      }}
      className="fixed inset-0 z-50 bg-slate-950/55 dark:bg-black/70 backdrop-blur-sm flex justify-end"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md h-full bg-white dark:bg-[#12151C] border-l border-slate-200 dark:border-[#242936] shadow-2xl flex flex-col"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-[#1F232D] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-600/20 border border-blue-200 dark:border-blue-500/40 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
              <Film className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2
                id="takes-library-title"
                className="font-display text-sm font-semibold text-slate-900 dark:text-white truncate"
              >
                Recording Takes ({takes.length})
              </h2>
              <div className="flex items-center gap-1.5 mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                <HardDrive className="w-3 h-3 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span data-testid="takes-storage-badge" className="truncate">
                  Persisted locally ({totalStorageLabel})
                </span>
              </div>
            </div>
          </div>
          <button
            type="button"
            disabled={stitching}
            onClick={onClose}
            aria-label="Close Recording Takes"
            className="w-8 h-8 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.06] flex items-center justify-center transition-colors shrink-0 disabled:opacity-40"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Multi-Take Stitching & Bumpers Action Strip */}
        {takes.length > 0 && (
          <div className="px-4 py-2.5 border-b border-slate-200 dark:border-[#1F232D] bg-slate-50/70 dark:bg-[#0D1016] shrink-0">
            <button
              type="button"
              data-testid="toggle-stitch-panel-btn"
              onClick={() => setStitchOpen((v) => !v)}
              className={`w-full h-9 px-3 rounded-lg border text-xs font-medium inline-flex items-center justify-between transition-colors ${
                stitchOpen
                  ? 'bg-blue-600 border-blue-600 text-white'
                  : 'bg-white dark:bg-[#171A22] border-slate-200 dark:border-[#272B35] text-slate-800 dark:text-slate-100 hover:border-blue-400 dark:hover:border-blue-500/50'
              }`}
            >
              <span className="inline-flex items-center gap-2">
                <Combine className="w-3.5 h-3.5" />
                <span>Stitch Takes &amp; Intro/Outro Bumpers</span>
              </span>
              <span className="text-[10px] font-mono opacity-85">
                {stitchOpen ? 'Hide' : 'Open'}
              </span>
            </button>

            {stitchOpen && (
              <div
                data-testid="stitch-builder-panel"
                className="mt-3 space-y-3 rounded-xl border border-slate-200 dark:border-[#252A36] bg-white dark:bg-[#141720] p-3"
              >
                {/* Intro Bumper */}
                <div className="space-y-1.5">
                  <label className="flex items-center justify-between text-[11px] font-semibold text-slate-800 dark:text-slate-100 cursor-pointer">
                    <span>Intro Title Card ({introBumper.durationSec}s)</span>
                    <input
                      type="checkbox"
                      checked={introBumper.enabled}
                      onChange={(e) =>
                        setIntroBumper((prev) => ({ ...prev, enabled: e.target.checked }))
                      }
                      className="accent-blue-600 rounded cursor-pointer"
                    />
                  </label>
                  {introBumper.enabled && (
                    <div className="grid grid-cols-2 gap-1.5">
                      <input
                        type="text"
                        value={introBumper.title}
                        onChange={(e) =>
                          setIntroBumper((prev) => ({ ...prev, title: e.target.value }))
                        }
                        placeholder="Intro heading"
                        className="h-7 px-2 rounded-md bg-slate-50 dark:bg-[#0D1016] border border-slate-200 dark:border-[#262B36] text-[11px] text-slate-900 dark:text-white"
                      />
                      <input
                        type="text"
                        value={introBumper.subtitle}
                        onChange={(e) =>
                          setIntroBumper((prev) => ({ ...prev, subtitle: e.target.value }))
                        }
                        placeholder="Subtitle"
                        className="h-7 px-2 rounded-md bg-slate-50 dark:bg-[#0D1016] border border-slate-200 dark:border-[#262B36] text-[11px] text-slate-900 dark:text-white"
                      />
                    </div>
                  )}
                </div>

                {/* Ordered Take Sequence */}
                <div className="space-y-1.5 border-t border-slate-200 dark:border-[#1F232D] pt-2">
                  <div className="flex items-center justify-between text-[10px] font-medium text-slate-500 dark:text-slate-400">
                    <span>Takes in sequence ({selectedTakesForStitch.length} selected)</span>
                    <span className="font-mono">
                      Total {formatTimecode(stitchPlan.totalDurationSec, true)}
                    </span>
                  </div>
                  <div className="space-y-1 max-h-28 overflow-y-auto studio-scroll">
                    {takes.map((t, idx) => {
                      const pos = stitchOrderIds.indexOf(t.id);
                      const included = pos >= 0;
                      const label = t.label?.trim() || `Take ${takes.length - idx}`;
                      return (
                        <div
                          key={t.id}
                          className="flex items-center justify-between gap-2 px-2 py-1 rounded-md bg-slate-50 dark:bg-[#0D1016] border border-slate-200/70 dark:border-[#1F232D] text-[11px]"
                        >
                          <label className="flex items-center gap-2 min-w-0 flex-1 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={included}
                              onChange={() => toggleTakeInStitch(t.id)}
                              className="accent-blue-600 rounded cursor-pointer"
                            />
                            <span className="truncate text-slate-800 dark:text-slate-200">
                              {included ? `#${pos + 1} · ` : ''}
                              {label}
                            </span>
                          </label>
                          {included && (
                            <div className="flex items-center gap-0.5 shrink-0">
                              <button
                                type="button"
                                disabled={pos === 0}
                                onClick={() => moveTakeInStitch(t.id, -1)}
                                aria-label={`Move ${label} earlier`}
                                className="w-5 h-5 rounded hover:bg-slate-200 dark:hover:bg-white/10 disabled:opacity-30 flex items-center justify-center"
                              >
                                <ArrowUp className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                disabled={pos === stitchOrderIds.length - 1}
                                onClick={() => moveTakeInStitch(t.id, 1)}
                                aria-label={`Move ${label} later`}
                                className="w-5 h-5 rounded hover:bg-slate-200 dark:hover:bg-white/10 disabled:opacity-30 flex items-center justify-center"
                              >
                                <ArrowDown className="w-3 h-3" />
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Outro Bumper */}
                <div className="space-y-1.5 border-t border-slate-200 dark:border-[#1F232D] pt-2">
                  <label className="flex items-center justify-between text-[11px] font-semibold text-slate-800 dark:text-slate-100 cursor-pointer">
                    <span>Outro End Card ({outroBumper.durationSec}s)</span>
                    <input
                      type="checkbox"
                      checked={outroBumper.enabled}
                      onChange={(e) =>
                        setOutroBumper((prev) => ({ ...prev, enabled: e.target.checked }))
                      }
                      className="accent-blue-600 rounded cursor-pointer"
                    />
                  </label>
                  {outroBumper.enabled && (
                    <div className="grid grid-cols-2 gap-1.5">
                      <input
                        type="text"
                        value={outroBumper.title}
                        onChange={(e) =>
                          setOutroBumper((prev) => ({ ...prev, title: e.target.value }))
                        }
                        placeholder="Outro heading"
                        className="h-7 px-2 rounded-md bg-slate-50 dark:bg-[#0D1016] border border-slate-200 dark:border-[#262B36] text-[11px] text-slate-900 dark:text-white"
                      />
                      <input
                        type="text"
                        value={outroBumper.subtitle}
                        onChange={(e) =>
                          setOutroBumper((prev) => ({ ...prev, subtitle: e.target.value }))
                        }
                        placeholder="Call to action"
                        className="h-7 px-2 rounded-md bg-slate-50 dark:bg-[#0D1016] border border-slate-200 dark:border-[#262B36] text-[11px] text-slate-900 dark:text-white"
                      />
                    </div>
                  )}
                </div>

                {stitchError && (
                  <p className="text-[11px] text-rose-600 dark:text-rose-400">{stitchError}</p>
                )}

                {stitching ? (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-300">
                      <span className="inline-flex items-center gap-1.5">
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-500" />
                        {stitchStage}
                      </span>
                      <span className="font-mono tabular-nums">{stitchProgress}%</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-slate-200 dark:bg-[#1F2430] overflow-hidden">
                      <div
                        className="h-full bg-blue-600 transition-all duration-150"
                        style={{ width: `${stitchProgress}%` }}
                      />
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    data-testid="stitch-takes-btn"
                    disabled={selectedTakesForStitch.length === 0}
                    onClick={() => void handleRunStitch()}
                    className="w-full h-9 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-45 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <Combine className="w-3.5 h-3.5" />
                    <span>Stitch into New Take</span>
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {/* Takes List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3 studio-scroll">
          {takes.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-[#2A303E] p-8 text-center space-y-2">
              <Film className="w-7 h-7 text-slate-400 dark:text-slate-500 mx-auto" />
              <p className="text-xs font-medium text-slate-700 dark:text-slate-200">
                No takes recorded yet
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                Press Start Recording in the bottom bar. Every finished take is saved locally in
                your browser (IndexedDB) so you can compare, stitch, or export even after reloading.
              </p>
            </div>
          ) : (
            takes.map((take, idx) => {
              const takeNumber = takes.length - idx;
              const title = take.label?.trim() || `Take ${takeNumber}`;
              const sizeMb = (take.blob.size / (1024 * 1024)).toFixed(2);
              const pacingScore = take.performanceSummary?.pacingScorePct ?? null;
              const captionCount = take.captions?.length ?? 0;
              const isSelected = activeTakeId === take.id;

              return (
                <div
                  key={take.id}
                  data-testid={`take-card-${take.id}`}
                  className={`rounded-xl border p-3 space-y-2.5 transition-colors ${
                    isSelected
                      ? 'bg-blue-50/60 dark:bg-blue-500/10 border-blue-400 dark:border-blue-500/50'
                      : 'bg-slate-50 dark:bg-[#171A22] border-slate-200 dark:border-[#252A36]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      {editingId === take.id ? (
                        <div className="flex items-center gap-1">
                          <input
                            type="text"
                            value={draftLabel}
                            onChange={(e) => setDraftLabel(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') commitRename(take.id);
                              if (e.key === 'Escape') setEditingId(null);
                            }}
                            maxLength={60}
                            autoFocus
                            className="flex-1 min-w-0 h-7 px-2 rounded-md bg-white dark:bg-[#0F1218] border border-blue-400 text-xs text-slate-900 dark:text-white focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => commitRename(take.id)}
                            aria-label="Save take name"
                            className="w-7 h-7 rounded-md bg-blue-600 text-white flex items-center justify-center"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                            {title}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(take.id);
                              setDraftLabel(title);
                            }}
                            aria-label={`Rename ${title}`}
                            className="w-5 h-5 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 flex items-center justify-center"
                          >
                            <Pencil className="w-3 h-3" />
                          </button>
                        </div>
                      )}
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 mt-1 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {formatTimecode(take.durationSec, true)}
                        </span>
                        <span>
                          {take.width}×{take.height}
                        </span>
                        <span>{sizeMb} MB</span>
                        <span>
                          {new Date(take.createdAt).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                    </div>

                    {pacingScore !== null && (
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-mono font-semibold shrink-0 ${
                          pacingScore >= 80
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-200'
                            : pacingScore >= 50
                              ? 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-200'
                              : 'bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-200'
                        }`}
                      >
                        Pacing {pacingScore}%
                      </span>
                    )}
                  </div>

                  {/* Quick actions */}
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        data-testid={`open-take-btn-${take.id}`}
                        onClick={() => {
                          onOpenTake(take.id);
                          onClose();
                        }}
                        className="h-8 px-3 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors"
                      >
                        <Play className="w-3 h-3" />
                        <span>Edit &amp; Export</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onQuickShareTake(take)}
                        aria-label={`Share ${title}`}
                        title="Quick Share take"
                        className="h-8 px-2.5 rounded-lg bg-white hover:bg-slate-100 dark:bg-[#12151C] dark:hover:bg-[#1E2330] border border-slate-200 dark:border-[#2A303E] text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 transition-colors"
                      >
                        <Share2 className="w-3 h-3" />
                        <span>Share</span>
                      </button>
                    </div>

                    <div className="flex items-center gap-2">
                      {captionCount > 0 && (
                        <span
                          title={`${captionCount} subtitle cues captured`}
                          className="text-[10px] font-mono text-slate-500 dark:text-slate-400 inline-flex items-center gap-1"
                        >
                          <Subtitles className="w-3 h-3" />
                          {captionCount}
                        </span>
                      )}
                      <button
                        type="button"
                        data-testid={`delete-take-btn-${take.id}`}
                        onClick={() => onDeleteTake(take.id)}
                        aria-label={`Delete ${title}`}
                        title="Delete take from local storage"
                        className="w-8 h-8 rounded-lg text-slate-500 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-500/15 flex items-center justify-center transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
