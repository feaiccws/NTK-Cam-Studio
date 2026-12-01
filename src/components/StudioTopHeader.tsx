import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  Film,
  HelpCircle,
  Keyboard,
  Layers,
  Maximize2,
  MonitorPlay,
  Radio,
  Redo2,
  Undo2,
  Users,
} from 'lucide-react';
import type {
  AspectRatio,
  LayoutMode,
  ResolvedTheme,
  ThemePreference,
  VideoResolutionPreset,
} from '../types/studio';
import type { UseCloudSyncReturn } from '../hooks/useCloudSync';
import { getCanvasDimensions } from '../utils/compositorMath';
import { RESOLUTION_PRESET_OPTIONS } from '../utils/videoExporter';
import { CloudSyncMenu } from './CloudSyncMenu';
import { PWAInstallButton } from './PWAInstallButton';
import { QuickShareMenu } from './QuickShareMenu';
import { ThemeSwitcher } from './ThemeSwitcher';

export type WorkspaceMode = 'stage' | 'slides' | 'takes';

interface StudioTopHeaderProps {
  workspaceMode: WorkspaceMode;
  onChangeWorkspaceMode: (mode: WorkspaceMode) => void;
  projectTitle: string;
  onChangeProjectTitle: (next: string) => void;
  takesCount: number;
  aspectRatio: AspectRatio;
  resolution: VideoResolutionPreset;
  layout: LayoutMode;
  backdropId: string;
  slideTitles: string[];
  scriptPreview: string;
  isRecordingOrPaused: boolean;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onChangeAspectRatio: (ratio: AspectRatio) => void;
  onChangeResolution: (res: VideoResolutionPreset) => void;
  onEnterCleanFeed: () => void;
  onOpenShortcuts: () => void;
  onOpenQuickGuide: () => void;
  cloudSync: UseCloudSyncReturn;
  onExportProjectBundle: () => void;
  onImportProjectBundle: (file: File) => Promise<string | null>;
  themePreference: ThemePreference;
  resolvedTheme: ResolvedTheme;
  systemPrefersDark: boolean;
  onChangeThemePreference: (next: ThemePreference) => void;
  isLiveBroadcast: boolean;
  liveViewerCount: number;
  liveRaisedHandsCount: number;
  onOpenLivePanel: () => void;
  onOpenJoinClass: () => void;
}

const ASPECT_OPTIONS: Array<{ id: AspectRatio; label: string; desc: string }> = [
  { id: '16:9', label: '16:9', desc: 'Widescreen' },
  { id: '9:16', label: '9:16', desc: 'Vertical' },
  { id: '1:1', label: '1:1', desc: 'Square' },
];

export const StudioTopHeader: React.FC<StudioTopHeaderProps> = ({
  workspaceMode,
  onChangeWorkspaceMode,
  projectTitle,
  onChangeProjectTitle,
  takesCount,
  aspectRatio,
  resolution,
  layout,
  backdropId,
  slideTitles,
  scriptPreview,
  isRecordingOrPaused,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onChangeAspectRatio,
  onChangeResolution,
  onEnterCleanFeed,
  onOpenShortcuts,
  onOpenQuickGuide,
  cloudSync,
  onExportProjectBundle,
  onImportProjectBundle,
  themePreference,
  resolvedTheme,
  systemPrefersDark,
  onChangeThemePreference,
  isLiveBroadcast,
  liveViewerCount,
  liveRaisedHandsCount,
  onOpenLivePanel,
  onOpenJoinClass,
}) => {
  const [formatMenuOpen, setFormatMenuOpen] = useState(false);
  const formatMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!formatMenuOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (formatMenuRef.current && !formatMenuRef.current.contains(e.target as Node)) {
        setFormatMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFormatMenuOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [formatMenuOpen]);

  const resMeta =
    RESOLUTION_PRESET_OPTIONS.find((r) => r.id === resolution) ?? RESOLUTION_PRESET_OPTIONS[2];

  return (
    <div className="shrink-0 px-2.5 sm:px-4 pt-2.5 pb-1.5 pt-safe relative z-40">
      <header
        aria-label="Studio workspace navigation"
        className="min-h-[48px] lg:h-12 w-full max-w-[1440px] mx-auto rounded-2xl glass-bar px-2.5 sm:px-3.5 py-2 lg:py-0 flex flex-wrap lg:flex-nowrap items-center justify-between gap-2"
      >
        {/* Left Zone: Aperture Logo + Editable Project Title + Cloud Sync LED Pill */}
        <div className="flex items-center gap-1.5 xl:gap-2 min-w-0">
          <div className="flex items-center gap-2 shrink-0">
            <div
              aria-hidden="true"
              className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 shadow-sm"
              style={{
                background: 'linear-gradient(135deg, var(--accent-brand), #818cf8)',
              }}
            >
              <svg viewBox="0 0 24 24" className="w-4 h-4 text-white" fill="none">
                <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="1.8" />
                <path
                  d="M12 3.5L15.8 10.2M20.5 12L13.8 15.8M12 20.5L8.2 13.8M3.5 12L10.2 8.2"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                />
                <circle cx="12" cy="12" r="2.6" fill="currentColor" />
              </svg>
            </div>
            <span className="font-display text-xs sm:text-[13px] font-bold tracking-tight text-[var(--text-primary)] whitespace-nowrap">
              <span className="sm:hidden">NTK</span>
              <span className="hidden sm:inline lg:hidden xl:inline">NTK Cam Studio</span>
              <span className="hidden lg:inline xl:hidden">NTK Studio</span>
            </span>
          </div>

          <span
            aria-hidden="true"
            className="hidden min-[1360px]:inline-block w-px h-4 bg-[var(--border-strong)] shrink-0"
          />

          <input
            type="text"
            data-testid="project-title-input"
            aria-label="Project title"
            value={projectTitle}
            onChange={(e) => onChangeProjectTitle(e.target.value)}
            maxLength={64}
            className="hidden min-[1360px]:block flex-1 min-w-[72px] max-w-[168px] w-full h-7 px-2 rounded-lg bg-transparent hover:bg-[var(--bg-hover)] focus:bg-[var(--bg-well)] border border-transparent focus:border-[var(--accent-brand-border)] text-xs font-medium text-[var(--text-primary)] truncate focus:outline-none transition-colors"
          />

          <div className="shrink-0">
            <CloudSyncMenu
              sync={cloudSync}
              align="left"
              onExportProjectBundle={onExportProjectBundle}
              onImportProjectBundle={onImportProjectBundle}
            />
          </div>
        </div>

        {/* Center Zone: 3-Mode Segmented Pill Switcher (Full-width row 2 on < lg, centered on lg+) */}
        <nav
          role="tablist"
          aria-label="Studio workspace modes"
          className="order-3 lg:order-none w-full lg:w-auto grid grid-cols-3 lg:flex items-center p-1 rounded-xl recessed-well gap-0.5 shrink-0"
        >
          <button
            type="button"
            role="tab"
            data-testid="mode-tab-stage"
            aria-selected={workspaceMode === 'stage'}
            onClick={() => onChangeWorkspaceMode('stage')}
            className={`h-7 px-2.5 sm:px-3 rounded-lg text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 transition-all whitespace-nowrap ${
              workspaceMode === 'stage'
                ? 'studio-btn-active'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            <MonitorPlay className="w-3.5 h-3.5 shrink-0" />
            <span>Stage</span>
          </button>

          <button
            type="button"
            role="tab"
            data-testid="mode-tab-slides"
            aria-selected={workspaceMode === 'slides'}
            onClick={() => onChangeWorkspaceMode('slides')}
            className={`h-7 px-2.5 sm:px-3 rounded-lg text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 transition-all whitespace-nowrap ${
              workspaceMode === 'slides'
                ? 'studio-btn-active'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Layers className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden sm:inline lg:hidden xl:inline">Slide Studio</span>
            <span className="sm:hidden lg:inline xl:hidden">Slides</span>
          </button>

          <button
            type="button"
            role="tab"
            data-testid="mode-tab-takes"
            aria-selected={workspaceMode === 'takes'}
            onClick={() => onChangeWorkspaceMode('takes')}
            className={`h-7 px-2.5 sm:px-3 rounded-lg text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 transition-all whitespace-nowrap ${
              workspaceMode === 'takes'
                ? 'studio-btn-active'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Film className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden sm:inline lg:hidden xl:inline">Takes &amp; Export</span>
            <span className="sm:hidden lg:inline xl:hidden">Takes</span>
            <span
              data-testid="header-takes-count"
              className={`px-1.5 py-0.2 rounded-full font-mono text-[10px] tabular-nums leading-4 ${
                workspaceMode === 'takes'
                  ? 'bg-white/20 text-white'
                  : takesCount > 0
                    ? 'bg-[var(--accent-brand-soft)] text-[var(--accent-brand)]'
                    : 'bg-[var(--bg-hover)] text-[var(--text-muted)]'
              }`}
            >
              {takesCount}
            </span>
          </button>
        </nav>

        {/* Right Zone: Format Badge, Quick Share, Clean Feed, Undo/Redo, Theme, Shortcuts */}
        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          {/* Clickable Aspect Ratio & Resolution Badge */}
          <div ref={formatMenuRef} className="relative hidden md:block shrink-0">
            <button
              type="button"
              data-testid="aspect-resolution-badge"
              aria-haspopup="dialog"
              aria-expanded={formatMenuOpen}
              onClick={() => setFormatMenuOpen((v) => !v)}
              title="Stage Aspect Ratio & Recording Resolution"
              className="h-8 px-2.5 rounded-lg recessed-well studio-btn font-mono text-[11px] font-semibold tabular-nums inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <span>{aspectRatio}</span>
              <span className="opacity-45">•</span>
              <span className="text-[var(--accent-brand)]">{resMeta.shortLabel}</span>
              <ChevronDown className="w-3 h-3 text-[var(--text-muted)]" />
            </button>

            {formatMenuOpen && (
              <div
                role="dialog"
                aria-label="Aspect Ratio and Resolution"
                data-testid="aspect-resolution-popover"
                className="absolute right-0 mt-2 w-72 rounded-2xl elevated-card p-3.5 z-50 space-y-3.5"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      Aspect Ratio
                    </span>
                    {isRecordingOrPaused && (
                      <span className="text-[10px] text-amber-500 font-medium">
                        Stop recording to change
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {ASPECT_OPTIONS.map((opt) => {
                      const active = aspectRatio === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          disabled={isRecordingOrPaused}
                          data-testid={`aspect-option-${opt.id}`}
                          onClick={() => onChangeAspectRatio(opt.id)}
                          className={`py-2 px-2 rounded-xl border text-center transition-colors disabled:opacity-45 ${
                            active
                              ? 'studio-pill-active font-semibold'
                              : 'recessed-well studio-btn text-[var(--text-primary)]'
                          }`}
                        >
                          <div className="font-mono text-xs font-semibold">{opt.label}</div>
                          <div className="text-[10px] text-[var(--text-muted)]">{opt.desc}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1.5 border-t border-[var(--border-hairline)] pt-3">
                  <span className="block text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Recording Resolution
                  </span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {RESOLUTION_PRESET_OPTIONS.map((opt) => {
                      const active = resolution === opt.id;
                      const dims = getCanvasDimensions(aspectRatio, opt.id);
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          disabled={isRecordingOrPaused}
                          data-testid={`resolution-option-${opt.id}`}
                          onClick={() => onChangeResolution(opt.id)}
                          className={`py-1.5 px-2 rounded-xl border text-center transition-colors disabled:opacity-45 ${
                            active
                              ? 'studio-pill-active font-semibold'
                              : 'recessed-well studio-btn text-[var(--text-primary)]'
                          }`}
                        >
                          <div className="font-mono text-xs font-semibold">{opt.shortLabel}</div>
                          <div className="font-mono text-[9px] text-[var(--text-muted)] tabular-nums">
                            {dims.width}×{dims.height}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Live Classroom Controls: Go Live / ON AIR + Join Class */}
          <button
            type="button"
            data-testid="header-go-live-btn"
            onClick={onOpenLivePanel}
            title={
              isLiveBroadcast
                ? `Live Classroom active (${liveViewerCount} students)`
                : 'Start a Live Tutoring Broadcast (zero login for students)'
            }
            className={`h-8 px-2.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1.5 transition-all shrink-0 whitespace-nowrap ${
              isLiveBroadcast
                ? 'record-hero'
                : 'bg-[#FF3B30]/15 hover:bg-[#FF3B30]/25 text-[var(--signal-rec)] border border-[#FF3B30]/35'
            }`}
          >
            {isLiveBroadcast ? (
              <>
                <span className="w-1.5 h-1.5 rounded-full bg-white pulse-led shrink-0" />
                <span className="font-mono tracking-wide">LIVE</span>
                <span className="font-mono tabular-nums opacity-95">· {liveViewerCount}</span>
                {liveRaisedHandsCount > 0 && (
                  <span
                    data-testid="header-hands-badge"
                    className="px-1.5 rounded-full bg-[var(--signal-amber)] text-zinc-950 font-mono text-[9px] font-bold"
                  >
                    ✋{liveRaisedHandsCount}
                  </span>
                )}
              </>
            ) : (
              <>
                <Radio className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">Go Live</span>
                <span className="sm:hidden">Live</span>
              </>
            )}
          </button>

          {!isLiveBroadcast && (
            <button
              type="button"
              data-testid="header-join-class-btn"
              onClick={onOpenJoinClass}
              title="Join a tutor's Live Classroom with a room code"
              className="h-8 px-2 sm:px-2.5 rounded-lg recessed-well studio-btn text-[11px] font-semibold inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap"
            >
              <Users className="w-3.5 h-3.5 text-[var(--accent-brand)] shrink-0" />
              <span className="hidden xl:inline">Join Class</span>
              <span className="xl:hidden">Join</span>
            </button>
          )}

          <PWAInstallButton />

          <QuickShareMenu
            projectTitle={projectTitle}
            deckId={cloudSync.activeDeckId}
            layout={layout}
            aspectRatio={aspectRatio}
            resolution={resolution}
            backdropId={backdropId}
            themePreference={themePreference}
            slideTitles={slideTitles}
            scriptPreview={scriptPreview}
          />

          {/* Undo / Redo */}
          <div className="hidden xl:flex items-center rounded-lg recessed-well p-0.5 shrink-0">
            <button
              type="button"
              data-testid="header-undo-btn"
              disabled={!canUndo}
              onClick={onUndo}
              aria-label="Undo studio change"
              title="Undo (Ctrl/⌘ + Z)"
              className="w-7 h-7 rounded-md studio-btn flex items-center justify-center disabled:opacity-30"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              data-testid="header-redo-btn"
              disabled={!canRedo}
              onClick={onRedo}
              aria-label="Redo studio change"
              title="Redo (Ctrl/⌘ + Shift + Z)"
              className="w-7 h-7 rounded-md studio-btn flex items-center justify-center disabled:opacity-30"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Clean Feed Toggle */}
          {workspaceMode === 'stage' && (
            <button
              type="button"
              data-testid="clean-feed-btn"
              onClick={onEnterCleanFeed}
              aria-label="Enter Clean Feed stage preview mode"
              title="Clean Feed Full-Stage Preview (F)"
              className="hidden xl:inline-flex h-8 w-8 rounded-lg recessed-well studio-btn items-center justify-center shrink-0"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
          )}

          <ThemeSwitcher
            preference={themePreference}
            resolvedTheme={resolvedTheme}
            systemPrefersDark={systemPrefersDark}
            onChangePreference={onChangeThemePreference}
          />

          {/* Quick Guide button */}
          <button
            type="button"
            onClick={onOpenQuickGuide}
            aria-label="Quick start guide"
            title="NTK Cam Studio Quick Guide"
            className="hidden 2xl:inline-flex h-8 w-8 rounded-lg recessed-well studio-btn items-center justify-center shrink-0"
          >
            <HelpCircle className="w-3.5 h-3.5 text-[var(--accent-brand)]" />
          </button>

          {/* Keyboard Shortcuts (?) */}
          <button
            type="button"
            data-testid="shortcuts-button"
            onClick={onOpenShortcuts}
            aria-label="Keyboard shortcuts"
            title="Keyboard Shortcuts (?)"
            className="hidden sm:inline-flex h-8 w-8 rounded-lg recessed-well studio-btn items-center justify-center font-mono text-xs font-bold shrink-0"
          >
            <span className="sr-only">Shortcuts</span>
            <Keyboard className="w-3.5 h-3.5 hidden" />
            <span>?</span>
          </button>
        </div>
      </header>
    </div>
  );
};
