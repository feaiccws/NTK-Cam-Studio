import React, { useEffect, useRef, useState } from 'react';
import {
  AppWindow,
  Globe,
  Mic,
  MicOff,
  Minimize2,
  Monitor,
  MonitorOff,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  SkipForward,
  Timer,
  Volume2,
  X,
} from 'lucide-react';
import { computeCountdownSnapshot } from '../utils/smartAutoAdvance';
import {
  classifyMicSignal,
  computeWaveformBars,
  formatAudioDb,
  type MicSignalState,
  type ScreenShareInfo,
} from '../utils/stageMonitor';

interface ScreenShareOverlayIndicatorProps {
  visible: boolean;
  screenInfo: ScreenShareInfo;
  onStartOrSwitchShare: () => void;
  onStopShare: () => void;
}

export const ScreenShareOverlayIndicator: React.FC<ScreenShareOverlayIndicatorProps> = ({
  visible,
  screenInfo,
  onStartOrSwitchShare,
  onStopShare,
}) => {
  if (!visible) return null;

  const SurfaceIcon =
    screenInfo.surfaceKind === 'window'
      ? AppWindow
      : screenInfo.surfaceKind === 'browser'
        ? Globe
        : Monitor;

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="screen-share-indicator"
      data-sharing-active={String(screenInfo.active)}
      data-surface-kind={screenInfo.surfaceKind}
      className="absolute top-3 left-1/2 -translate-x-1/2 max-w-[calc(100%-24px)] sm:max-w-[480px] z-20 pointer-events-auto"
    >
      {screenInfo.active ? (
        <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-full backdrop-blur-xl bg-[#0B0C10]/72 border border-[#F59E0B]/45 text-amber-100 shadow-lg">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-2 h-2 rounded-full led-amber pulse-led shrink-0" aria-hidden="true" />
            <SurfaceIcon className="w-3.5 h-3.5 text-[#F59E0B] shrink-0" />
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="text-[11px] font-medium text-amber-200/90 shrink-0 hidden sm:inline">
                Sharing:
              </span>
              <span
                data-testid="screen-share-source-name"
                title={screenInfo.sourceName}
                className="text-[11px] font-semibold text-white truncate max-w-[160px] sm:max-w-[210px]"
              >
                {screenInfo.sourceName}
              </span>
              {screenInfo.resolutionLabel && (
                <span className="hidden md:inline text-[10px] font-mono tabular-nums text-amber-200/75 shrink-0">
                  · {screenInfo.resolutionLabel}
                </span>
              )}
              {screenInfo.hasSystemAudio && (
                <span
                  title="System audio included"
                  className="inline-flex items-center text-emerald-400 shrink-0"
                >
                  <Volume2 className="w-3 h-3" />
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={onStartOrSwitchShare}
              aria-label="Switch shared screen or window"
              title="Switch shared screen or window"
              className="h-6 px-2 rounded-full bg-white/10 hover:bg-white/20 text-[10px] font-medium text-white inline-flex items-center gap-1 transition-colors whitespace-nowrap"
            >
              <RefreshCw className="w-2.5 h-2.5" />
              <span className="hidden sm:inline">Change</span>
            </button>
            <button
              type="button"
              onClick={onStopShare}
              aria-label="Stop screen share"
              title="Stop sharing and return to slides"
              className="h-6 px-2 rounded-full bg-[#F59E0B]/25 hover:bg-[#F59E0B]/40 text-[10px] font-semibold text-amber-100 inline-flex items-center gap-1 transition-colors whitespace-nowrap"
            >
              <MonitorOff className="w-2.5 h-2.5" />
              <span>Stop</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="flex items-center justify-between gap-2.5 px-3 py-1.5 rounded-full backdrop-blur-xl bg-[#0B0C10]/78 border border-[#F59E0B]/45 text-amber-100 shadow-lg">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-2 h-2 rounded-full led-amber shrink-0" aria-hidden="true" />
            <Monitor className="w-3.5 h-3.5 text-[#F59E0B] shrink-0" />
            <span className="text-[11px] font-medium text-white truncate">
              Screen Mode · Not Sharing Yet
            </span>
          </div>

          <button
            type="button"
            onClick={onStartOrSwitchShare}
            className="h-6 px-2.5 rounded-full bg-[#6366F1] hover:bg-[#4F46E5] text-[10px] font-semibold text-white transition-colors whitespace-nowrap shrink-0"
          >
            Share Screen
          </button>
        </div>
      )}
    </div>
  );
};

interface StageMicWaveformProps {
  micActive: boolean;
  micAnalyser: AnalyserNode | null;
  audioLevel: number;
  resolvedTheme: 'light' | 'dark';
  onToggleMic: () => void;
}

const BAR_COUNT = 22;

export const StageMicWaveform: React.FC<StageMicWaveformProps> = ({
  micActive,
  micAnalyser,
  audioLevel,
  resolvedTheme,
  onToggleMic,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const prevBarsRef = useRef<number[]>(new Array<number>(BAR_COUNT).fill(0));
  const [collapsed, setCollapsed] = useState(false);
  const [signalState, setSignalState] = useState<MicSignalState>(micActive ? 'quiet' : 'off');
  const [dbReadout, setDbReadout] = useState<string>('-∞ dB');

  const signalStateRef = useRef<MicSignalState>(signalState);
  signalStateRef.current = signalState;

  useEffect(() => {
    if (!micActive) {
      prevBarsRef.current = new Array<number>(BAR_COUNT).fill(0);
      setSignalState('off');
      setDbReadout('-∞ dB');
    } else if (signalStateRef.current === 'off') {
      setSignalState('quiet');
    }
  }, [micActive]);

  // Real-time 30fps canvas waveform driven directly from Web Audio AnalyserNode
  useEffect(() => {
    if (collapsed) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const cssW = 104;
    const cssH = 24;
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);

    let cancelled = false;
    let rafId = 0;
    let lastDraw = 0;
    let lastUiSync = 0;
    const sampleBuf = micAnalyser ? new Uint8Array(micAnalyser.fftSize) : new Uint8Array(128).fill(128);

    const drawBars = (bars: number[], state: MicSignalState) => {
      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, cssW, cssH);

      const gap = 2;
      const barW = Math.max(2, (cssW - gap * (BAR_COUNT - 1)) / BAR_COUNT);
      const midY = cssH / 2;

      // Subtle center baseline
      ctx.fillStyle =
        resolvedTheme === 'dark' ? 'rgba(148, 163, 184, 0.16)' : 'rgba(100, 116, 139, 0.18)';
      ctx.fillRect(0, midY - 0.5, cssW, 1);

      for (let i = 0; i < BAR_COUNT; i++) {
        const amp = bars[i] ?? 0;
        const minH = micActive ? 3 : 2;
        const barH = Math.max(minH, amp * (cssH - 4));
        const x = i * (barW + gap);
        const y = midY - barH / 2;

        if (!micActive) {
          ctx.fillStyle =
            resolvedTheme === 'dark' ? 'rgba(148, 163, 184, 0.28)' : 'rgba(148, 163, 184, 0.55)';
        } else if (state === 'clipping' && amp > 0.72) {
          ctx.fillStyle = '#ef4444';
        } else if ((state === 'hot' || state === 'clipping') && amp > 0.55) {
          ctx.fillStyle = '#f59e0b';
        } else if (amp > 0.06) {
          ctx.fillStyle = resolvedTheme === 'dark' ? '#34d399' : '#059669';
        } else {
          ctx.fillStyle =
            resolvedTheme === 'dark' ? 'rgba(52, 211, 153, 0.35)' : 'rgba(5, 150, 105, 0.32)';
        }

        ctx.beginPath();
        ctx.roundRect(x, y, barW, barH, barW / 2);
        ctx.fill();
      }
      ctx.restore();
    };

    const tick = (now: number, force = false) => {
      if (cancelled) return;
      if (force || now - lastDraw >= 32) {
        lastDraw = now;
        if (micActive && micAnalyser) {
          micAnalyser.getByteTimeDomainData(sampleBuf);
          const metrics = computeWaveformBars(sampleBuf, BAR_COUNT, prevBarsRef.current);
          prevBarsRef.current = metrics.bars;
          const nextState = classifyMicSignal(metrics.rms, metrics.peak, true);
          drawBars(metrics.bars, nextState);

          if (now - lastUiSync >= 140) {
            lastUiSync = now;
            setSignalState(nextState);
            setDbReadout(formatAudioDb(metrics.rms));
          }
        } else {
          // Graceful decay or idle flatline
          const idleBars = prevBarsRef.current.map((v) => (v > 0.02 ? v * 0.72 : 0));
          prevBarsRef.current = idleBars;
          drawBars(idleBars, micActive ? 'quiet' : 'off');
        }
      }
      if (!cancelled && micActive && micAnalyser) {
        rafId = requestAnimationFrame((ts) => tick(ts));
      }
    };

    // Paint initial frame and kick off single loop when active
    tick(performance.now(), true);

    return () => {
      cancelled = true;
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [collapsed, micActive, micAnalyser, resolvedTheme]);

  const statusMeta: Record<
    MicSignalState,
    { label: string; dotClass: string; textClass: string }
  > = {
    off: {
      label: 'Mic Off',
      dotClass: 'bg-slate-400 dark:bg-slate-500',
      textClass: 'text-slate-500 dark:text-slate-400',
    },
    quiet: {
      label: 'Mic Live',
      dotClass: 'bg-emerald-500',
      textClass: 'text-emerald-700 dark:text-emerald-300',
    },
    capturing: {
      label: 'Capturing',
      dotClass: 'bg-emerald-500',
      textClass: 'text-emerald-700 dark:text-emerald-300',
    },
    hot: {
      label: 'Loud',
      dotClass: 'bg-amber-500',
      textClass: 'text-amber-700 dark:text-amber-300',
    },
    clipping: {
      label: 'Clipping',
      dotClass: 'bg-red-500',
      textClass: 'text-red-600 dark:text-red-400',
    },
  };

  const currentStatus = statusMeta[signalState];
  const collapsedDotClass = !micActive
    ? 'bg-slate-400 dark:bg-slate-500'
    : audioLevel >= 0.85
      ? 'bg-red-500'
      : audioLevel >= 0.55
        ? 'bg-amber-500'
        : 'bg-emerald-500';

  if (collapsed) {
    return (
      <div
        data-testid="mic-waveform-visualizer"
        data-mic-active={String(micActive)}
        data-signal-state={signalState}
        className="absolute bottom-3 left-3 z-20 pointer-events-auto"
      >
        <button
          type="button"
          onClick={() => setCollapsed(false)}
          aria-label="Expand microphone waveform visualizer"
          title="Show live microphone waveform"
          className="h-8 px-2.5 rounded-full backdrop-blur-xl bg-[#0B0C10]/70 hover:bg-[#0B0C10]/85 border border-white/15 shadow-lg inline-flex items-center gap-1.5 text-[11px] font-medium text-white transition-colors"
        >
          <span
            className={`w-2 h-2 rounded-full ${
              !micActive ? 'bg-zinc-500' : collapsedDotClass
            }`}
            aria-hidden="true"
          />
          {micActive ? (
            <Mic className="w-3.5 h-3.5 text-[#10B981]" />
          ) : (
            <MicOff className="w-3.5 h-3.5 text-zinc-400" />
          )}
          <span className="font-mono tabular-nums text-[10px]">
            {micActive ? `${Math.round(audioLevel * 100)}%` : 'MUTED'}
          </span>
        </button>
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-label={micActive ? `Microphone ${currentStatus.label}` : 'Microphone muted'}
      data-testid="mic-waveform-visualizer"
      data-mic-active={String(micActive)}
      data-signal-state={signalState}
      className="absolute bottom-3 left-3 z-20 pointer-events-auto flex items-center gap-2 px-2.5 py-1.5 rounded-full backdrop-blur-xl bg-[#0B0C10]/70 border border-white/15 text-white shadow-lg"
    >
      <button
        type="button"
        onClick={onToggleMic}
        aria-label={micActive ? 'Mute microphone' : 'Enable microphone'}
        aria-pressed={micActive}
        title={micActive ? 'Click to mute microphone' : 'Click to enable microphone'}
        className={`w-6 h-6 rounded-full flex items-center justify-center transition-colors shrink-0 ${
          micActive
            ? 'bg-[#10B981]/20 text-[#10B981] hover:bg-[#10B981]/30'
            : 'bg-white/10 text-zinc-400 hover:text-white hover:bg-white/15'
        }`}
      >
        {micActive ? <Mic className="w-3 h-3" /> : <MicOff className="w-3 h-3" />}
      </button>

      {/* Real-time live waveform canvas */}
      <canvas
        ref={canvasRef}
        data-testid="mic-waveform-canvas"
        aria-hidden="true"
        className="w-[74px] sm:w-[92px] h-[22px] block shrink-0"
      />

      <span className="hidden sm:inline font-mono tabular-nums text-[10px] text-white/80 min-w-[44px] text-right">
        {micActive ? dbReadout : 'MUTED'}
      </span>

      <button
        type="button"
        onClick={() => setCollapsed(true)}
        aria-label="Minimize microphone waveform"
        title="Minimize waveform"
        className="w-5 h-5 rounded-full text-white/50 hover:text-white hover:bg-white/15 flex items-center justify-center transition-colors shrink-0"
      >
        <Minimize2 className="w-2.5 h-2.5" />
      </button>
    </div>
  );
};

interface SmartAutoAdvanceOverlayProps {
  visible: boolean;
  durationSec: number;
  remainingMs: number;
  paused: boolean;
  nextSlideTitle: string | null;
  onTogglePause: () => void;
  onResetTimer: () => void;
  onAdvanceNow: () => void;
  onDisable: () => void;
}

export const SmartAutoAdvanceOverlay: React.FC<SmartAutoAdvanceOverlayProps> = ({
  visible,
  durationSec,
  remainingMs,
  paused,
  nextSlideTitle,
  onTogglePause,
  onResetTimer,
  onAdvanceNow,
  onDisable,
}) => {
  if (!visible) return null;

  const snap = computeCountdownSnapshot(durationSec, remainingMs);
  const isManualHold = snap.totalMs === 0;
  const radius = 12;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * snap.progress;

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="auto-advance-overlay"
      data-paused={String(paused)}
      data-manual-hold={String(isManualHold)}
      className="absolute top-2 right-2 sm:top-3 sm:right-3 z-20 pointer-events-auto max-w-[calc(100%-16px)] sm:max-w-[300px]"
    >
      <div className="relative overflow-hidden rounded-xl bg-white/95 dark:bg-[#0E1118]/92 backdrop-blur-md border border-blue-500/40 dark:border-blue-400/35 shadow-lg">
        <div className="flex items-center gap-2.5 px-2.5 py-1.5 sm:px-3 sm:py-2">
          {/* Circular Countdown Ring */}
          <div className="relative w-8 h-8 flex items-center justify-center shrink-0">
            <svg className="w-8 h-8 -rotate-90" viewBox="0 0 32 32" aria-hidden="true">
              <circle
                cx="16"
                cy="16"
                r={radius}
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                className="text-slate-200 dark:text-white/15"
              />
              {!isManualHold && (
                <circle
                  cx="16"
                  cy="16"
                  r={radius}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={dashOffset}
                  className={
                    paused
                      ? 'text-amber-500 transition-[stroke-dashoffset] duration-100'
                      : snap.remainingSecCeil <= 3
                        ? 'text-amber-500 transition-[stroke-dashoffset] duration-100'
                        : 'text-blue-600 dark:text-blue-400 transition-[stroke-dashoffset] duration-100'
                  }
                />
              )}
            </svg>
            <Timer className="w-3.5 h-3.5 absolute text-blue-600 dark:text-blue-400" />
          </div>

          {/* Countdown Readout & Next Slide Info */}
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <span
                data-testid="auto-advance-countdown"
                className="font-mono text-xs font-bold tabular-nums text-slate-900 dark:text-white"
              >
                {snap.formatted}
              </span>
              <span
                className={`text-[10px] font-semibold uppercase tracking-wide ${
                  isManualHold
                    ? 'text-slate-500 dark:text-slate-400'
                    : paused
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-blue-600 dark:text-blue-400'
                }`}
              >
                {isManualHold ? 'Hold' : paused ? 'Paused' : 'Auto-Advance'}
              </span>
            </div>
            <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate leading-tight mt-0.5">
              {nextSlideTitle ? `Next: ${nextSlideTitle}` : 'Final slide in deck'}
            </div>
          </div>

          {/* Inline Presenter Timer Controls */}
          <div className="flex items-center gap-0.5 shrink-0">
            {!isManualHold && (
              <>
                <button
                  type="button"
                  onClick={onTogglePause}
                  aria-label={paused ? 'Resume auto-advance' : 'Pause auto-advance'}
                  title={paused ? 'Resume countdown' : 'Pause countdown'}
                  className="w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-[#1B202C] dark:hover:bg-[#252B3B] text-slate-700 dark:text-slate-200 flex items-center justify-center transition-colors"
                >
                  {paused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={onResetTimer}
                  aria-label="Reset slide timer"
                  title="Restart current slide timer"
                  className="hidden sm:flex w-7 h-7 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 items-center justify-center transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              </>
            )}
            {nextSlideTitle && (
              <button
                type="button"
                onClick={onAdvanceNow}
                aria-label="Advance to next slide now"
                title="Advance now"
                className="w-7 h-7 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 flex items-center justify-center transition-colors"
              >
                <SkipForward className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={onDisable}
              aria-label="Turn off smart auto-advance"
              title="Stop auto-advance"
              className="w-7 h-7 rounded-lg text-slate-400 hover:text-red-600 dark:hover:text-red-300 hover:bg-red-500/10 flex items-center justify-center transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Smooth Bottom Progress Bar */}
        {!isManualHold && (
          <div className="h-1 w-full bg-slate-200/80 dark:bg-white/10">
            <div
              className={`h-full transition-[width] duration-100 ease-linear ${
                paused ? 'bg-amber-500' : 'bg-blue-600 dark:bg-blue-400'
              }`}
              style={{ width: `${Math.round((1 - snap.progress) * 100)}%` }}
            />
          </div>
        )}
      </div>
    </div>
  );
};

