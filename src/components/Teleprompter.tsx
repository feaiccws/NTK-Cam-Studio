import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Clock,
  EyeOff,
  FlipHorizontal2,
  GripHorizontal,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Square,
  SquareArrowOutUpRight,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { ResolvedTheme } from '../types/studio';
import type { TeleprompterTtsController } from '../hooks/useTeleprompterTts';
import { clampTeleprompterRect } from '../utils/studioEffects';
import { formatSpeechDuration, TTS_SPEED_PRESETS } from '../utils/teleprompterTts';
import {
  computeTeleprompterReadProgress,
  formatTeleprompterTimer,
  type TeleprompterScrollMetrics,
} from '../utils/teleprompterTimer';

export interface TeleprompterSettings {
  script: string;
  fontSize: number;
  scrollSpeed: number; // pixels per second
  isScrolling: boolean;
  isFloatingOpen: boolean;
  opacity: number;
  mirror?: boolean;
}

interface TeleprompterSidebarPanelProps {
  settings: TeleprompterSettings;
  tts: TeleprompterTtsController;
  scrollMetrics: TeleprompterScrollMetrics | null;
  onUpdate: (patch: Partial<TeleprompterSettings>) => void;
  onResetScroll: () => void;
}

export const TeleprompterSidebarPanel: React.FC<TeleprompterSidebarPanelProps> = ({
  settings,
  tts,
  scrollMetrics,
  onUpdate,
  onResetScroll,
}) => {
  const hasScript = settings.script.trim().length > 0;
  const readProgress = computeTeleprompterReadProgress({
    script: settings.script,
    fontSize: settings.fontSize,
    scrollSpeed: settings.scrollSpeed,
    liveMetrics: settings.isFloatingOpen ? scrollMetrics : null,
  });
  return (
    <div className="space-y-5">
      <div className="flex items-start gap-2.5 p-3 rounded-lg bg-slate-50 dark:bg-[#161920] border border-slate-200 dark:border-[#272B35]">
        <EyeOff className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
          Presenter-only notes. Your teleprompter stays visible to you and is never rendered onto the recorded video canvas.
        </p>
      </div>

      <button
        type="button"
        onClick={() => onUpdate({ isFloatingOpen: !settings.isFloatingOpen })}
        className={`w-full h-10 px-3 rounded-lg text-xs font-medium border flex items-center justify-center gap-2 transition-colors ${
          settings.isFloatingOpen
            ? 'bg-blue-50 border-blue-400 text-blue-700 hover:bg-blue-100/70 dark:bg-blue-500/15 dark:border-blue-500/50 dark:text-blue-200 dark:hover:bg-blue-500/20'
            : 'bg-blue-600 border-blue-500 text-white hover:bg-blue-500'
        }`}
      >
        <SquareArrowOutUpRight className="w-3.5 h-3.5" />
        {settings.isFloatingOpen ? 'Hide Floating Prompter' : 'Open Floating Prompter'}
      </button>

      {/* Auto-scroll playback controls */}
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() =>
              onUpdate({
                isScrolling: !settings.isScrolling,
                isFloatingOpen: true,
              })
            }
            className={`flex-1 h-9 px-3 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 border transition-colors ${
              settings.isScrolling
                ? 'bg-amber-50 border-amber-400 text-amber-800 dark:bg-amber-500/15 dark:border-amber-500/50 dark:text-amber-200'
                : 'bg-slate-100 border-slate-200 text-slate-800 hover:bg-slate-200/70 dark:bg-[#1A1D24] dark:border-[#272B35] dark:text-slate-200 dark:hover:bg-[#232733]'
            }`}
          >
            {settings.isScrolling ? (
              <>
                <Pause className="w-3.5 h-3.5" />
                Pause Scroll
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5" />
                Auto-Scroll
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onResetScroll}
            aria-label="Reset teleprompter scroll to top"
            className="h-9 px-3 rounded-lg bg-slate-100 hover:bg-slate-200/70 dark:bg-[#1A1D24] dark:hover:bg-[#232733] border border-slate-200 dark:border-[#272B35] text-xs text-slate-700 dark:text-slate-300 flex items-center gap-1.5 transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Top
          </button>

          <button
            type="button"
            data-testid="teleprompter-sidebar-mirror-btn"
            aria-pressed={Boolean(settings.mirror)}
            aria-label="Mirror teleprompter text horizontally"
            title="Mirror text horizontally for teleprompter glass"
            onClick={() => onUpdate({ mirror: !settings.mirror })}
            className={`h-9 px-2.5 rounded-lg border text-xs flex items-center gap-1.5 transition-colors ${
              settings.mirror
                ? 'bg-indigo-50 border-indigo-400 text-indigo-700 dark:bg-indigo-500/20 dark:border-indigo-400/50 dark:text-indigo-200'
                : 'bg-slate-100 hover:bg-slate-200/70 dark:bg-[#1A1D24] dark:hover:bg-[#232733] border-slate-200 dark:border-[#272B35] text-slate-700 dark:text-slate-300'
            }`}
          >
            <FlipHorizontal2 className="w-3.5 h-3.5" />
            Mirror
          </button>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label
              htmlFor="prompter-font-slider"
              className="text-[11px] text-slate-600 dark:text-slate-400"
            >
              Font size
            </label>
            <span className="text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-400">
              {settings.fontSize}px
            </span>
          </div>
          <input
            id="prompter-font-slider"
            type="range"
            min={16}
            max={40}
            step={1}
            value={settings.fontSize}
            onChange={(e) => onUpdate({ fontSize: parseInt(e.target.value, 10) })}
            className="w-full studio-slider"
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label
              htmlFor="prompter-speed-slider"
              className="text-[11px] text-slate-600 dark:text-slate-400"
            >
              Scroll speed
            </label>
            <span className="text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-400">
              {settings.scrollSpeed} px/s
            </span>
          </div>
          <input
            id="prompter-speed-slider"
            data-testid="prompter-speed-slider"
            type="range"
            min={10}
            max={110}
            step={5}
            value={settings.scrollSpeed}
            onChange={(e) => onUpdate({ scrollSpeed: parseInt(e.target.value, 10) })}
            className="w-full studio-slider"
          />
        </div>

        {/* Script Scroll Reading Timer Indicator */}
        <div
          data-testid="teleprompter-read-timer"
          data-progress-pct={readProgress.progressPct}
          data-total-sec={Math.round(readProgress.totalDurationSec)}
          data-read-sec={Math.round(readProgress.readDurationSec)}
          aria-label="Teleprompter reading progress timer"
          className="p-2.5 rounded-lg bg-slate-50 dark:bg-[#161920] border border-slate-200 dark:border-[#272B35] space-y-2"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-slate-700 dark:text-slate-300 inline-flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
              <span>Reading Progress</span>
            </span>
            <span
              data-testid="teleprompter-read-pct"
              className={`text-[11px] font-mono tabular-nums font-semibold ${
                readProgress.progressPct > 0
                  ? 'text-blue-700 dark:text-blue-300'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              {readProgress.progressPct}% read
            </span>
          </div>

          <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-[#232836] overflow-hidden">
            <div
              data-testid="teleprompter-read-bar"
              className="h-full rounded-full bg-blue-600 dark:bg-blue-400 transition-[width] duration-150"
              style={{ width: `${readProgress.progressPct}%` }}
            />
          </div>

          <div className="flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums">
            <span className="text-slate-800 dark:text-slate-200">
              <span data-testid="teleprompter-read-elapsed">
                {formatTeleprompterTimer(readProgress.readDurationSec)}
              </span>
              <span className="text-slate-400 dark:text-slate-500"> / </span>
              <span data-testid="teleprompter-read-total">
                {formatTeleprompterTimer(readProgress.totalDurationSec)}
              </span>
            </span>
            <span
              data-testid="teleprompter-read-remaining"
              className="text-slate-500 dark:text-slate-400"
            >
              {hasScript
                ? `${formatTeleprompterTimer(readProgress.remainingDurationSec)} left`
                : 'No script'}
            </span>
          </div>
        </div>
      </div>

      <div className="h-px bg-slate-200 dark:bg-[#222630]" />

      {/* Background Text-to-Speech (TTS) Pacing Rehearsal */}
      <section
        data-testid="teleprompter-tts-panel"
        data-tts-status={tts.status}
        aria-label="Teleprompter Text-to-Speech rehearsal"
        className="space-y-2.5"
      >
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300 tracking-wide inline-flex items-center gap-1.5">
            <Volume2 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
            Voice Pacing (TTS)
          </h3>
          <span
            data-testid="tts-estimated-duration"
            className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400"
          >
            {formatSpeechDuration(tts.estimatedDurationSec)} · {tts.rate.toFixed(1)}×
          </span>
        </div>

        {!tts.supported ? (
          <p className="text-[11px] text-slate-500 dark:text-slate-400 p-2.5 rounded-lg bg-slate-50 dark:bg-[#161920] border border-slate-200 dark:border-[#272B35]">
            Text-to-Speech is not supported in this browser.
          </p>
        ) : (
          <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-[#161920] border border-slate-200 dark:border-[#272B35] space-y-2.5">
            {/* Play / Pause / Stop Row */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                data-testid="tts-play-toggle"
                disabled={!hasScript}
                aria-pressed={tts.status === 'speaking'}
                onClick={tts.togglePlayPause}
                className={`flex-1 h-9 px-3 rounded-lg text-xs font-semibold border inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-40 whitespace-nowrap ${
                  tts.status === 'speaking'
                    ? 'bg-amber-50 border-amber-400 text-amber-900 hover:bg-amber-100 dark:bg-amber-500/15 dark:border-amber-500/50 dark:text-amber-200'
                    : tts.status === 'paused'
                      ? 'bg-blue-600 border-blue-600 text-white hover:bg-blue-500'
                      : 'bg-white hover:bg-slate-100 dark:bg-[#1D212B] dark:hover:bg-[#262B38] border-slate-200 dark:border-[#2E3442] text-slate-800 dark:text-slate-100'
                }`}
              >
                {tts.status === 'speaking' ? (
                  <>
                    <Pause className="w-3.5 h-3.5" />
                    Pause Voice
                  </>
                ) : tts.status === 'paused' ? (
                  <>
                    <Play className="w-3.5 h-3.5" />
                    Resume Voice
                  </>
                ) : (
                  <>
                    <Volume2 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                    Read Script Aloud
                  </>
                )}
              </button>

              {tts.status !== 'idle' && (
                <button
                  type="button"
                  data-testid="tts-stop-btn"
                  onClick={tts.stop}
                  aria-label="Stop text-to-speech playback"
                  title="Stop voice rehearsal"
                  className="h-9 px-2.5 rounded-lg bg-red-50 hover:bg-red-100 dark:bg-red-500/15 dark:hover:bg-red-500/25 border border-red-300 dark:border-red-500/40 text-xs font-medium text-red-700 dark:text-red-200 inline-flex items-center gap-1 transition-colors shrink-0"
                >
                  <Square className="w-3 h-3 fill-current" />
                  Stop
                </button>
              )}
            </div>

            {/* Active Rehearsal Progress & Spoken Line Preview */}
            {tts.status !== 'idle' && (
              <div
                data-testid="tts-status-bar"
                className="p-2 rounded-md bg-blue-50/80 dark:bg-blue-500/10 border border-blue-200 dark:border-blue-500/30 space-y-1.5"
              >
                <div className="flex items-center justify-between text-[10px] font-mono tabular-nums text-blue-800 dark:text-blue-200">
                  <span>
                    {tts.status === 'paused'
                      ? 'Paused'
                      : tts.usingVisualPacingFallback
                        ? 'Timed pacing'
                        : 'Reading aloud'}{' '}
                    · Line {tts.activeChunkIndex + 1}/{Math.max(1, tts.totalChunks)}
                  </span>
                  <span>{tts.progressPct}%</span>
                </div>
                <div className="h-1.5 rounded-full bg-blue-200/80 dark:bg-blue-950/80 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-blue-600 dark:bg-blue-400 transition-all duration-200"
                    style={{ width: `${Math.max(6, tts.progressPct)}%` }}
                  />
                </div>
                {tts.activeChunkText && (
                  <p className="text-[11px] text-slate-700 dark:text-slate-300 line-clamp-2 leading-snug">
                    “{tts.activeChunkText}”
                  </p>
                )}
              </div>
            )}

            {/* Speaking Speed Presets + Slider */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="tts-rate-slider"
                  className="text-[11px] text-slate-600 dark:text-slate-400"
                >
                  Speaking pace
                </label>
                <div className="flex items-center gap-1">
                  {TTS_SPEED_PRESETS.map((preset) => {
                    const active = Math.abs(tts.rate - preset) < 0.03;
                    return (
                      <button
                        key={preset}
                        type="button"
                        data-testid={`tts-rate-${preset}`}
                        onClick={() => tts.setRate(preset)}
                        className={`px-1.5 py-0.5 rounded text-[10px] font-mono transition-colors ${
                          active
                            ? 'bg-blue-600 text-white'
                            : 'bg-white dark:bg-[#101217] text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-[#272B35] hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        {preset.toFixed(1)}×
                      </button>
                    );
                  })}
                </div>
              </div>
              <input
                id="tts-rate-slider"
                data-testid="tts-rate-slider"
                type="range"
                min={0.6}
                max={1.8}
                step={0.1}
                value={tts.rate}
                onChange={(e) => tts.setRate(parseFloat(e.target.value))}
                className="w-full studio-slider"
              />
            </div>

            {/* Background Volume Slider */}
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="tts-volume-slider"
                  className="text-[11px] text-slate-600 dark:text-slate-400"
                >
                  Background volume
                </label>
                <span className="text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-400">
                  {Math.round(tts.volume * 100)}%
                </span>
              </div>
              <input
                id="tts-volume-slider"
                data-testid="tts-volume-slider"
                type="range"
                min={0.1}
                max={1}
                step={0.05}
                value={tts.volume}
                onChange={(e) => tts.setVolume(parseFloat(e.target.value))}
                className="w-full studio-slider"
              />
            </div>

            {/* Voice Picker (when system voices are listed) */}
            {tts.voices.length > 0 && (
              <div className="space-y-1">
                <label
                  htmlFor="tts-voice-select"
                  className="block text-[11px] text-slate-600 dark:text-slate-400"
                >
                  Voice
                </label>
                <select
                  id="tts-voice-select"
                  data-testid="tts-voice-select"
                  value={tts.selectedVoiceURI}
                  onChange={(e) => tts.setSelectedVoiceURI(e.target.value)}
                  className="w-full h-8 px-2 rounded bg-white dark:bg-[#101217] border border-slate-300 dark:border-[#272B35] text-[11px] text-slate-800 dark:text-slate-200 focus:outline-none focus:border-blue-500"
                >
                  {tts.voices.map((v) => (
                    <option key={v.voiceURI} value={v.voiceURI}>
                      {v.name} ({v.lang})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-snug">
              Reads aloud in the background so you can practice pacing. Auto-stops when recording starts.
            </p>
          </div>
        )}
      </section>

      <div className="h-px bg-slate-200 dark:bg-[#222630]" />

      {/* Script Editor */}
      <div className="space-y-1.5">
        <label
          htmlFor="speaker-notes-textarea"
          className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
        >
          Speaker Script
        </label>
        <textarea
          id="speaker-notes-textarea"
          value={settings.script}
          onChange={(e) => onUpdate({ script: e.target.value })}
          rows={10}
          placeholder="Paste or type your presentation talking points here..."
          className="w-full rounded-lg bg-white dark:bg-[#161920] border border-slate-300 dark:border-[#272B35] focus:border-blue-500 focus:outline-none p-3 text-xs text-slate-800 dark:text-slate-200 placeholder:text-slate-400 dark:placeholder:text-slate-500 leading-relaxed resize-y studio-scroll"
        />
      </div>
    </div>
  );
};

interface FloatingTeleprompterProps {
  settings: TeleprompterSettings;
  tts: TeleprompterTtsController;
  resetSignal: number;
  resolvedTheme?: ResolvedTheme;
  onUpdate: (patch: Partial<TeleprompterSettings>) => void;
  onScrollMetricsChange?: (metrics: TeleprompterScrollMetrics) => void;
  onClose: () => void;
}

export const FloatingTeleprompter: React.FC<FloatingTeleprompterProps> = ({
  settings,
  tts,
  resetSignal,
  resolvedTheme = 'dark',
  onUpdate,
  onScrollMetricsChange,
  onClose,
}) => {
  const boxRef = useRef<HTMLDivElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const onScrollMetricsChangeRef = useRef(onScrollMetricsChange);
  onScrollMetricsChangeRef.current = onScrollMetricsChange;
  const lastEmitRef = useRef<string>('');

  const emitScrollMetrics = useCallback(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const scrollTop = Math.round(el.scrollTop);
    const clientHeight = Math.round(el.clientHeight);
    const scrollHeight = Math.round(el.scrollHeight);
    const maxScroll = Math.max(0, scrollHeight - clientHeight);
    const sig = `${scrollTop}:${maxScroll}:${clientHeight}`;
    if (sig === lastEmitRef.current) return;
    lastEmitRef.current = sig;
    onScrollMetricsChangeRef.current?.({
      scrollTop,
      maxScroll,
      clientHeight,
      scrollHeight,
    });
  }, []);

  const [boxRect, setBoxRect] = useState<{ x: number; y: number; width: number; height: number }>(
    () => ({ x: 80, y: 12, width: 420, height: 196 })
  );
  const initializedRef = useRef<boolean>(false);

  const interactionRef = useRef<{
    mode: 'drag' | 'resize-se' | 'resize-e' | 'resize-s' | 'resize-sw';
    startX: number;
    startY: number;
    origRect: { x: number; y: number; width: number; height: number };
    containerW: number;
    containerH: number;
  } | null>(null);

  const getParentBounds = () => {
    const parent = boxRef.current?.parentElement;
    if (!parent) return { width: 960, height: 600 };
    const r = parent.getBoundingClientRect();
    return { width: Math.max(260, r.width), height: Math.max(200, r.height) };
  };

  // Center near top of stage on first open and keep clamped on window resize
  useEffect(() => {
    if (!settings.isFloatingOpen) return;
    const syncBounds = () => {
      const parent = getParentBounds();
      setBoxRect((prev) => {
        if (!initializedRef.current) {
          initializedRef.current = true;
          const initW = Math.min(440, Math.max(250, parent.width - 110));
          const initH = Math.min(204, Math.max(132, Math.round(parent.height * 0.34)));
          const initX = Math.max(12, Math.round((parent.width - initW) / 2));
          const initY = parent.width >= 768 ? 62 : 12;
          return clampTeleprompterRect({
            x: initX,
            y: initY,
            width: initW,
            height: initH,
            containerWidth: parent.width,
            containerHeight: parent.height,
          });
        }
        return clampTeleprompterRect({
          ...prev,
          containerWidth: parent.width,
          containerHeight: parent.height,
        });
      });
    };
    syncBounds();
    const parentEl = boxRef.current?.parentElement;
    const ro =
      parentEl && typeof ResizeObserver !== 'undefined' ? new ResizeObserver(syncBounds) : null;
    if (parentEl && ro) {
      ro.observe(parentEl);
    }
    window.addEventListener('resize', syncBounds);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', syncBounds);
    };
  }, [settings.isFloatingOpen]);

  // Reset scroll to top when requested
  useEffect(() => {
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
      lastEmitRef.current = '';
      emitScrollMetrics();
    }
  }, [emitScrollMetrics, resetSignal]);

  // Measure scroll range whenever script, font size, or floating window size changes
  useEffect(() => {
    if (!settings.isFloatingOpen) return;
    const raf = requestAnimationFrame(() => {
      emitScrollMetrics();
    });
    return () => cancelAnimationFrame(raf);
  }, [
    boxRect.height,
    boxRect.width,
    emitScrollMetrics,
    settings.fontSize,
    settings.isFloatingOpen,
    settings.script,
  ]);

  // Smooth auto-scroll via requestAnimationFrame
  useEffect(() => {
    if (!settings.isScrolling || !settings.isFloatingOpen) return;

    let rafId = 0;
    let lastTs = performance.now();
    let carry = 0;

    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - lastTs) / 1000);
      lastTs = now;
      const el = scrollContainerRef.current;
      if (el) {
        carry += settings.scrollSpeed * dt;
        const step = Math.floor(carry);
        if (step >= 1) {
          el.scrollTop += step;
          carry -= step;
          emitScrollMetrics();
        }
        if (el.scrollTop + el.clientHeight >= el.scrollHeight - 2) {
          emitScrollMetrics();
          onUpdate({ isScrolling: false });
          return;
        }
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [emitScrollMetrics, onUpdate, settings.isFloatingOpen, settings.isScrolling, settings.scrollSpeed]);

  // Gently follow TTS reading progress in floating window when manual auto-scroll is off
  useEffect(() => {
    if (
      !settings.isFloatingOpen ||
      settings.isScrolling ||
      tts.status !== 'speaking' ||
      tts.totalChunks <= 1
    ) {
      return;
    }
    const el = scrollContainerRef.current;
    if (!el) return;
    const maxScroll = Math.max(0, el.scrollHeight - el.clientHeight);
    const ratio = tts.activeChunkIndex / Math.max(1, tts.totalChunks - 1);
    el.scrollTo({ top: Math.round(maxScroll * ratio), behavior: 'smooth' });
  }, [settings.isFloatingOpen, settings.isScrolling, tts.activeChunkIndex, tts.status, tts.totalChunks]);

  if (!settings.isFloatingOpen) return null;

  const beginInteraction = (
    e: React.PointerEvent<HTMLElement>,
    mode: 'drag' | 'resize-se' | 'resize-e' | 'resize-s' | 'resize-sw'
  ) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    const parent = getParentBounds();
    interactionRef.current = {
      mode,
      startX: e.clientX,
      startY: e.clientY,
      origRect: { ...boxRect },
      containerW: parent.width,
      containerH: parent.height,
    };
  };

  const moveInteraction = (e: React.PointerEvent<HTMLElement>) => {
    const active = interactionRef.current;
    if (!active) return;
    const dx = e.clientX - active.startX;
    const dy = e.clientY - active.startY;
    const { origRect, containerW, containerH, mode } = active;

    if (mode === 'drag') {
      setBoxRect(
        clampTeleprompterRect({
          x: origRect.x + dx,
          y: origRect.y + dy,
          width: origRect.width,
          height: origRect.height,
          containerWidth: containerW,
          containerHeight: containerH,
        })
      );
      return;
    }

    if (mode === 'resize-se') {
      setBoxRect(
        clampTeleprompterRect({
          x: origRect.x,
          y: origRect.y,
          width: origRect.width + dx,
          height: origRect.height + dy,
          containerWidth: containerW,
          containerHeight: containerH,
        })
      );
    } else if (mode === 'resize-e') {
      setBoxRect(
        clampTeleprompterRect({
          x: origRect.x,
          y: origRect.y,
          width: origRect.width + dx,
          height: origRect.height,
          containerWidth: containerW,
          containerHeight: containerH,
        })
      );
    } else if (mode === 'resize-s') {
      setBoxRect(
        clampTeleprompterRect({
          x: origRect.x,
          y: origRect.y,
          width: origRect.width,
          height: origRect.height + dy,
          containerWidth: containerW,
          containerHeight: containerH,
        })
      );
    } else if (mode === 'resize-sw') {
      const nextWidth = Math.max(230, origRect.width - dx);
      const actualDelta = origRect.width - nextWidth;
      setBoxRect(
        clampTeleprompterRect({
          x: origRect.x + actualDelta,
          y: origRect.y,
          width: nextWidth,
          height: origRect.height + dy,
          containerWidth: containerW,
          containerHeight: containerH,
        })
      );
    }
  };

  const endInteraction = (e: React.PointerEvent<HTMLElement>) => {
    if (interactionRef.current) {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      interactionRef.current = null;
    }
  };

  const applySizePreset = (preset: 'sm' | 'md' | 'lg') => {
    const parent = getParentBounds();
    const dims =
      preset === 'sm'
        ? { width: 290, height: 142 }
        : preset === 'md'
          ? { width: 420, height: 204 }
          : { width: 580, height: 290 };
    setBoxRect((prev) =>
      clampTeleprompterRect({
        x: prev.x,
        y: prev.y,
        width: dims.width,
        height: dims.height,
        containerWidth: parent.width,
        containerHeight: parent.height,
      })
    );
  };

  const isLight = resolvedTheme === 'light';
  const liveReadProgress = computeTeleprompterReadProgress({
    script: settings.script,
    fontSize: settings.fontSize,
    scrollSpeed: settings.scrollSpeed,
    liveMetrics: scrollContainerRef.current
      ? {
          scrollTop: Math.round(scrollContainerRef.current.scrollTop),
          clientHeight: Math.round(scrollContainerRef.current.clientHeight),
          scrollHeight: Math.round(scrollContainerRef.current.scrollHeight),
          maxScroll: Math.max(
            0,
            Math.round(scrollContainerRef.current.scrollHeight - scrollContainerRef.current.clientHeight)
          ),
        }
      : null,
  });

  return (
    <div
      ref={boxRef}
      data-testid="floating-teleprompter"
      data-prompter-width={boxRect.width}
      data-prompter-height={boxRect.height}
      className="absolute z-30 flex flex-col rounded-2xl glass-bar overflow-hidden"
      style={{
        left: `${boxRect.x}px`,
        top: `${boxRect.y}px`,
        width: `${boxRect.width}px`,
        height: `${boxRect.height}px`,
      }}
    >
      {/* Movable Header Bar */}
      <div
        onPointerDown={(e) => beginInteraction(e, 'drag')}
        onPointerMove={moveInteraction}
        onPointerUp={endInteraction}
        onPointerCancel={endInteraction}
        className="shrink-0 flex items-center justify-between gap-1.5 px-3 py-2 border-b border-[var(--border-hairline)] cursor-grab active:cursor-grabbing select-none bg-[var(--bg-well)]/60"
      >
        <div className="flex items-center gap-2 text-xs font-semibold min-w-0 text-[var(--text-primary)]">
          <GripHorizontal className="w-4 h-4 shrink-0 text-[var(--text-muted)]" />
          <span className="truncate">Teleprompter</span>
          <span
            data-testid="floating-prompter-timer"
            className="hidden sm:inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md recessed-well font-mono text-[10px] tabular-nums text-[var(--text-muted)] shrink-0"
          >
            <Clock className="w-2.5 h-2.5 text-[var(--accent-brand)]" />
            {formatTeleprompterTimer(liveReadProgress.readDurationSec)} / {formatTeleprompterTimer(liveReadProgress.totalDurationSec)}
          </span>
        </div>

        <div
          className="flex items-center gap-1 shrink-0"
          onPointerDown={(e) => e.stopPropagation()}
        >
          {/* Quick Compact / Medium / Large Window Size Presets */}
          <div
            role="group"
            aria-label="Teleprompter window size"
            className="inline-flex items-center rounded-md p-0.5 mr-0.5 recessed-well"
          >
            {(
              [
                { id: 'sm', label: 'S', title: 'Compact teleprompter size' },
                { id: 'md', label: 'M', title: 'Medium teleprompter size' },
                { id: 'lg', label: 'L', title: 'Large teleprompter size' },
              ] as const
            ).map((sz) => (
              <button
                key={sz.id}
                type="button"
                title={sz.title}
                aria-label={sz.title}
                onClick={() => applySizePreset(sz.id)}
                className="w-5 h-5 rounded text-[10px] font-mono font-semibold text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] flex items-center justify-center transition-colors"
              >
                {sz.label}
              </button>
            ))}
          </div>

          {tts.supported && (
            <button
              type="button"
              data-testid="floating-tts-toggle"
              disabled={!settings.script.trim()}
              onClick={tts.status === 'idle' ? tts.play : tts.stop}
              aria-label={
                tts.status === 'idle'
                  ? 'Read script aloud with text-to-speech'
                  : 'Stop text-to-speech rehearsal'
              }
              title={
                tts.status === 'idle'
                  ? `Read aloud (${tts.rate.toFixed(1)}×)`
                  : 'Stop reading aloud'
              }
              className={`h-6 px-2 rounded-md text-[11px] font-semibold inline-flex items-center gap-1 transition-colors disabled:opacity-40 ${
                tts.status !== 'idle'
                  ? 'bg-[var(--signal-emerald-soft)] text-emerald-700 dark:text-emerald-300'
                  : 'recessed-well studio-btn text-[var(--text-primary)]'
              }`}
            >
              {tts.status !== 'idle' ? (
                <VolumeX className="w-3 h-3" />
              ) : (
                <Volume2 className="w-3 h-3" />
              )}
              <span className="hidden sm:inline">{tts.status !== 'idle' ? 'Stop TTS' : 'TTS'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => onUpdate({ isScrolling: !settings.isScrolling })}
            aria-label={settings.isScrolling ? 'Pause teleprompter' : 'Start teleprompter'}
            className={`h-6 px-2 rounded-md text-[11px] font-semibold inline-flex items-center gap-1 transition-colors ${
              settings.isScrolling
                ? 'bg-[var(--signal-amber-soft)] text-amber-700 dark:text-amber-300'
                : 'studio-btn-active'
            }`}
          >
            {settings.isScrolling ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
            <span className="hidden sm:inline">{settings.isScrolling ? 'Pause' : 'Scroll'}</span>
          </button>

          <button
            type="button"
            onClick={() => onUpdate({ fontSize: Math.max(14, settings.fontSize - 2) })}
            aria-label="Decrease teleprompter font size"
            className="w-6 h-6 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] flex items-center justify-center"
          >
            <Minus className="w-3 h-3" />
          </button>

          <button
            type="button"
            onClick={() => onUpdate({ fontSize: Math.min(40, settings.fontSize + 2) })}
            aria-label="Increase teleprompter font size"
            className={`w-6 h-6 rounded flex items-center justify-center ${
              isLight
                ? 'text-slate-600 hover:text-slate-950 hover:bg-slate-200/80'
                : 'text-slate-300 hover:text-white hover:bg-white/10'
            }`}
          >
            <Plus className="w-3 h-3" />
          </button>

          <button
            type="button"
            data-testid="teleprompter-mirror-btn"
            aria-pressed={Boolean(settings.mirror)}
            onClick={() => onUpdate({ mirror: !settings.mirror })}
            aria-label="Mirror teleprompter text horizontally"
            title={settings.mirror ? 'Disable teleprompter mirror' : 'Mirror text horizontally for glass rig'}
            className={`w-6 h-6 rounded-md flex items-center justify-center transition-colors ${
              settings.mirror
                ? 'studio-btn-active'
                : isLight
                  ? 'text-slate-600 hover:text-slate-950 hover:bg-slate-200/80'
                  : 'text-slate-300 hover:text-white hover:bg-white/10'
            }`}
          >
            <FlipHorizontal2 className="w-3 h-3" />
          </button>

          <button
            type="button"
            onClick={() => {
              if (scrollContainerRef.current) {
                scrollContainerRef.current.scrollTop = 0;
                lastEmitRef.current = '';
                emitScrollMetrics();
              }
            }}
            aria-label="Restart teleprompter from top"
            className={`w-6 h-6 rounded flex items-center justify-center ${
              isLight
                ? 'text-slate-600 hover:text-slate-950 hover:bg-slate-200/80'
                : 'text-slate-300 hover:text-white hover:bg-white/10'
            }`}
          >
            <RotateCcw className="w-3 h-3" />
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close floating teleprompter"
            className={`w-6 h-6 rounded flex items-center justify-center ${
              isLight
                ? 'text-slate-500 hover:text-slate-950 hover:bg-slate-200/80'
                : 'text-slate-400 hover:text-white hover:bg-white/10'
            }`}
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Thin live TTS progress strip when reading aloud */}
      {tts.status !== 'idle' && (
        <div
          aria-hidden="true"
          className={`h-1 w-full shrink-0 ${isLight ? 'bg-blue-100' : 'bg-white/10'}`}
        >
          <div
            className="h-full bg-blue-500 transition-all duration-200"
            style={{ width: `${Math.max(6, tts.progressPct)}%` }}
          />
        </div>
      )}

      {/* Reading guide + Flex-Resizable Scrollable Script Body */}
      <div className="relative flex-1 min-h-0 flex flex-col">
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-x-0 top-8 h-px ${
            isLight ? 'bg-blue-500/25' : 'bg-blue-400/25'
          }`}
        />
        <div
          ref={scrollContainerRef}
          onScroll={emitScrollMetrics}
          className="flex-1 min-h-0 overflow-y-auto px-4 py-4 studio-scroll"
        >
          <p
            data-testid="floating-prompter-script"
            data-mirrored={settings.mirror ? 'true' : 'false'}
            className={`whitespace-pre-wrap leading-relaxed font-normal ${
              isLight ? 'text-slate-900' : 'text-slate-100'
            }`}
            style={{
              fontSize: `${settings.fontSize}px`,
              transform: settings.mirror ? 'scaleX(-1)' : undefined,
            }}
          >
            {settings.script.trim() ||
              'Open the Script tab to write or paste your speaker notes.'}
          </p>
          <div className="h-20" />
        </div>
      </div>

      {/* Right-Edge Resize Handle */}
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label="Resize teleprompter width"
        onPointerDown={(e) => beginInteraction(e, 'resize-e')}
        onPointerMove={moveInteraction}
        onPointerUp={endInteraction}
        onPointerCancel={endInteraction}
        className="absolute top-9 bottom-4 right-0 w-2 cursor-ew-resize touch-none hover:bg-blue-500/25 transition-colors"
      />

      {/* Bottom-Edge Resize Handle */}
      <div
        role="separator"
        aria-orientation="horizontal"
        aria-label="Resize teleprompter height"
        onPointerDown={(e) => beginInteraction(e, 'resize-s')}
        onPointerMove={moveInteraction}
        onPointerUp={endInteraction}
        onPointerCancel={endInteraction}
        className="absolute bottom-0 left-4 right-4 h-2 cursor-ns-resize touch-none hover:bg-blue-500/25 transition-colors"
      />

      {/* Bottom-Left Corner Resize Handle */}
      <div
        onPointerDown={(e) => beginInteraction(e, 'resize-sw')}
        onPointerMove={moveInteraction}
        onPointerUp={endInteraction}
        onPointerCancel={endInteraction}
        aria-label="Resize teleprompter from bottom-left"
        className="absolute bottom-0 left-0 w-4 h-4 cursor-nesw-resize touch-none"
      />

      {/* Bottom-Right Diagonal Grip Resize Handle */}
      <button
        type="button"
        aria-label="Resize teleprompter"
        title="Drag to resize teleprompter"
        onPointerDown={(e) => beginInteraction(e, 'resize-se')}
        onPointerMove={moveInteraction}
        onPointerUp={endInteraction}
        onPointerCancel={endInteraction}
        className={`absolute bottom-0 right-0 w-5 h-5 cursor-nwse-resize touch-none flex items-end justify-end p-1 ${
          isLight
            ? 'text-slate-500 hover:text-blue-600'
            : 'text-slate-400 hover:text-blue-300'
        }`}
      >
        <svg viewBox="0 0 12 12" className="w-3 h-3" aria-hidden="true">
          <path
            d="M11 1L1 11M11 5.5L5.5 11M11 9.5L9.5 11"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </svg>
      </button>
    </div>
  );
};
