import { useEffect, useRef, useState } from 'react';
import {
  Mic,
  MicOff,
  Monitor,
  Music,
  ShieldCheck,
  Sliders,
  Upload,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { AudioMixerConfig, BgmPresetId } from '../types/studio';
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

interface AudioMixerPopoverProps {
  mixer: AudioMixerConfig;
  micActive: boolean;
  screenAudioActive: boolean;
  audioLevel: number;
  customBgmName?: string | null;
  onSelectCustomBgm?: (file: File | null) => void;
  onChangeMixer: (patch: Partial<AudioMixerConfig>) => void;
}

export function AudioMixerPopover({
  mixer,
  micActive,
  screenAudioActive,
  audioLevel,
  customBgmName = null,
  onSelectCustomBgm,
  onChangeMixer,
}: AudioMixerPopoverProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const bgmInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const hasCustomMix =
    mixer.micMuted ||
    mixer.screenAudioMuted ||
    mixer.bgmPreset !== 'none' ||
    !mixer.micNoiseSuppressionEnabled ||
    mixer.micNoiseGateEnabled ||
    Math.abs(mixer.micVolume - 1.0) > 0.02 ||
    Math.abs(mixer.screenAudioVolume - DEFAULT_AUDIO_MIXER.screenAudioVolume) > 0.02;

  const liveMicDbfs = micActive ? audioLevelToApproxDbfs(audioLevel) : -60;
  const gateOpen = isNoiseGateOpen({
    levelDbfs: liveMicDbfs,
    enabled: mixer.micNoiseGateEnabled,
    thresholdDb: mixer.micNoiseGateThresholdDb,
  });
  const liveLevelPct = Math.max(0, Math.min(100, ((liveMicDbfs + 60) / 60) * 100));
  const gateThresholdPct = Math.max(
    0,
    Math.min(100, ((mixer.micNoiseGateThresholdDb + 60) / 60) * 100)
  );

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        type="button"
        data-testid="audio-mixer-btn"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label="Audio Mixer for Microphone, Screen Audio, and Background Music"
        title="Audio Mixer: Noise Suppression, Noise Gate, Screen Audio & Background Music"
        className={`h-10 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
          open || hasCustomMix
            ? 'bg-blue-50 dark:bg-[#1D222D] border-blue-400 dark:border-blue-500/45 text-blue-800 dark:text-blue-200'
            : 'bg-slate-100 dark:bg-[#161920] border-slate-200 dark:border-[#272B35] text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-[#1D2029]'
        }`}
      >
        <Sliders className="w-3.5 h-3.5 shrink-0" />
        <span className="hidden xl:inline">Mixer</span>
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Audio Mixer"
          data-testid="audio-mixer-popover"
          className="absolute left-0 bottom-12 w-[336px] max-h-[76vh] flex flex-col rounded-2xl border border-slate-200 dark:border-[#252A36] bg-white dark:bg-[#12151C] shadow-2xl z-50 overflow-hidden"
        >
          <div className="px-3.5 py-2.5 border-b border-slate-200 dark:border-[#1F232D] flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2">
              <Sliders className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              <span className="font-display text-xs font-semibold text-slate-900 dark:text-white">
                Studio Audio Mixer
              </span>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  onChangeMixer({ ...DEFAULT_AUDIO_MIXER });
                  onSelectCustomBgm?.(null);
                }}
                className="text-[11px] font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white px-1.5 py-0.5 rounded hover:bg-slate-100 dark:hover:bg-white/[0.06]"
              >
                Reset
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close Audio Mixer"
                className="w-6 h-6 rounded-md text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.06] flex items-center justify-center"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="p-3.5 space-y-3.5 overflow-y-auto studio-scroll">
            {/* Microphone Channel */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-medium text-slate-800 dark:text-slate-100">
                  <Mic className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>Microphone</span>
                  {!micActive && (
                    <span className="text-[10px] text-slate-400 dark:text-slate-500">(Off)</span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <span
                    data-testid="mixer-mic-value"
                    className="font-mono text-[11px] tabular-nums text-slate-600 dark:text-slate-300"
                  >
                    {formatVolumePercent(mixer.micVolume, mixer.micMuted)}
                  </span>
                  <button
                    type="button"
                    data-testid="mixer-mic-mute-btn"
                    aria-pressed={mixer.micMuted}
                    aria-label={mixer.micMuted ? 'Unmute microphone in mix' : 'Mute microphone in mix'}
                    onClick={() => onChangeMixer({ micMuted: !mixer.micMuted })}
                    className={`w-7 h-7 rounded-md border flex items-center justify-center transition-colors ${
                      mixer.micMuted
                        ? 'bg-rose-50 dark:bg-rose-500/15 border-rose-300 dark:border-rose-500/40 text-rose-600 dark:text-rose-300'
                        : 'bg-slate-50 dark:bg-[#171A22] border-slate-200 dark:border-[#272B35] text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {mixer.micMuted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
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
                value={mixer.micVolume}
                onChange={(e) =>
                  onChangeMixer({
                    micVolume: clampMixerVolume(parseFloat(e.target.value)),
                    micMuted: false,
                  })
                }
                className="w-full studio-slider"
              />

              {/* Real-Time Noise Suppression Toggle */}
              <div className="rounded-xl bg-slate-50 dark:bg-[#0D1016] border border-slate-200/80 dark:border-[#1F232D] p-2.5 space-y-2.5">
                <label className="flex items-center justify-between gap-2 cursor-pointer">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-800 dark:text-slate-100">
                      <ShieldCheck className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                      <span>Real-Time Noise Suppression</span>
                    </div>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-tight mt-0.5">
                      Hardware suppression + 85 Hz low-cut rumble filter
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    data-testid="mixer-noise-suppression-toggle"
                    checked={mixer.micNoiseSuppressionEnabled}
                    onChange={(e) =>
                      onChangeMixer({ micNoiseSuppressionEnabled: e.target.checked })
                    }
                    className="accent-blue-600 rounded cursor-pointer shrink-0"
                  />
                </label>

                <div className="border-t border-slate-200/80 dark:border-[#1F232D] pt-2 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label className="flex items-center gap-2 text-[11px] font-medium text-slate-700 dark:text-slate-200 cursor-pointer flex-1">
                      <input
                        type="checkbox"
                        data-testid="mixer-noise-gate-toggle"
                        checked={mixer.micNoiseGateEnabled}
                        onChange={(e) => onChangeMixer({ micNoiseGateEnabled: e.target.checked })}
                        className="accent-blue-600 rounded cursor-pointer"
                      />
                      <span>Configurable Noise Gate</span>
                    </label>
                    {mixer.micNoiseGateEnabled && (
                      <span
                        data-testid="mixer-noise-gate-status"
                        className={`px-1.5 py-0.5 rounded font-mono text-[9px] font-semibold uppercase tracking-wide ${
                          !micActive
                            ? 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                            : gateOpen
                              ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
                              : 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300'
                        }`}
                      >
                        {!micActive ? 'MIC OFF' : gateOpen ? 'OPEN' : 'GATED'}
                      </span>
                    )}
                  </div>

                  {mixer.micNoiseGateEnabled && (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400">
                        <span>Gate threshold</span>
                        <span
                          data-testid="mixer-noise-gate-value"
                          className="font-mono tabular-nums text-slate-700 dark:text-slate-200"
                        >
                          {mixer.micNoiseGateThresholdDb} dBFS
                        </span>
                      </div>
                      {/* Live dBFS bar with gate threshold marker */}
                      <div
                        aria-hidden="true"
                        className="relative h-2 rounded-full bg-slate-200 dark:bg-[#1B202C] overflow-hidden"
                      >
                        <div
                          className={`h-full transition-all duration-75 ${
                            gateOpen ? 'bg-emerald-500' : 'bg-amber-500/75'
                          }`}
                          style={{ width: `${liveLevelPct}%` }}
                        />
                        <div
                          className="absolute top-0 bottom-0 w-0.5 bg-blue-600 dark:bg-sky-400"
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
                        value={mixer.micNoiseGateThresholdDb}
                        onChange={(e) =>
                          onChangeMixer({
                            micNoiseGateThresholdDb: clampNoiseGateThresholdDb(
                              parseInt(e.target.value, 10)
                            ),
                          })
                        }
                        className="w-full studio-slider"
                      />
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Screen / System Audio Channel */}
            <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-[#1F232D]">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-medium text-slate-800 dark:text-slate-100">
                  <Monitor className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                  <span>Screen / System Audio</span>
                  {!screenAudioActive && (
                    <span className="text-[10px] text-slate-400 dark:text-slate-500">(Idle)</span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <span
                    data-testid="mixer-screen-value"
                    className="font-mono text-[11px] tabular-nums text-slate-600 dark:text-slate-300"
                  >
                    {formatVolumePercent(mixer.screenAudioVolume, mixer.screenAudioMuted)}
                  </span>
                  <button
                    type="button"
                    data-testid="mixer-screen-mute-btn"
                    aria-pressed={mixer.screenAudioMuted}
                    aria-label={
                      mixer.screenAudioMuted ? 'Unmute screen audio in mix' : 'Mute screen audio in mix'
                    }
                    onClick={() => onChangeMixer({ screenAudioMuted: !mixer.screenAudioMuted })}
                    className={`w-7 h-7 rounded-md border flex items-center justify-center transition-colors ${
                      mixer.screenAudioMuted
                        ? 'bg-rose-50 dark:bg-rose-500/15 border-rose-300 dark:border-rose-500/40 text-rose-600 dark:text-rose-300'
                        : 'bg-slate-50 dark:bg-[#171A22] border-slate-200 dark:border-[#272B35] text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {mixer.screenAudioMuted ? (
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
                value={mixer.screenAudioVolume}
                onChange={(e) =>
                  onChangeMixer({
                    screenAudioVolume: clampMixerVolume(parseFloat(e.target.value)),
                    screenAudioMuted: false,
                  })
                }
                className="w-full studio-slider"
              />
            </div>

            {/* Background Music + Voice Auto-Ducking */}
            <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-[#1F232D]">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-medium text-slate-800 dark:text-slate-100">
                  <Music className="w-3.5 h-3.5 text-violet-600 dark:text-violet-400" />
                  <span>Background Music</span>
                </div>
                <select
                  data-testid="mixer-bgm-preset"
                  aria-label="Background music preset"
                  value={mixer.bgmPreset}
                  onChange={(e) => onChangeMixer({ bgmPreset: e.target.value as BgmPresetId })}
                  className="h-7 px-2 rounded-md bg-slate-100 dark:bg-[#171A22] border border-slate-200 dark:border-[#272B35] text-[11px] text-slate-800 dark:text-slate-200 focus:outline-none focus:border-blue-500"
                >
                  {BGM_PRESET_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              {mixer.bgmPreset === 'custom' && (
                <div className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 dark:bg-[#0D1016] border border-slate-200 dark:border-[#1F232D] px-2.5 py-1.5">
                  <input
                    ref={bgmInputRef}
                    type="file"
                    accept="audio/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0] ?? null;
                      if (f) onSelectCustomBgm?.(f);
                      e.target.value = '';
                    }}
                  />
                  <span className="text-[11px] text-slate-600 dark:text-slate-300 truncate">
                    {customBgmName || 'No audio file chosen'}
                  </span>
                  <button
                    type="button"
                    onClick={() => bgmInputRef.current?.click()}
                    className="h-6 px-2 rounded bg-blue-600 hover:bg-blue-500 text-white text-[10px] font-medium inline-flex items-center gap-1 shrink-0"
                  >
                    <Upload className="w-3 h-3" />
                    <span>Upload</span>
                  </button>
                </div>
              )}

              {mixer.bgmPreset !== 'none' && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] text-slate-500 dark:text-slate-400">
                      Music level
                    </span>
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-[10px] tabular-nums text-slate-600 dark:text-slate-300">
                        {formatVolumePercent(mixer.bgmVolume, mixer.bgmMuted)}
                      </span>
                      <button
                        type="button"
                        aria-label={mixer.bgmMuted ? 'Unmute background music' : 'Mute background music'}
                        onClick={() => onChangeMixer({ bgmMuted: !mixer.bgmMuted })}
                        className={`w-6 h-6 rounded border flex items-center justify-center ${
                          mixer.bgmMuted
                            ? 'bg-rose-50 dark:bg-rose-500/15 border-rose-300 dark:border-rose-500/40 text-rose-600 dark:text-rose-300'
                            : 'bg-slate-50 dark:bg-[#171A22] border-slate-200 dark:border-[#272B35] text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {mixer.bgmMuted ? <VolumeX className="w-3 h-3" /> : <Volume2 className="w-3 h-3" />}
                      </button>
                    </div>
                  </div>
                  <input
                    type="range"
                    data-testid="mixer-bgm-slider"
                    aria-label="Background music volume"
                    min={0}
                    max={1}
                    step={0.02}
                    value={mixer.bgmVolume}
                    onChange={(e) =>
                      onChangeMixer({
                        bgmVolume: clampBgmVolume(parseFloat(e.target.value)),
                        bgmMuted: false,
                      })
                    }
                    className="w-full studio-slider"
                  />

                  <div className="rounded-lg bg-slate-50 dark:bg-[#0D1016] border border-slate-200/80 dark:border-[#1F232D] px-2.5 py-2 space-y-1.5">
                    <label className="flex items-center justify-between gap-2 text-[11px] font-medium text-slate-700 dark:text-slate-200 cursor-pointer">
                      <span>Auto-Duck music while speaking</span>
                      <input
                        type="checkbox"
                        data-testid="mixer-bgm-duck-toggle"
                        checked={mixer.bgmAutoDuckEnabled}
                        onChange={(e) =>
                          onChangeMixer({ bgmAutoDuckEnabled: e.target.checked })
                        }
                        className="accent-blue-600 rounded cursor-pointer"
                      />
                    </label>
                    {mixer.bgmAutoDuckEnabled && (
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400">
                          <span>Ducking reduction</span>
                          <span className="font-mono tabular-nums">{mixer.bgmDuckingDb} dB</span>
                        </div>
                        <input
                          type="range"
                          aria-label="Music auto-ducking reduction in decibels"
                          min={-24}
                          max={-4}
                          step={2}
                          value={mixer.bgmDuckingDb}
                          onChange={(e) =>
                            onChangeMixer({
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
    </div>
  );
}
