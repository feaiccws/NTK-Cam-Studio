import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Cast,
  Check,
  Columns2,
  Hand,
  Layers,
  Mic,
  MicOff,
  Monitor,
  MonitorOff,
  Music,
  Palette,
  Pause,
  PictureInPicture2,
  Play,
  Presentation,
  RotateCcw,
  ScrollText,
  Settings2,
  ShieldCheck,
  Sliders,
  Smile,
  Sparkles,
  Square,
  Upload,
  User,
  Volume2,
  VolumeX,
  X,
  ZoomIn,
} from 'lucide-react';
import type {
  AspectRatio,
  AudioMixerConfig,
  AutoZoomConfig,
  AutoZoomMode,
  BackdropPreset,
  BgmPresetId,
  BrandWatermark,
  InstantPresetId,
  LayoutMode,
  LowerThirdConfig,
  RecordingStatus,
  StageConfig,
  StageDesignConfig,
  StageTextOverlay,
  StudioScenePreset,
  WebcamConfig,
} from '../types/studio';
import { INSTANT_POLISH_PRESETS } from '../utils/studioPresets';
import type { VirtualOutputState } from '../utils/virtualOutput';
import type { SegmentationEngineStatus } from '../utils/cameraSegmentation';
import type { TeleprompterTtsController } from '../hooks/useTeleprompterTts';
import type { TeleprompterScrollMetrics } from '../utils/teleprompterTimer';
import { formatTimecode } from '../utils/compositorMath';
import { LIVE_REACTION_EMOJIS } from '../utils/studioEffects';
import {
  audioLevelToApproxDbfs,
  BGM_PRESET_OPTIONS,
  clampBgmVolume,
  clampDuckingDb,
  clampMixerVolume,
  clampNoiseGateThresholdDb,
  DEFAULT_AUDIO_MIXER,
  formatVolumePercent,
  isNoiseGateOpen,
} from '../utils/audioMixer';
import { WebcamControls } from './WebcamControls';
import { StudioDesignPanel } from './StudioDesignPanel';
import { TeleprompterSidebarPanel, type TeleprompterSettings } from './Teleprompter';

type DockPopoverId = 'camera' | 'audio' | 'scenes' | 'prompt-settings' | 'react' | null;

interface FloatingStudioDockProps {
  // Layouts & Stage
  stageConfig: StageConfig;
  backdrops: BackdropPreset[];
  screenActive: boolean;
  onChangeStage: (patch: Partial<StageConfig>) => void;
  onStartScreenShare: () => Promise<void>;
  onStopScreenShare: () => void;

  // Camera & Devices
  webcamConfig: WebcamConfig;
  aspectRatio: AspectRatio;
  cameraActive: boolean;
  micActive: boolean;
  screenAudioActive: boolean;
  audioLevel: number;
  segmentationStatus: SegmentationEngineStatus;
  videoDevices: MediaDeviceInfo[];
  audioDevices: MediaDeviceInfo[];
  selectedVideoId: string;
  selectedAudioId: string;
  onChangeWebcam: (patch: Partial<WebcamConfig>) => void;
  onToggleCamera: () => void;
  onToggleMic: () => void;
  onSelectVideoDevice: (id: string) => void;
  onSelectAudioDevice: (id: string) => void;

  // Audio Mixer + Auto-Norm + Hardware Noise Gate + BGM Auto-Ducking
  audioMixer: AudioMixerConfig;
  audioNormalizationEnabled: boolean;
  audioTargetPeakDbfs: number;
  normalizationGainDb: number;
  customBgmName: string | null;
  onChangeAudioMixer: (patch: Partial<AudioMixerConfig>) => void;
  onToggleAudioNormalization: () => void;
  onCycleTargetPeak: () => void;
  onSelectCustomBgm: (file: File | null) => void;

  // Scenes, Lower-Third, Overlays, Watermark
  stageDesign: StageDesignConfig;
  scenes: StudioScenePreset[];
  activeSceneId: string | null;
  onApplyScene: (id: string) => void;
  onSaveNewScene: (name: string) => void;
  onUpdateScene: (id: string) => void;
  onDeleteScene: (id: string) => void;
  onUpdateLowerThird: (patch: Partial<LowerThirdConfig>) => void;
  onAddTextOverlay: (style: StageTextOverlay['style']) => void;
  onUpdateTextOverlay: (id: string, patch: Partial<StageTextOverlay>) => void;
  onDeleteTextOverlay: (id: string) => void;
  onUpdateWatermark: (patch: Partial<BrandWatermark>) => void;

  // Teleprompter & TTS
  teleprompter: TeleprompterSettings;
  tts: TeleprompterTtsController;
  teleprompterScrollMetrics: TeleprompterScrollMetrics | null;
  onUpdateTeleprompter: (patch: Partial<TeleprompterSettings>) => void;
  onResetTeleprompterScroll: () => void;

  // Reactions & Snapshot
  handRaised: boolean;
  onTriggerReaction: (emoji: string) => void;
  onToggleHandRaised: () => void;
  onTakeSnapshot: () => void;

  // Instant-Polish Presets, Smart Auto-Zoom, Preview/Program Staging & Virtual Output
  activeInstantPresetId?: InstantPresetId | null;
  onApplyInstantPreset?: (id: InstantPresetId) => void;
  autoZoomConfig?: AutoZoomConfig;
  liveZoomActive?: boolean;
  onChangeAutoZoom?: (patch: Partial<AutoZoomConfig>) => void;
  onResetStageZoom?: () => void;
  stagingModeEnabled?: boolean;
  onToggleStagingMode?: () => void;
  virtualOutputState?: VirtualOutputState;
  virtualOutputReadout?: string;
  onToggleVirtualOutput?: () => void;

  // Recording Engine
  recordingStatus: RecordingStatus;
  elapsedSec: number;
  onStartRecording: () => void;
  onCancelCountdown: () => void;
  onPauseRecording: () => void;
  onResumeRecording: () => void;
  onStopRecording: () => void;
}

const LAYOUT_OPTIONS: Array<{
  id: LayoutMode;
  label: string;
  keycap: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { id: 'pip', label: 'Picture-in-Picture', keycap: '1', icon: PictureInPicture2 },
  { id: 'side-by-side', label: 'Split View', keycap: '2', icon: Columns2 },
  { id: 'screen-only', label: 'Slides Only', keycap: '3', icon: Monitor },
  { id: 'camera-only', label: 'Camera Only', keycap: '4', icon: User },
];

export const FloatingStudioDock: React.FC<FloatingStudioDockProps> = ({
  stageConfig,
  backdrops,
  screenActive,
  onChangeStage,
  onStartScreenShare,
  onStopScreenShare,
  webcamConfig,
  aspectRatio,
  cameraActive,
  micActive,
  screenAudioActive,
  audioLevel,
  segmentationStatus,
  videoDevices,
  audioDevices,
  selectedVideoId,
  selectedAudioId,
  onChangeWebcam,
  onToggleCamera,
  onToggleMic,
  onSelectVideoDevice,
  onSelectAudioDevice,
  audioMixer,
  audioNormalizationEnabled,
  audioTargetPeakDbfs,
  normalizationGainDb,
  customBgmName,
  onChangeAudioMixer,
  onToggleAudioNormalization,
  onCycleTargetPeak,
  onSelectCustomBgm,
  stageDesign,
  scenes,
  activeSceneId,
  onApplyScene,
  onSaveNewScene,
  onUpdateScene,
  onDeleteScene,
  onUpdateLowerThird,
  onAddTextOverlay,
  onUpdateTextOverlay,
  onDeleteTextOverlay,
  onUpdateWatermark,
  teleprompter,
  tts,
  teleprompterScrollMetrics,
  onUpdateTeleprompter,
  onResetTeleprompterScroll,
  handRaised,
  onTriggerReaction,
  onToggleHandRaised,
  onTakeSnapshot,
  activeInstantPresetId = null,
  onApplyInstantPreset,
  autoZoomConfig,
  liveZoomActive = false,
  onChangeAutoZoom,
  onResetStageZoom,
  stagingModeEnabled = false,
  onToggleStagingMode,
  virtualOutputState = 'standby',
  virtualOutputReadout = '1920×1080 · 30fps · READY',
  onToggleVirtualOutput,
  recordingStatus,
  elapsedSec,
  onStartRecording,
  onCancelCountdown,
  onPauseRecording,
  onResumeRecording,
  onStopRecording,
}) => {
  const [openPopover, setOpenPopover] = useState<DockPopoverId>(null);
  const [snapDone, setSnapDone] = useState(false);
  const dockRef = useRef<HTMLDivElement | null>(null);
  const bgmInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!openPopover) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (dockRef.current && !dockRef.current.contains(e.target as Node)) {
        setOpenPopover(null);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenPopover(null);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [openPopover]);

  const togglePopover = (id: Exclude<DockPopoverId, null>) => {
    setOpenPopover((cur) => (cur === id ? null : id));
  };

  const liveMicDbfs = micActive ? audioLevelToApproxDbfs(audioLevel) : -60;
  const gateOpen = isNoiseGateOpen({
    levelDbfs: liveMicDbfs,
    enabled: audioMixer.micNoiseGateEnabled,
    thresholdDb: audioMixer.micNoiseGateThresholdDb,
  });
  const liveLevelPct = Math.max(0, Math.min(100, ((liveMicDbfs + 60) / 60) * 100));
  const gateThresholdPct = Math.max(
    0,
    Math.min(100, ((audioMixer.micNoiseGateThresholdDb + 60) / 60) * 100)
  );

  const isRecordingOrPaused = recordingStatus === 'recording' || recordingStatus === 'paused';

  return (
    <div
      ref={dockRef}
      className="hidden lg:flex justify-center shrink-0 pb-3 pt-1 px-4 relative z-30"
    >
      {/* Popover Hosting Layer (anchored above dock) */}
      {openPopover === 'camera' && (
        <div
          role="dialog"
          aria-label="Camera settings"
          data-testid="dock-camera-popover"
          className="absolute bottom-[74px] left-1/2 -translate-x-1/2 w-[380px] max-h-[70vh] rounded-2xl elevated-card flex flex-col overflow-hidden z-40"
        >
          <div className="px-4 py-3 border-b border-[var(--border-hairline)] flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2">
              <Camera className="w-4 h-4 text-[var(--accent-brand)]" />
              <span className="font-display text-xs font-bold text-[var(--text-primary)]">
                Camera &amp; Framing
              </span>
            </div>
            <button
              type="button"
              onClick={() => setOpenPopover(null)}
              aria-label="Close Camera popover"
              className="w-7 h-7 rounded-lg studio-btn text-[var(--text-muted)] flex items-center justify-center"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="p-4 overflow-y-auto studio-scroll">
            <WebcamControls
              webcamConfig={webcamConfig}
              aspectRatio={aspectRatio}
              cameraActive={cameraActive}
              micActive={micActive}
              audioLevel={audioLevel}
              segmentationStatus={segmentationStatus}
              videoDevices={videoDevices}
              audioDevices={audioDevices}
              selectedVideoId={selectedVideoId}
              selectedAudioId={selectedAudioId}
              onChangeWebcam={onChangeWebcam}
              onToggleCamera={onToggleCamera}
              onToggleMic={onToggleMic}
              onSelectVideoDevice={onSelectVideoDevice}
              onSelectAudioDevice={onSelectAudioDevice}
            />
          </div>
        </div>
      )}

      {openPopover === 'audio' && (
        <div
          role="dialog"
          aria-label="Studio Audio Mixer"
          data-testid="dock-audio-popover"
          className="absolute bottom-[74px] left-1/2 -translate-x-1/2 w-[392px] max-h-[72vh] rounded-2xl elevated-card flex flex-col overflow-hidden z-40"
        >
          <div className="px-4 py-3 border-b border-[var(--border-hairline)] flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2">
              <Sliders className="w-4 h-4 text-[var(--accent-brand)]" />
              <span className="font-display text-xs font-bold text-[var(--text-primary)]">
                Studio Audio Console
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  onChangeAudioMixer({ ...DEFAULT_AUDIO_MIXER });
                  onSelectCustomBgm(null);
                }}
                className="h-7 px-2 rounded-lg studio-btn text-[11px] font-medium text-[var(--text-muted)] inline-flex items-center gap-1"
              >
                <RotateCcw className="w-3 h-3" />
                Reset
              </button>
              <button
                type="button"
                onClick={() => setOpenPopover(null)}
                aria-label="Close Audio popover"
                className="w-7 h-7 rounded-lg studio-btn text-[var(--text-muted)] flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="p-4 space-y-3.5 overflow-y-auto studio-scroll">
            {/* Auto-Normalization & Hardware Mic Quick Bar */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={onToggleMic}
                className={`h-9 px-3 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors ${
                  micActive
                    ? 'bg-[var(--signal-emerald-soft)] border-emerald-500/35 text-emerald-700 dark:text-emerald-300'
                    : 'recessed-well studio-btn text-[var(--text-muted)]'
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full ${micActive ? 'led-emerald' : 'bg-slate-400'}`}
                />
                {micActive ? 'Mic Active' : 'Enable Mic'}
              </button>

              <div className="flex items-center rounded-xl recessed-well p-0.5">
                <button
                  type="button"
                  data-testid="audio-normalization-toggle"
                  aria-pressed={audioNormalizationEnabled}
                  onClick={onToggleAudioNormalization}
                  className={`flex-1 h-8 px-2 rounded-lg text-[11px] font-semibold inline-flex items-center justify-center gap-1 transition-colors ${
                    audioNormalizationEnabled
                      ? 'studio-pill-active'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Sparkles className="w-3 h-3" />
                  <span>Auto-Norm</span>
                </button>
                <button
                  type="button"
                  data-testid="audio-target-peak-btn"
                  onClick={onCycleTargetPeak}
                  title="Cycle target peak normalization level"
                  className="h-8 px-2 rounded-lg font-mono text-[10px] font-semibold tabular-nums text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                >
                  {audioTargetPeakDbfs} dB
                </button>
              </div>
            </div>

            {audioNormalizationEnabled && Math.abs(normalizationGainDb) >= 0.5 && (
              <div className="px-2.5 py-1.5 rounded-lg bg-[var(--signal-emerald-soft)] text-[10px] font-mono tabular-nums text-emerald-700 dark:text-emerald-300 flex items-center justify-between">
                <span>Live Auto-Level Gain</span>
                <span>
                  {normalizationGainDb > 0 ? `+${normalizationGainDb.toFixed(1)}` : normalizationGainDb.toFixed(1)} dB
                </span>
              </div>
            )}

            {/* Microphone Channel */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5">
                  <Mic className="w-3.5 h-3.5 text-emerald-500" />
                  Microphone
                </span>
                <div className="flex items-center gap-2">
                  <span
                    data-testid="mixer-mic-value"
                    className="font-mono text-[11px] font-semibold tabular-nums text-[var(--text-muted)]"
                  >
                    {formatVolumePercent(audioMixer.micVolume, audioMixer.micMuted)}
                  </span>
                  <button
                    type="button"
                    data-testid="mixer-mic-mute-btn"
                    aria-pressed={audioMixer.micMuted}
                    onClick={() => onChangeAudioMixer({ micMuted: !audioMixer.micMuted })}
                    className={`w-7 h-7 rounded-lg border flex items-center justify-center ${
                      audioMixer.micMuted
                        ? 'bg-rose-500/15 border-rose-500/40 text-rose-500'
                        : 'recessed-well studio-btn text-[var(--text-muted)]'
                    }`}
                  >
                    {audioMixer.micMuted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>
              <input
                type="range"
                data-testid="mixer-mic-slider"
                aria-label="Microphone mix volume"
                min={0}
                max={1.5}
                step={0.05}
                value={audioMixer.micVolume}
                onChange={(e) =>
                  onChangeAudioMixer({
                    micVolume: clampMixerVolume(parseFloat(e.target.value)),
                    micMuted: false,
                  })
                }
                className="w-full studio-slider"
              />
            </div>

            {/* Hardware Noise Gate & 85 Hz Noise Suppression Card */}
            <div className="rounded-xl recessed-well p-3 space-y-3">
              <label className="flex items-center justify-between gap-2 cursor-pointer">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                    <ShieldCheck className="w-3.5 h-3.5 text-[var(--accent-brand)] shrink-0" />
                    <span>85 Hz Noise Suppression</span>
                  </div>
                  <p className="text-[10px] text-[var(--text-muted)] mt-0.5">
                    Hardware suppression + low-cut desk rumble filter
                  </p>
                </div>
                <input
                  type="checkbox"
                  data-testid="mixer-noise-suppression-toggle"
                  checked={audioMixer.micNoiseSuppressionEnabled}
                  onChange={(e) =>
                    onChangeAudioMixer({ micNoiseSuppressionEnabled: e.target.checked })
                  }
                  className="accent-indigo-600 dark:accent-indigo-500 w-4 h-4 cursor-pointer shrink-0"
                />
              </label>

              <div className="border-t border-[var(--border-hairline)] pt-2.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)] cursor-pointer">
                    <input
                      type="checkbox"
                      data-testid="mixer-noise-gate-toggle"
                      checked={audioMixer.micNoiseGateEnabled}
                      onChange={(e) =>
                        onChangeAudioMixer({ micNoiseGateEnabled: e.target.checked })
                      }
                      className="accent-indigo-600 dark:accent-indigo-500 w-4 h-4 cursor-pointer"
                    />
                    <span>Hardware Noise Gate</span>
                  </label>

                  <span
                    data-testid="mixer-noise-gate-status"
                    className={`px-2 py-0.5 rounded-full font-mono text-[9px] font-bold uppercase tracking-wider inline-flex items-center gap-1.5 ${
                      !audioMixer.micNoiseGateEnabled
                        ? 'bg-[var(--bg-hover)] text-[var(--text-muted)]'
                        : !micActive
                          ? 'bg-[var(--bg-hover)] text-[var(--text-muted)]'
                          : gateOpen
                            ? 'bg-[var(--signal-emerald-soft)] text-emerald-700 dark:text-emerald-300'
                            : 'bg-[var(--signal-amber-soft)] text-amber-700 dark:text-amber-300'
                    }`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        !audioMixer.micNoiseGateEnabled || !micActive
                          ? 'bg-slate-400'
                          : gateOpen
                            ? 'led-emerald'
                            : 'led-amber'
                      }`}
                    />
                    {!audioMixer.micNoiseGateEnabled
                      ? 'BYPASS'
                      : !micActive
                        ? 'MIC OFF'
                        : gateOpen
                          ? 'OPEN'
                          : 'GATED'}
                  </span>
                </div>

                {/* Hardware dBFS Meter Bar with Threshold Marker */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between font-mono text-[10px] tabular-nums text-[var(--text-muted)]">
                    <span>-60 dBFS</span>
                    <span
                      data-testid="mixer-noise-gate-value"
                      className="font-semibold text-[var(--text-primary)]"
                    >
                      Threshold: {audioMixer.micNoiseGateThresholdDb} dBFS
                    </span>
                    <span>-20 dBFS</span>
                  </div>
                  <div
                    aria-hidden="true"
                    className="relative h-2.5 rounded-full bg-black/25 dark:bg-black/50 overflow-hidden border border-[var(--border-hairline)]"
                  >
                    <div
                      className={`h-full transition-all duration-75 ${
                        gateOpen ? 'bg-emerald-500' : 'bg-amber-500'
                      }`}
                      style={{ width: `${liveLevelPct}%` }}
                    />
                    <div
                      className="absolute top-0 bottom-0 w-0.5 bg-white shadow-[0_0_6px_rgba(255,255,255,0.8)]"
                      style={{ left: `${gateThresholdPct}%` }}
                    />
                  </div>
                  <input
                    type="range"
                    data-testid="mixer-noise-gate-threshold"
                    aria-label="Noise gate threshold in decibels"
                    min={-60}
                    max={-20}
                    step={2}
                    value={audioMixer.micNoiseGateThresholdDb}
                    onChange={(e) =>
                      onChangeAudioMixer({
                        micNoiseGateEnabled: true,
                        micNoiseGateThresholdDb: clampNoiseGateThresholdDb(
                          parseInt(e.target.value, 10)
                        ),
                      })
                    }
                    className="w-full studio-slider"
                  />
                </div>
              </div>
            </div>

            {/* Screen / System Audio */}
            <div className="space-y-2 border-t border-[var(--border-hairline)] pt-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5">
                  <Monitor className="w-3.5 h-3.5 text-[var(--accent-brand)]" />
                  System / Screen Audio
                  {!screenAudioActive && (
                    <span className="text-[10px] font-normal text-[var(--text-muted)]">(Idle)</span>
                  )}
                </span>
                <div className="flex items-center gap-2">
                  <span
                    data-testid="mixer-screen-value"
                    className="font-mono text-[11px] font-semibold tabular-nums text-[var(--text-muted)]"
                  >
                    {formatVolumePercent(audioMixer.screenAudioVolume, audioMixer.screenAudioMuted)}
                  </span>
                  <button
                    type="button"
                    data-testid="mixer-screen-mute-btn"
                    aria-pressed={audioMixer.screenAudioMuted}
                    onClick={() =>
                      onChangeAudioMixer({ screenAudioMuted: !audioMixer.screenAudioMuted })
                    }
                    className={`w-7 h-7 rounded-lg border flex items-center justify-center ${
                      audioMixer.screenAudioMuted
                        ? 'bg-rose-500/15 border-rose-500/40 text-rose-500'
                        : 'recessed-well studio-btn text-[var(--text-muted)]'
                    }`}
                  >
                    {audioMixer.screenAudioMuted ? (
                      <VolumeX className="w-3.5 h-3.5" />
                    ) : (
                      <Volume2 className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              </div>
              <input
                type="range"
                data-testid="mixer-screen-slider"
                aria-label="Screen and system audio mix volume"
                min={0}
                max={1.5}
                step={0.05}
                value={audioMixer.screenAudioVolume}
                onChange={(e) =>
                  onChangeAudioMixer({
                    screenAudioVolume: clampMixerVolume(parseFloat(e.target.value)),
                    screenAudioMuted: false,
                  })
                }
                className="w-full studio-slider"
              />
            </div>

            {/* Background Music + Amber Auto-Ducking */}
            <div className="space-y-2.5 border-t border-[var(--border-hairline)] pt-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <Music className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                  <span className="text-xs font-semibold text-[var(--text-primary)] truncate">
                    Background Music
                  </span>
                  {audioMixer.bgmPreset !== 'none' && audioMixer.bgmAutoDuckEnabled && (
                    <span className="px-1.5 py-0.5 rounded-full bg-[var(--signal-amber-soft)] text-amber-700 dark:text-amber-300 font-mono text-[9px] font-bold uppercase shrink-0">
                      Auto-Duck
                    </span>
                  )}
                </div>
                <select
                  data-testid="mixer-bgm-preset"
                  aria-label="Background music preset"
                  value={audioMixer.bgmPreset}
                  onChange={(e) => onChangeAudioMixer({ bgmPreset: e.target.value as BgmPresetId })}
                  className="h-7 px-2 rounded-lg recessed-well text-[11px] font-medium text-[var(--text-primary)] focus:outline-none"
                >
                  {BGM_PRESET_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              {audioMixer.bgmPreset === 'custom' && (
                <div className="flex items-center justify-between gap-2 rounded-xl recessed-well px-2.5 py-2">
                  <input
                    ref={bgmInputRef}
                    type="file"
                    accept="audio/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0] ?? null;
                      if (f) onSelectCustomBgm(f);
                      e.target.value = '';
                    }}
                  />
                  <span className="text-[11px] text-[var(--text-muted)] truncate">
                    {customBgmName || 'Choose custom MP3/WAV track…'}
                  </span>
                  <button
                    type="button"
                    onClick={() => bgmInputRef.current?.click()}
                    className="h-7 px-2.5 rounded-lg studio-btn-active text-[11px] font-semibold inline-flex items-center gap-1 shrink-0"
                  >
                    <Upload className="w-3 h-3" />
                    Upload
                  </button>
                </div>
              )}

              {audioMixer.bgmPreset !== 'none' && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] text-[var(--text-muted)]">Music bed level</span>
                    <span className="font-mono text-[11px] tabular-nums text-[var(--text-primary)]">
                      {formatVolumePercent(audioMixer.bgmVolume, audioMixer.bgmMuted)}
                    </span>
                  </div>
                  <input
                    type="range"
                    data-testid="mixer-bgm-slider"
                    min={0}
                    max={1}
                    step={0.02}
                    value={audioMixer.bgmVolume}
                    onChange={(e) =>
                      onChangeAudioMixer({
                        bgmVolume: clampBgmVolume(parseFloat(e.target.value)),
                        bgmMuted: false,
                      })
                    }
                    className="w-full studio-slider"
                  />

                  <div className="rounded-xl recessed-well p-2.5 space-y-1.5">
                    <label className="flex items-center justify-between text-[11px] font-semibold text-[var(--text-primary)] cursor-pointer">
                      <span>Auto-Duck music while speaking</span>
                      <input
                        type="checkbox"
                        data-testid="mixer-bgm-duck-toggle"
                        checked={audioMixer.bgmAutoDuckEnabled}
                        onChange={(e) =>
                          onChangeAudioMixer({ bgmAutoDuckEnabled: e.target.checked })
                        }
                        className="accent-amber-500 w-4 h-4 cursor-pointer"
                      />
                    </label>
                    {audioMixer.bgmAutoDuckEnabled && (
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[10px] font-mono tabular-nums text-[var(--text-muted)]">
                          <span>Ducking depth</span>
                          <span>{audioMixer.bgmDuckingDb} dB</span>
                        </div>
                        <input
                          type="range"
                          min={-24}
                          max={-4}
                          step={2}
                          value={audioMixer.bgmDuckingDb}
                          onChange={(e) =>
                            onChangeAudioMixer({
                              bgmDuckingDb: clampDuckingDb(parseInt(e.target.value, 10)),
                            })
                          }
                          className="w-full studio-slider"
                        />
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {openPopover === 'scenes' && (
        <div
          role="dialog"
          aria-label="Scenes, Backdrops, and Overlays"
          data-testid="dock-scenes-popover"
          className="absolute bottom-[74px] left-1/2 -translate-x-1/2 w-[392px] max-h-[72vh] rounded-2xl elevated-card flex flex-col overflow-hidden z-40"
        >
          <div className="px-4 py-3 border-b border-[var(--border-hairline)] flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2">
              <Palette className="w-4 h-4 text-[var(--accent-brand)]" />
              <span className="font-display text-xs font-bold text-[var(--text-primary)]">
                Scenes, Backdrops &amp; Stage
              </span>
            </div>
            <button
              type="button"
              onClick={() => setOpenPopover(null)}
              aria-label="Close Scenes popover"
              className="w-7 h-7 rounded-lg studio-btn text-[var(--text-muted)] flex items-center justify-center"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-4 space-y-4 overflow-y-auto studio-scroll">
            {/* Instant-Polish Presets (Novice-Friendly Labels + Pro Technical Readouts) */}
            {onApplyInstantPreset && (
              <section className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Instant-Polish Presets
                  </span>
                  <span className="font-mono text-[9.5px] text-[var(--text-muted)]">
                    1-Click Setup
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {INSTANT_POLISH_PRESETS.map((preset) => {
                    const active = activeInstantPresetId === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        data-testid={`instant-preset-${preset.id}`}
                        onClick={() => onApplyInstantPreset(preset.id)}
                        className={`p-2.5 rounded-xl border text-left transition-all space-y-1 ${
                          active
                            ? 'studio-pill-active'
                            : 'recessed-well studio-btn text-[var(--text-primary)]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-xs font-bold truncate">{preset.name}</span>
                          {active && <Check className="w-3 h-3 shrink-0" />}
                        </div>
                        <p className="text-[10px] leading-snug text-[var(--text-muted)] line-clamp-2">
                          {preset.summary}
                        </p>
                        <div className="font-mono text-[9px] text-[var(--accent-brand)] truncate">
                          {preset.techReadout}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Smart Auto-Zoom + Preview/Program Staging + Virtual Output */}
            {(onChangeAutoZoom || onToggleStagingMode || onToggleVirtualOutput) && (
              <section className="space-y-2.5 border-t border-[var(--border-hairline)] pt-3.5">
                {onChangeAutoZoom && autoZoomConfig && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                        <ZoomIn className="w-3 h-3 text-[var(--accent-brand)]" />
                        Smart Auto-Zoom
                      </span>
                      {liveZoomActive && onResetStageZoom ? (
                        <button
                          type="button"
                          onClick={onResetStageZoom}
                          className="text-[10px] font-semibold text-[var(--accent-brand)] hover:underline inline-flex items-center gap-1"
                        >
                          <RotateCcw className="w-2.5 h-2.5" />
                          Reset Framing
                        </button>
                      ) : (
                        <span className="font-mono text-[9.5px] text-[var(--text-muted)]">
                          {autoZoomConfig.mode === 'off'
                            ? '1.0× Fixed'
                            : autoZoomConfig.mode === 'subtle'
                              ? '1.35× Click Focus'
                              : '1.72× Dynamic'}
                        </span>
                      )}
                    </div>
                    <div className="grid grid-cols-3 gap-1 p-1 rounded-xl recessed-well">
                      {(
                        [
                          { id: 'off', label: 'Off' },
                          { id: 'subtle', label: 'Subtle 1.35×' },
                          { id: 'dynamic', label: 'Dynamic 1.7×' },
                        ] as Array<{ id: AutoZoomMode; label: string }>
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          data-testid={`auto-zoom-mode-${opt.id}`}
                          aria-pressed={autoZoomConfig.mode === opt.id}
                          onClick={() => onChangeAutoZoom({ mode: opt.id })}
                          className={`h-7 rounded-lg text-[10.5px] font-semibold transition-colors ${
                            autoZoomConfig.mode === opt.id
                              ? 'studio-btn-active'
                              : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                    {autoZoomConfig.mode !== 'off' && (
                      <p className="text-[10px] text-[var(--text-muted)]">
                        Click anywhere on the slide or screen to smoothly zoom in. Keyframes are
                        saved automatically while recording.
                      </p>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-1.5 pt-0.5">
                  {onToggleStagingMode && (
                    <button
                      type="button"
                      data-testid="toggle-preview-staging-btn"
                      aria-pressed={stagingModeEnabled}
                      onClick={onToggleStagingMode}
                      className={`p-2.5 rounded-xl border text-left transition-colors space-y-0.5 ${
                        stagingModeEnabled
                          ? 'bg-[var(--signal-amber-soft)] border-amber-500/40 text-amber-700 dark:text-amber-300'
                          : 'recessed-well studio-btn text-[var(--text-primary)]'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 text-[11px] font-bold">
                        <Layers className="w-3.5 h-3.5 shrink-0" />
                        <span>Preview / Program</span>
                      </div>
                      <p className="text-[9.5px] text-[var(--text-muted)] leading-snug">
                        {stagingModeEnabled
                          ? 'Staging active · Push Live to cut'
                          : 'Stage next slide off-air first'}
                      </p>
                    </button>
                  )}

                  {onToggleVirtualOutput && (
                    <button
                      type="button"
                      data-testid="toggle-virtual-output-btn"
                      aria-pressed={virtualOutputState !== 'standby'}
                      onClick={onToggleVirtualOutput}
                      className={`p-2.5 rounded-xl border text-left transition-colors space-y-0.5 ${
                        virtualOutputState !== 'standby'
                          ? 'bg-[var(--signal-emerald-soft)] border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                          : 'recessed-well studio-btn text-[var(--text-primary)]'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 text-[11px] font-bold">
                        <Cast className="w-3.5 h-3.5 shrink-0" />
                        <span>Virtual Output</span>
                      </div>
                      <p className="font-mono text-[9px] text-[var(--text-muted)] truncate">
                        {virtualOutputReadout}
                      </p>
                    </button>
                  )}
                </div>
              </section>
            )}

            {/* Stage Source Switcher (Slides vs Live Screen Share) */}
            <section className="space-y-2 border-t border-[var(--border-hairline)] pt-3.5">
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Primary Stage Source
              </span>
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl recessed-well">
                <button
                  type="button"
                  onClick={() => onChangeStage({ sourceMode: 'slides' })}
                  className={`h-8 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
                    stageConfig.sourceMode === 'slides'
                      ? 'elevated-card text-[var(--text-primary)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Presentation className="w-3.5 h-3.5" />
                  Slide Deck
                </button>
                <button
                  type="button"
                  data-testid="scenes-screenshare-btn"
                  onClick={() => {
                    onChangeStage({ sourceMode: 'screen' });
                    if (!screenActive) void onStartScreenShare();
                  }}
                  className={`h-8 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
                    stageConfig.sourceMode === 'screen'
                      ? 'bg-[var(--signal-amber-soft)] text-amber-700 dark:text-amber-300'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Monitor className="w-3.5 h-3.5" />
                  {screenActive ? 'Screen Live' : 'Share Screen'}
                </button>
              </div>
              {screenActive && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void onStartScreenShare()}
                    className="flex-1 h-7 rounded-lg recessed-well studio-btn text-[11px] font-medium"
                  >
                    Switch Window
                  </button>
                  <button
                    type="button"
                    onClick={onStopScreenShare}
                    className="h-7 px-2.5 rounded-lg bg-rose-500/15 text-rose-600 dark:text-rose-300 text-[11px] font-semibold inline-flex items-center gap-1"
                  >
                    <MonitorOff className="w-3 h-3" />
                    Stop
                  </button>
                </div>
              )}
            </section>

            {/* Designer Stage Backdrops */}
            <section className="space-y-2 border-t border-[var(--border-hairline)] pt-3.5">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Curated Stage Backdrops
                </span>
                <span className="font-mono text-[10px] text-[var(--text-muted)] tabular-nums">
                  Inset {stageConfig.slidePadding}px
                </span>
              </div>
              <div className="grid grid-cols-6 gap-2">
                {backdrops.slice(0, 6).map((b) => {
                  const active = stageConfig.backdropId === b.id;
                  return (
                    <button
                      key={b.id}
                      type="button"
                      data-testid={`backdrop-swatch-${b.id}`}
                      aria-label={`Backdrop ${b.name}`}
                      aria-pressed={active}
                      title={b.name}
                      onClick={() =>
                        onChangeStage({
                          backdropId: b.id,
                          slidePadding: stageConfig.slidePadding === 0 ? 36 : stageConfig.slidePadding,
                          slideRadius: stageConfig.slideRadius === 0 ? 18 : stageConfig.slideRadius,
                        })
                      }
                      className={`h-9 rounded-xl border-2 transition-transform relative overflow-hidden ${
                        active
                          ? 'border-[var(--accent-brand)] scale-105 ring-2 ring-[var(--accent-brand-soft)]'
                          : 'border-[var(--border-hairline)] hover:scale-105'
                      }`}
                      style={{ background: b.previewCss }}
                    >
                      {active && (
                        <span className="absolute inset-0 flex items-center justify-center bg-black/20">
                          <Check className="w-3.5 h-3.5 text-white drop-shadow" />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-2 gap-3 pt-1">
                <div className="space-y-1">
                  <div className="flex justify-between text-[10px] text-[var(--text-muted)]">
                    <span>Frame Inset</span>
                    <span className="font-mono tabular-nums">{stageConfig.slidePadding}px</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={80}
                    step={4}
                    value={stageConfig.slidePadding}
                    onChange={(e) => onChangeStage({ slidePadding: parseInt(e.target.value, 10) })}
                    className="w-full studio-slider"
                  />
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between text-[10px] text-[var(--text-muted)]">
                    <span>Corner Radius</span>
                    <span className="font-mono tabular-nums">{stageConfig.slideRadius}px</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={36}
                    step={2}
                    value={stageConfig.slideRadius}
                    onChange={(e) => onChangeStage({ slideRadius: parseInt(e.target.value, 10) })}
                    className="w-full studio-slider"
                  />
                </div>
              </div>
            </section>

            <div className="h-px bg-[var(--border-hairline)]" />

            {/* Full Scene Presets, Lower-Third, Text Overlays & Brand Watermark */}
            <StudioDesignPanel
              design={stageDesign}
              aspectRatio={aspectRatio}
              scenes={scenes}
              activeSceneId={activeSceneId}
              onApplyScene={onApplyScene}
              onSaveNewScene={onSaveNewScene}
              onUpdateScene={onUpdateScene}
              onDeleteScene={onDeleteScene}
              onUpdateLowerThird={onUpdateLowerThird}
              onAddTextOverlay={onAddTextOverlay}
              onUpdateTextOverlay={onUpdateTextOverlay}
              onDeleteTextOverlay={onDeleteTextOverlay}
              onUpdateWatermark={onUpdateWatermark}
            />
          </div>
        </div>
      )}

      {openPopover === 'prompt-settings' && (
        <div
          role="dialog"
          aria-label="Teleprompter and TTS Settings"
          data-testid="dock-prompt-popover"
          className="absolute bottom-[74px] left-1/2 -translate-x-1/2 w-[380px] max-h-[70vh] rounded-2xl elevated-card flex flex-col overflow-hidden z-40"
        >
          <div className="px-4 py-3 border-b border-[var(--border-hairline)] flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2">
              <ScrollText className="w-4 h-4 text-[var(--accent-brand)]" />
              <span className="font-display text-xs font-bold text-[var(--text-primary)]">
                Teleprompter Script &amp; TTS Rehearsal
              </span>
            </div>
            <button
              type="button"
              onClick={() => setOpenPopover(null)}
              aria-label="Close Teleprompter Settings"
              className="w-7 h-7 rounded-lg studio-btn text-[var(--text-muted)] flex items-center justify-center"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="p-4 overflow-y-auto studio-scroll">
            <TeleprompterSidebarPanel
              settings={teleprompter}
              tts={tts}
              scrollMetrics={teleprompterScrollMetrics}
              onUpdate={onUpdateTeleprompter}
              onResetScroll={onResetTeleprompterScroll}
            />
          </div>
        </div>
      )}

      {openPopover === 'react' && (
        <div
          role="dialog"
          aria-label="Reactions and Snapshot"
          data-testid="dock-react-popover"
          className="absolute bottom-[74px] left-1/2 -translate-x-1/2 w-[310px] rounded-2xl elevated-card p-3.5 space-y-3 z-40"
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Live Stage Reactions
            </span>
            <button
              type="button"
              onClick={() => setOpenPopover(null)}
              aria-label="Close Reactions popover"
              className="w-6 h-6 rounded-md studio-btn text-[var(--text-muted)] flex items-center justify-center"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-6 gap-1">
            {LIVE_REACTION_EMOJIS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                onClick={() => onTriggerReaction(emoji)}
                aria-label={`Send ${emoji} reaction`}
                className="h-10 rounded-xl recessed-well studio-btn text-lg flex items-center justify-center active:scale-90 transition-transform"
              >
                {emoji}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-2 pt-1 border-t border-[var(--border-hairline)]">
            <button
              type="button"
              data-testid="dock-raise-hand-btn"
              aria-pressed={handRaised}
              onClick={onToggleHandRaised}
              className={`h-9 px-3 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
                handRaised
                  ? 'bg-[var(--signal-amber-soft)] border-amber-500/40 text-amber-700 dark:text-amber-300'
                  : 'recessed-well studio-btn text-[var(--text-primary)]'
              }`}
            >
              <Hand className="w-3.5 h-3.5" />
              <span>{handRaised ? 'Lower Hand' : 'Raise Hand'}</span>
            </button>

            <button
              type="button"
              data-testid="dock-snapshot-btn"
              onClick={() => {
                onTakeSnapshot();
                setSnapDone(true);
                window.setTimeout(() => setSnapDone(false), 1100);
              }}
              className={`h-9 px-3 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
                snapDone
                  ? 'bg-[var(--signal-emerald-soft)] border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                  : 'recessed-well studio-btn text-[var(--text-primary)]'
              }`}
            >
              <Camera className="w-3.5 h-3.5 text-[var(--accent-brand)]" />
              <span>{snapDone ? 'PNG Saved' : 'HD Snap'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Main Floating Bottom Studio Dock (7 Clean Triggers) */}
      <div
        role="toolbar"
        aria-label="Floating Studio Dock"
        data-testid="floating-studio-dock"
        className="glass-bar rounded-2xl px-2 py-1.5 flex items-center gap-1.5"
      >
        {/* 1. Layouts (1–4) Visual Mini-Icon Toggle */}
        <div
          role="group"
          aria-label="Stage Layouts"
          className="flex items-center gap-0.5 p-0.5 rounded-xl recessed-well"
        >
          {LAYOUT_OPTIONS.map(({ id, label, keycap, icon: Icon }) => {
            const active = stageConfig.layout === id;
            return (
              <button
                key={id}
                type="button"
                data-testid={`dock-layout-${id}`}
                aria-label={`${label} (${keycap})`}
                aria-pressed={active}
                title={`${label} (Key ${keycap})`}
                onClick={() => onChangeStage({ layout: id })}
                className={`relative h-9 w-9 rounded-lg flex items-center justify-center transition-all ${
                  active
                    ? 'studio-btn-active'
                    : 'studio-btn text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span
                  aria-hidden="true"
                  className={`absolute bottom-0.5 right-1 font-mono text-[8px] font-bold leading-none ${
                    active ? 'text-white/80' : 'text-[var(--text-muted)]/70'
                  }`}
                >
                  {keycap}
                </span>
              </button>
            );
          })}
        </div>

        <span aria-hidden="true" className="w-px h-6 bg-[var(--border-strong)] mx-0.5" />

        {/* 2. Camera Trigger */}
        <button
          type="button"
          data-testid="dock-camera-btn"
          aria-expanded={openPopover === 'camera'}
          onClick={() => togglePopover('camera')}
          className={`h-10 px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap ${
            openPopover === 'camera'
              ? 'studio-pill-active'
              : 'border-transparent studio-btn text-[var(--text-primary)]'
          }`}
        >
          <span className="relative flex items-center justify-center">
            <Camera className="w-4 h-4" />
            {cameraActive && (
              <span className="absolute -top-0.5 -right-1 w-1.5 h-1.5 rounded-full led-emerald" />
            )}
          </span>
          <span>Camera</span>
        </button>

        {/* 3. Audio Trigger */}
        <button
          type="button"
          data-testid="dock-audio-btn"
          aria-expanded={openPopover === 'audio'}
          onClick={() => togglePopover('audio')}
          className={`h-10 px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap ${
            openPopover === 'audio'
              ? 'studio-pill-active'
              : 'border-transparent studio-btn text-[var(--text-primary)]'
          }`}
        >
          <span className="relative flex items-center justify-center">
            <Mic className="w-4 h-4" />
            {micActive && (
              <span className="absolute -top-0.5 -right-1 w-1.5 h-1.5 rounded-full led-emerald" />
            )}
          </span>
          <span>Audio</span>
        </button>

        {/* 4. Scenes Trigger */}
        <button
          type="button"
          data-testid="dock-scenes-btn"
          aria-expanded={openPopover === 'scenes'}
          onClick={() => togglePopover('scenes')}
          className={`h-10 px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap ${
            openPopover === 'scenes'
              ? 'studio-pill-active'
              : 'border-transparent studio-btn text-[var(--text-primary)]'
          }`}
        >
          <Palette className="w-4 h-4" />
          <span>Scenes</span>
        </button>

        {/* 5. Prompt Toggle + Settings Trigger */}
        <div className="flex items-center rounded-xl">
          <button
            type="button"
            data-testid="dock-prompt-btn"
            aria-pressed={teleprompter.isFloatingOpen}
            onClick={() =>
              onUpdateTeleprompter({ isFloatingOpen: !teleprompter.isFloatingOpen })
            }
            className={`h-10 pl-3 pr-2 rounded-l-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
              teleprompter.isFloatingOpen
                ? 'studio-pill-active'
                : 'border-transparent studio-btn text-[var(--text-primary)]'
            }`}
          >
            <ScrollText className="w-4 h-4" />
            <span>Prompt</span>
          </button>
          <button
            type="button"
            data-testid="dock-prompt-settings-btn"
            aria-label="Teleprompter script and TTS settings"
            aria-expanded={openPopover === 'prompt-settings'}
            title="Edit Script & TTS Rehearsal"
            onClick={() => togglePopover('prompt-settings')}
            className={`h-10 px-2 rounded-r-xl border border-l-0 text-xs flex items-center justify-center transition-colors ${
              openPopover === 'prompt-settings'
                ? 'studio-pill-active'
                : 'border-transparent studio-btn text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Settings2 className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* 6. React Trigger */}
        <button
          type="button"
          data-testid="dock-react-btn"
          aria-expanded={openPopover === 'react'}
          onClick={() => togglePopover('react')}
          className={`h-10 px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
            openPopover === 'react' || handRaised
              ? 'studio-pill-active'
              : 'border-transparent studio-btn text-[var(--text-primary)]'
          }`}
        >
          <Smile className="w-4 h-4" />
          <span>React</span>
        </button>

        <span aria-hidden="true" className="w-px h-6 bg-[var(--border-strong)] mx-0.5" />

        {/* 7. Record Hero Crimson Pill */}
        {isRecordingOrPaused ? (
          <div className="flex items-center gap-1.5 pl-1">
            <div
              data-testid="recording-timer"
              className="h-10 px-3 rounded-xl recessed-well border border-rose-500/35 inline-flex items-center gap-2 font-mono text-xs font-bold tabular-nums text-[var(--text-primary)]"
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  recordingStatus === 'recording' ? 'led-crimson pulse-led' : 'led-amber'
                }`}
              />
              <span>{formatTimecode(elapsedSec)}</span>
            </div>

            {recordingStatus === 'recording' ? (
              <button
                type="button"
                data-testid="dock-pause-btn"
                onClick={onPauseRecording}
                aria-label="Pause recording"
                className="h-10 px-3 rounded-xl recessed-well studio-btn text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Pause className="w-3.5 h-3.5" />
                <span>Pause</span>
              </button>
            ) : (
              <button
                type="button"
                data-testid="dock-resume-btn"
                onClick={onResumeRecording}
                aria-label="Resume recording"
                className="h-10 px-3 rounded-xl studio-btn-active text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Play className="w-3.5 h-3.5" />
                <span>Resume</span>
              </button>
            )}

            <button
              type="button"
              data-testid="dock-stop-btn"
              onClick={onStopRecording}
              aria-label="Stop recording"
              className="h-10 px-4 rounded-xl record-hero text-xs font-bold inline-flex items-center gap-1.5"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
              <span>Stop</span>
            </button>
          </div>
        ) : recordingStatus === 'countdown' ? (
          <button
            type="button"
            onClick={onCancelCountdown}
            className="h-10 px-4 rounded-xl recessed-well studio-btn text-xs font-semibold whitespace-nowrap"
          >
            Cancel Countdown
          </button>
        ) : (
          <button
            type="button"
            data-testid="dock-record-btn"
            onClick={onStartRecording}
            className="h-10 px-4 rounded-full record-hero text-xs font-bold inline-flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            <span className="w-2.5 h-2.5 rounded-full bg-white shadow-sm" aria-hidden="true" />
            <span>Record</span>
          </button>
        )}
      </div>
    </div>
  );
};
