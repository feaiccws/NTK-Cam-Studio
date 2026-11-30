import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BarChart3,
  BookmarkPlus,
  Check,
  CheckCircle2,
  Clock,
  Combine,
  Download,
  Eye,
  EyeOff,
  Film,
  Focus,
  HardDrive,
  Loader2,
  MonitorPlay,
  Pencil,
  Play,
  Plus,
  Repeat,
  RotateCcw,
  Scissors,
  Share2,
  Sliders,
  Sparkles,
  Subtitles,
  Trash2,
  Wand2,
} from 'lucide-react';
import type {
  BumperCardConfig,
  CaptionCue,
  CaptionStyleConfig,
  ExportFormat,
  RecordedClip,
  RepetitionDetectionRules,
  SilenceDetectionRules,
  SlideItem,
  TakeMetadata,
  TimelineCut,
  VideoResolutionPreset,
  WebcamShape,
} from '../types/studio';
import {
  type AudioAnalysisResult,
  analyzeMonoAudio,
  DEFAULT_REPETITION_RULES,
  DEFAULT_SILENCE_RULES,
  detectRepetitions,
  detectSilences,
  downmixToMono,
} from '../utils/audioAnalyzer';
import {
  buildSidecarSrtFilename,
  DEFAULT_CAPTION_STYLE,
  findActiveCaptionState,
  formatSrt,
  formatVtt,
  generateCaptionsFromScript,
  normalizeCaptionCues,
  remapCaptionsForKeptSegments,
} from '../utils/captions';
import {
  clampTrimRange,
  estimateExportSizeMb,
  formatTimecode,
  getCanvasDimensions,
} from '../utils/compositorMath';
import { shareExportedClip } from '../utils/quickShare';
import {
  clampCutBounds,
  computeTimelineSummary,
  findNextPlayableTime,
  replaceAutoCutsByReason,
} from '../utils/timelineCuts';
import {
  EXPORT_FORMAT_OPTIONS,
  RESOLUTION_PRESET_OPTIONS,
  computeGifDimensions,
  exportRecordedClip,
} from '../utils/videoExporter';
import { saveBlobToDevice } from '../utils/nativeDownload';
import { buildPerformanceSummary } from '../utils/performanceSummary';
import { calculateTotalTakeBytes, formatStorageBytes } from '../utils/takesStorage';
import {
  DEFAULT_INTRO_BUMPER,
  DEFAULT_OUTRO_BUMPER,
  planStitchedTimeline,
  stitchTakesToClip,
} from '../utils/multiTakeStitcher';
import {
  createZoomKeyframe,
  deleteZoomKeyframe,
  evaluateZoomTransform,
  upsertZoomKeyframe,
  zoomTransformToCss,
} from '../utils/autoZoom';
import {
  buildFillerCutRanges,
  cleanFillersFromCaptions,
  deleteTakeChapter,
  detectFillerSegments,
  ensureTakeMetadata,
  findActiveChapter,
  upsertTakeChapter,
} from '../utils/takeMetadata';
import { PerformanceSummaryView } from './PerformanceSummaryView';
import { WaveformTimeline } from './WaveformTimeline';

type RightPanelTab = 'edit' | 'pacing' | 'captions' | 'export';

const KARAOKE_SWATCHES = ['#fde047', '#38bdf8', '#4ade80', '#fb7185', '#c084fc'];

const ZOOM_FOCUS_PRESETS: Array<{ id: string; label: string; x: number; y: number }> = [
  { id: 'center', label: 'Center', x: 0.5, y: 0.5 },
  { id: 'tl', label: 'Top-L', x: 0.25, y: 0.28 },
  { id: 'tr', label: 'Top-R', x: 0.75, y: 0.28 },
  { id: 'bl', label: 'Bot-L', x: 0.25, y: 0.74 },
  { id: 'br', label: 'Bot-R', x: 0.75, y: 0.74 },
];

const BUBBLE_CORNER_PRESETS: Array<{ id: string; label: string; x: number; y: number }> = [
  { id: 'tl', label: 'TL', x: 0.14, y: 0.22 },
  { id: 'tr', label: 'TR', x: 0.86, y: 0.22 },
  { id: 'bl', label: 'BL', x: 0.14, y: 0.78 },
  { id: 'br', label: 'BR', x: 0.86, y: 0.78 },
];

interface TakesExportWorkspaceProps {
  takes: RecordedClip[];
  activeTakeId: string | null;
  slides: SlideItem[];
  teleprompterScript: string;
  projectTitle: string;
  shareUrl: string;
  onSelectTake: (takeId: string) => void;
  onRenameTake: (takeId: string, label: string) => void;
  onDeleteTake: (takeId: string) => void;
  onUpdateTakeCaptions: (takeId: string, nextCaptions: CaptionCue[]) => void;
  onUpdateTakeMetadata?: (takeId: string, nextMetadata: TakeMetadata) => void;
  onQuickShareTake: (take: RecordedClip) => void;
  onAddStitchedTake: (stitchedClip: RecordedClip) => void;
  onExportComplete: (takeId: string) => void;
  onGoToStage: () => void;
}

export const TakesExportWorkspace: React.FC<TakesExportWorkspaceProps> = ({
  takes,
  activeTakeId,
  slides,
  teleprompterScript,
  projectTitle,
  shareUrl,
  onSelectTake,
  onRenameTake,
  onDeleteTake,
  onUpdateTakeCaptions,
  onUpdateTakeMetadata,
  onQuickShareTake,
  onAddStitchedTake,
  onExportComplete,
  onGoToStage,
}) => {
  const clip = useMemo(
    () => takes.find((t) => t.id === activeTakeId) ?? takes[0] ?? null,
    [activeTakeId, takes]
  );

  // Left Column: Rename & Multi-Take Stitcher state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftLabel, setDraftLabel] = useState('');
  const [stitchOpen, setStitchOpen] = useState(false);
  const [stitchOrderIds, setStitchOrderIds] = useState<string[]>([]);
  const [introBumper, setIntroBumper] = useState<BumperCardConfig>(() => ({
    ...DEFAULT_INTRO_BUMPER,
    title: projectTitle.trim() || DEFAULT_INTRO_BUMPER.title,
  }));
  const [outroBumper, setOutroBumper] = useState<BumperCardConfig>(() => ({
    ...DEFAULT_OUTRO_BUMPER,
  }));
  const [stitching, setStitching] = useState(false);
  const [stitchProgress, setStitchProgress] = useState(0);
  const [stitchStage, setStitchStage] = useState('');
  const [stitchError, setStitchError] = useState<string | null>(null);

  // Center & Right: Video preview, Waveform Silence Editor, Captions, Export
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const auditionEndRef = useRef<number | null>(null);
  const hasUserTrimmedRef = useRef<boolean>(false);
  const [rightTab, setRightTab] = useState<RightPanelTab>('export');
  const [duration, setDuration] = useState<number>(clip?.durationSec ?? 0);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [trimStart, setTrimStart] = useState<number>(0);
  const [trimEnd, setTrimEnd] = useState<number>(clip?.durationSec ?? 0);

  const [audioAnalysis, setAudioAnalysis] = useState<AudioAnalysisResult | null>(null);
  const [isAnalyzingAudio, setIsAnalyzingAudio] = useState<boolean>(false);
  const [autoRemoveSilences, setAutoRemoveSilences] = useState<boolean>(true);
  const [autoDetectRepetitions, setAutoDetectRepetitions] = useState<boolean>(true);
  const [silenceRules, setSilenceRules] = useState<SilenceDetectionRules>({
    ...DEFAULT_SILENCE_RULES,
  });
  const [repetitionRules, setRepetitionRules] = useState<RepetitionDetectionRules>({
    ...DEFAULT_REPETITION_RULES,
  });
  const [cuts, setCuts] = useState<TimelineCut[]>([]);
  const [selectedCutId, setSelectedCutId] = useState<string | null>(null);
  const [skipCutsInPreview, setSkipCutsInPreview] = useState<boolean>(true);

  const [selectedFormat, setSelectedFormat] = useState<ExportFormat>('mp4');
  const [selectedResolution, setSelectedResolution] = useState<VideoResolutionPreset>(
    clip?.resolution ?? '1080p'
  );
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [exportProgress, setExportProgress] = useState<number>(0);
  const [exportStage, setExportStage] = useState<string>('');
  const [exportError, setExportError] = useState<string | null>(null);
  const [exportSuccessNote, setExportSuccessNote] = useState<string | null>(null);

  const [captions, setCaptions] = useState<CaptionCue[]>(clip?.captions ?? []);
  const [burnCaptions, setBurnCaptions] = useState<boolean>(true);
  const [downloadSrtWithVideo, setDownloadSrtWithVideo] = useState<boolean>(true);
  const [captionStyle, setCaptionStyle] = useState<CaptionStyleConfig>(() => ({
    ...DEFAULT_CAPTION_STYLE,
  }));
  const [shareStatusNote, setShareStatusNote] = useState<string | null>(null);
  const [lastExportedFile, setLastExportedFile] = useState<{ blob: Blob; filename: string } | null>(
    null
  );
  const [showReframeGuide, setShowReframeGuide] = useState<boolean>(false);
  const [fillerStatusNote, setFillerStatusNote] = useState<string | null>(null);

  // Sync stitch sequence when takes change
  useEffect(() => {
    const validIds = new Set(takes.map((t) => t.id));
    setStitchOrderIds((prev) => {
      const kept = prev.filter((id) => validIds.has(id));
      if (kept.length > 0) return kept;
      return [...takes].reverse().map((t) => t.id);
    });
  }, [takes]);

  const latestClipRef = useRef<RecordedClip | null>(clip);
  latestClipRef.current = clip;
  const activeClipId = clip?.id ?? null;

  // Analyze audio waveform whenever active take switches
  useEffect(() => {
    const activeClip = latestClipRef.current;
    if (!activeClipId || !activeClip) return;
    let cancelled = false;
    auditionEndRef.current = null;
    hasUserTrimmedRef.current = false;

    setDuration(activeClip.durationSec);
    setCurrentTime(0);
    setTrimStart(0);
    setTrimEnd(activeClip.durationSec);
    const savedCuts = activeClip.metadata?.savedCuts;
    const hasSavedCuts = Boolean(savedCuts && savedCuts.length > 0);
    setAudioAnalysis(null);
    setCuts(hasSavedCuts ? savedCuts! : []);
    setSelectedCutId(null);
    setAutoRemoveSilences(true);
    setAutoDetectRepetitions(true);
    setSilenceRules({ ...DEFAULT_SILENCE_RULES });
    setRepetitionRules({ ...DEFAULT_REPETITION_RULES });
    setSkipCutsInPreview(true);
    setSelectedFormat('mp4');
    setSelectedResolution(activeClip.resolution);
    setExportError(null);
    setExportSuccessNote(null);
    setShareStatusNote(null);
    setFillerStatusNote(null);
    setLastExportedFile(null);
    setCaptions(activeClip.captions ?? []);
    setExportProgress(0);
    setExportStage('');
    setIsExporting(false);

    const decodeAndAnalyze = async () => {
      setIsAnalyzingAudio(true);
      let audioCtx: AudioContext | null = null;
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        audioCtx = new AudioCtx();
        const rawBuf = await activeClip.blob.arrayBuffer();
        const decoded = await audioCtx.decodeAudioData(rawBuf.slice(0));
        if (cancelled) return;

        const channels: Float32Array[] = [];
        for (let ch = 0; ch < decoded.numberOfChannels; ch++) {
          channels.push(decoded.getChannelData(ch));
        }
        const mono = downmixToMono(channels);
        const analysis = analyzeMonoAudio(mono, decoded.sampleRate, 180);
        if (cancelled) return;

        setAudioAnalysis(analysis);

        if (
          analysis.durationSec >= 0.3 &&
          (!videoRef.current || !Number.isFinite(videoRef.current.duration))
        ) {
          const exactDur = Number(analysis.durationSec.toFixed(2));
          setDuration(exactDur);
          if (!hasUserTrimmedRef.current) {
            setTrimStart(0);
            setTrimEnd(exactDur);
          }
        }

        if (analysis.hasAudibleSignal && !hasSavedCuts) {
          const detectedSilences = detectSilences(
            analysis.mono,
            analysis.sampleRate,
            DEFAULT_SILENCE_RULES
          );
          const detectedReps = detectRepetitions(
            analysis.mono,
            analysis.sampleRate,
            DEFAULT_REPETITION_RULES,
            DEFAULT_SILENCE_RULES.thresholdDb
          );
          setCuts([...detectedSilences, ...detectedReps].sort((a, b) => a.start - b.start));
        }
      } catch {
        if (!cancelled) setAudioAnalysis(null);
      } finally {
        if (audioCtx && audioCtx.state !== 'closed') {
          void audioCtx.close();
        }
        if (!cancelled) setIsAnalyzingAudio(false);
      }
    };

    void decodeAndAnalyze();
    return () => {
      cancelled = true;
    };
  }, [activeClipId]);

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

  const timelineSummary = useMemo(
    () => computeTimelineSummary(duration, trimStart, trimEnd, cuts),
    [cuts, duration, trimEnd, trimStart]
  );

  const normalizedCaptions = useMemo(() => normalizeCaptionCues(captions), [captions]);
  const activePreviewCaptionState = findActiveCaptionState(normalizedCaptions, currentTime);

  const takeMetadata = useMemo(
    () => (clip ? ensureTakeMetadata(clip, teleprompterScript) : null),
    [clip, teleprompterScript]
  );

  const activeZoomTransform = useMemo(
    () => evaluateZoomTransform(currentTime, takeMetadata?.zoomKeyframes ?? []),
    [currentTime, takeMetadata?.zoomKeyframes]
  );

  const activeVideoZoomCss = useMemo(
    () => zoomTransformToCss(activeZoomTransform),
    [activeZoomTransform]
  );

  const activeChapter = useMemo(
    () => findActiveChapter(takeMetadata?.chapters ?? [], currentTime),
    [currentTime, takeMetadata?.chapters]
  );

  const fillerMatches = useMemo(
    () => detectFillerSegments(normalizedCaptions),
    [normalizedCaptions]
  );

  const persistTakeMetadata = (patch: Partial<TakeMetadata>) => {
    if (!clip || !takeMetadata || !onUpdateTakeMetadata) return;
    onUpdateTakeMetadata(clip.id, {
      ...takeMetadata,
      ...patch,
    });
  };

  const updateCutsAndPersist = (updater: (prev: TimelineCut[]) => TimelineCut[]) => {
    setCuts((prev) => {
      const next = updater(prev);
      if (clip && takeMetadata && onUpdateTakeMetadata) {
        onUpdateTakeMetadata(clip.id, {
          ...takeMetadata,
          savedCuts: next,
        });
      }
      return next;
    });
  };

  const effectivePerformanceSummary = useMemo(() => {
    if (!clip) return null;
    return (
      clip.performanceSummary ??
      buildPerformanceSummary(slides, [], Math.max(0.1, duration || clip.durationSec))
    );
  }, [clip, duration, slides]);

  const commitRename = (takeId: string) => {
    const trimmed = draftLabel.trim();
    if (trimmed) onRenameTake(takeId, trimmed);
    setEditingId(null);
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

  const runSilenceDetection = (nextRules: SilenceDetectionRules, enabled: boolean) => {
    if (!audioAnalysis || !audioAnalysis.hasAudibleSignal) return;
    if (!enabled) {
      setCuts((prev) => prev.filter((c) => c.reason !== 'silence'));
      return;
    }
    const found = detectSilences(audioAnalysis.mono, audioAnalysis.sampleRate, nextRules);
    setCuts((prev) => replaceAutoCutsByReason(prev, found, 'silence'));
  };

  const runRepetitionDetection = (
    nextRules: RepetitionDetectionRules,
    enabled: boolean,
    thresholdDb = silenceRules.thresholdDb
  ) => {
    if (!audioAnalysis || !audioAnalysis.hasAudibleSignal) return;
    if (!enabled) {
      setCuts((prev) => prev.filter((c) => c.reason !== 'repetition'));
      return;
    }
    const found = detectRepetitions(
      audioAnalysis.mono,
      audioAnalysis.sampleRate,
      nextRules,
      thresholdDb
    );
    setCuts((prev) => replaceAutoCutsByReason(prev, found, 'repetition'));
  };

  const handleOneClickCleanSilences = () => {
    if (!audioAnalysis || !audioAnalysis.hasAudibleSignal) {
      // Even without detected audio signal, enable silence cuts toggle cleanly
      setAutoRemoveSilences(true);
      setSkipCutsInPreview(true);
      return;
    }
    setAutoRemoveSilences(true);
    setSkipCutsInPreview(true);
    runSilenceDetection(silenceRules, true);
  };

  const handleAddManualCut = () => {
    const safeDur = Math.max(0.5, duration);
    const defaultStart = Math.min(Math.max(trimStart, currentTime), Math.max(0, safeDur - 0.5));
    const defaultEnd = Math.min(safeDur, defaultStart + Math.min(1.0, safeDur * 0.25));
    const bounds = clampCutBounds(defaultStart, defaultEnd, safeDur, 0.15);
    const manualNum = cuts.filter((c) => c.reason === 'manual').length + 1;
    const newCut: TimelineCut = {
      id: `manual-${Date.now()}-${manualNum}`,
      start: bounds.start,
      end: bounds.end,
      reason: 'manual',
      enabled: true,
      label: `Manual cut #${manualNum}`,
    };
    updateCutsAndPersist((prev) => [...prev, newCut].sort((a, b) => a.start - b.start));
    setSelectedCutId(newCut.id);
  };

  const handleSeek = (timeSec: number) => {
    auditionEndRef.current = null;
    const clamped = Math.max(0, Math.min(duration, timeSec));
    setCurrentTime(clamped);
    if (videoRef.current) videoRef.current.currentTime = clamped;
  };

  const handleTimeUpdate = () => {
    const video = videoRef.current;
    if (!video) return;
    const now = video.currentTime;
    setCurrentTime(now);
    if (auditionEndRef.current !== null) {
      if (now >= auditionEndRef.current - 0.03) {
        video.pause();
        auditionEndRef.current = null;
      }
      return;
    }
    if (skipCutsInPreview && !video.paused) {
      const nav = findNextPlayableTime(now, trimStart, trimEnd, cuts);
      if (nav.action === 'jump') {
        video.currentTime = nav.targetTime;
        setCurrentTime(nav.targetTime);
      } else if (nav.action === 'stop') {
        video.pause();
        video.currentTime = nav.targetTime;
        setCurrentTime(nav.targetTime);
      }
      return;
    }
    if (now < trimStart - 0.05) {
      video.currentTime = trimStart;
    } else if (now >= trimEnd) {
      video.pause();
      video.currentTime = trimStart;
    }
  };

  const handleLoadedMetadata = () => {
    const video = videoRef.current;
    if (!video || !clip) return;
    if (Number.isFinite(video.duration) && video.duration >= Math.max(0.3, clip.durationSec * 0.5)) {
      const actual = Number(video.duration.toFixed(2));
      setDuration(actual);
      if (!hasUserTrimmedRef.current) {
        setTrimStart(0);
        setTrimEnd(actual);
      } else {
        const clamped = clampTrimRange(trimStart, trimEnd, actual, 0.5);
        setTrimStart(clamped.start);
        setTrimEnd(clamped.end);
      }
    }
  };

  const syncCaptions = (next: CaptionCue[]) => {
    setCaptions(next);
    if (clip) onUpdateTakeCaptions(clip.id, next);
  };

  const handleGenerateCaptions = () => {
    if (!clip) return;
    const generated = generateCaptionsFromScript({
      script: teleprompterScript,
      slides,
      segments: clip.performanceSummary?.segments,
      totalDurationSec: Math.max(0.5, duration || clip.durationSec),
    });
    syncCaptions(generated);
    setExportError(null);
    setExportSuccessNote(
      generated.length > 0
        ? `Generated ${generated.length} timed karaoke cues from script & slides.`
        : 'Add slide notes or teleprompter script first, or add a cue manually.'
    );
  };

  const handleDownloadSubtitleFile = async (format: 'srt' | 'vtt') => {
    if (!clip) return;
    setExportError(null);
    const remapped = remapCaptionsForKeptSegments(captions, timelineSummary.keptSegments);
    if (remapped.length === 0) {
      setExportError('Add or generate at least one subtitle cue before exporting.');
      return;
    }
    const content = format === 'srt' ? formatSrt(remapped) : formatVtt(remapped);
    const mime = format === 'srt' ? 'application/x-subrip;charset=utf-8' : 'text/vtt;charset=utf-8';
    const stamp = new Date(clip.createdAt).toISOString().slice(0, 19).replace(/[:T]/g, '-');
    const filename = `ntk-cam-studio-captions-${stamp}.${format}`;
    await saveBlobToDevice(new Blob([content], { type: mime }), filename);
    setExportSuccessNote(`Downloaded ${filename}`);
  };

  const handleExportVideo = async () => {
    if (!clip || isExporting) return;
    setIsExporting(true);
    setExportError(null);
    setExportSuccessNote(null);
    setExportProgress(2);
    setExportStage('Preparing export…');

    try {
      const remappedCues = remapCaptionsForKeptSegments(captions, timelineSummary.keptSegments);
      const shouldBurn = burnCaptions && remappedCues.length > 0 && selectedFormat !== 'wav';
      const result = await exportRecordedClip({
        clip,
        format: selectedFormat,
        resolution: selectedResolution,
        trimStart,
        trimEnd,
        keptSegments: timelineSummary.keptSegments,
        captions: remappedCues,
        burnCaptions: shouldBurn,
        captionStyle: shouldBurn ? captionStyle : undefined,
        onProgress: (pct, stage) => {
          setExportProgress(pct);
          if (stage) setExportStage(stage);
        },
      });

      const stamp = new Date(clip.createdAt).toISOString().slice(0, 19).replace(/[:T]/g, '-');
      const filename = `ntk-cam-studio-${stamp}.${result.extension}`;
      await saveBlobToDevice(result.blob, filename);
      setLastExportedFile({ blob: result.blob, filename });

      let srtNote = '';
      if (
        downloadSrtWithVideo &&
        remappedCues.length > 0 &&
        selectedFormat !== 'wav' &&
        selectedFormat !== 'gif'
      ) {
        const srtFilename = buildSidecarSrtFilename(filename);
        const srtBlob = new Blob([formatSrt(remappedCues)], {
          type: 'application/x-subrip;charset=utf-8',
        });
        await saveBlobToDevice(srtBlob, srtFilename);
        srtNote = ` + ${srtFilename}`;
      }

      setExportSuccessNote(`Exported ${filename}${srtNote}`);
      onExportComplete(clip.id);
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'Export failed.');
    } finally {
      setIsExporting(false);
    }
  };

  const effectiveDuration = Math.max(0.2, timelineSummary.editedDuration);
  const outputDims = clip
    ? selectedFormat === 'wav'
      ? { width: 0, height: 0 }
      : selectedFormat === 'gif'
        ? computeGifDimensions(clip.aspectRatio, selectedResolution)
        : getCanvasDimensions(clip.aspectRatio, selectedResolution)
    : { width: 1920, height: 1080 };

  const estimatedMb = clip
    ? `~${estimateExportSizeMb(effectiveDuration, selectedFormat, selectedResolution).toFixed(1)}`
    : '0.0';

  return (
    <div
      data-testid="takes-export-workspace"
      className="flex-1 min-h-0 px-3 sm:px-4 pb-3 pt-1.5 overflow-hidden"
    >
      <div className="h-full max-w-[1440px] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-3 min-h-0">
        {/* Column 1: Persistent Takes Library + Multi-Take Stitcher */}
        <section className="lg:col-span-3 elevated-card rounded-2xl flex flex-col min-h-0 overflow-hidden">
          <div className="px-3.5 py-3 border-b border-[var(--border-hairline)] flex items-center justify-between gap-2 shrink-0">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <Film className="w-4 h-4 text-[var(--accent-brand)] shrink-0" />
                <h2 className="font-display text-xs font-bold text-[var(--text-primary)] truncate">
                  Takes Library ({takes.length})
                </h2>
              </div>
              <div className="flex items-center gap-1 mt-0.5 text-[10px] font-mono text-[var(--text-muted)]">
                <HardDrive className="w-3 h-3 text-emerald-500 shrink-0" />
                <span data-testid="takes-storage-badge">IndexedDB · {totalStorageLabel}</span>
              </div>
            </div>
          </div>

          {/* Stitch Takes & Intro/Outro Bumpers */}
          {takes.length > 0 && (
            <div className="p-2.5 border-b border-[var(--border-hairline)] bg-[var(--bg-well)]/45 shrink-0">
              <button
                type="button"
                data-testid="toggle-stitch-panel-btn"
                onClick={() => setStitchOpen((v) => !v)}
                className={`w-full h-8 px-2.5 rounded-xl border text-[11px] font-semibold inline-flex items-center justify-between transition-colors ${
                  stitchOpen
                    ? 'studio-btn-active border-transparent'
                    : 'recessed-well studio-btn text-[var(--text-primary)]'
                }`}
              >
                <span className="inline-flex items-center gap-1.5 truncate">
                  <Combine className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Stitch &amp; Bumpers</span>
                </span>
                <span className="font-mono text-[10px] opacity-80">
                  {stitchOpen ? 'Hide' : 'Open'}
                </span>
              </button>

              {stitchOpen && (
                <div
                  data-testid="stitch-builder-panel"
                  className="mt-2.5 p-2.5 rounded-xl elevated-card space-y-2.5"
                >
                  <label className="flex items-center justify-between text-[11px] font-semibold text-[var(--text-primary)] cursor-pointer">
                    <span>Intro Bumper ({introBumper.durationSec}s)</span>
                    <input
                      type="checkbox"
                      checked={introBumper.enabled}
                      onChange={(e) =>
                        setIntroBumper((p) => ({ ...p, enabled: e.target.checked }))
                      }
                      className="accent-indigo-600 cursor-pointer"
                    />
                  </label>
                  {introBumper.enabled && (
                    <input
                      type="text"
                      value={introBumper.title}
                      onChange={(e) => setIntroBumper((p) => ({ ...p, title: e.target.value }))}
                      placeholder="Intro title"
                      className="w-full h-7 px-2 rounded-lg recessed-well text-[11px] text-[var(--text-primary)]"
                    />
                  )}

                  <div className="space-y-1 max-h-24 overflow-y-auto studio-scroll">
                    {takes.map((t, idx) => {
                      const pos = stitchOrderIds.indexOf(t.id);
                      const included = pos >= 0;
                      const label = t.label?.trim() || `Take ${takes.length - idx}`;
                      return (
                        <div
                          key={t.id}
                          className="flex items-center justify-between gap-1 px-2 py-1 rounded-lg recessed-well text-[11px]"
                        >
                          <label className="flex items-center gap-1.5 min-w-0 flex-1 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={included}
                              onChange={() =>
                                setStitchOrderIds((prev) =>
                                  prev.includes(t.id)
                                    ? prev.filter((id) => id !== t.id)
                                    : [...prev, t.id]
                                )
                              }
                              className="accent-indigo-600 cursor-pointer"
                            />
                            <span className="truncate text-[var(--text-primary)]">
                              {included ? `#${pos + 1} · ` : ''}
                              {label}
                            </span>
                          </label>
                          {included && (
                            <div className="flex items-center gap-0.5 shrink-0">
                              <button
                                type="button"
                                disabled={pos === 0}
                                onClick={() =>
                                  setStitchOrderIds((prev) => {
                                    const copy = [...prev];
                                    const [m] = copy.splice(pos, 1);
                                    copy.splice(pos - 1, 0, m);
                                    return copy;
                                  })
                                }
                                className="w-5 h-5 rounded studio-btn flex items-center justify-center disabled:opacity-30"
                              >
                                <ArrowUp className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                disabled={pos === stitchOrderIds.length - 1}
                                onClick={() =>
                                  setStitchOrderIds((prev) => {
                                    const copy = [...prev];
                                    const [m] = copy.splice(pos, 1);
                                    copy.splice(pos + 1, 0, m);
                                    return copy;
                                  })
                                }
                                className="w-5 h-5 rounded studio-btn flex items-center justify-center disabled:opacity-30"
                              >
                                <ArrowDown className="w-3 h-3" />
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  <label className="flex items-center justify-between text-[11px] font-semibold text-[var(--text-primary)] cursor-pointer">
                    <span>Outro Bumper ({outroBumper.durationSec}s)</span>
                    <input
                      type="checkbox"
                      checked={outroBumper.enabled}
                      onChange={(e) =>
                        setOutroBumper((p) => ({ ...p, enabled: e.target.checked }))
                      }
                      className="accent-indigo-600 cursor-pointer"
                    />
                  </label>

                  {stitchError && <p className="text-[11px] text-rose-500">{stitchError}</p>}

                  {stitching ? (
                    <div className="space-y-1">
                      <div className="flex justify-between text-[10px] font-mono text-[var(--text-muted)]">
                        <span className="truncate">{stitchStage}</span>
                        <span>{stitchProgress}%</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-black/20 overflow-hidden">
                        <div
                          className="h-full bg-[var(--accent-brand)] transition-all"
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
                      className="w-full h-8 rounded-lg studio-btn-active text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-45"
                    >
                      <Combine className="w-3.5 h-3.5" />
                      <span>
                        Stitch ({formatTimecode(stitchPlan.totalDurationSec, true)})
                      </span>
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Takes Cards */}
          <div className="flex-1 min-h-0 overflow-y-auto p-2.5 space-y-2 studio-scroll">
            {takes.length === 0 ? (
              <div className="p-6 rounded-2xl recessed-well text-center space-y-3 my-4">
                <Film className="w-8 h-8 text-[var(--text-muted)] mx-auto opacity-60" />
                <div className="space-y-1">
                  <p className="text-xs font-bold text-[var(--text-primary)]">No takes yet</p>
                  <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">
                    Record on the Stage and your takes will automatically appear here for silence
                    cleanup, karaoke captions, and export.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onGoToStage}
                  className="h-8 px-3.5 rounded-xl studio-btn-active text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <MonitorPlay className="w-3.5 h-3.5" />
                  <span>Go to Stage</span>
                </button>
              </div>
            ) : (
              takes.map((take, idx) => {
                const isSelected = clip?.id === take.id;
                const title = take.label?.trim() || `Take ${takes.length - idx}`;
                const sizeMb = (take.blob.size / (1024 * 1024)).toFixed(2);
                const pacingScore = take.performanceSummary?.pacingScorePct ?? null;

                return (
                  <div
                    key={take.id}
                    data-testid={`take-card-${take.id}`}
                    onClick={() => onSelectTake(take.id)}
                    className={`rounded-xl border p-2.5 space-y-2 cursor-pointer transition-all ${
                      isSelected
                        ? 'bg-[var(--accent-brand-soft)] border-[var(--accent-brand-border)]'
                        : 'recessed-well border-transparent hover:border-[var(--border-strong)]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        {editingId === take.id ? (
                          <div
                            className="flex items-center gap-1"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <input
                              type="text"
                              value={draftLabel}
                              onChange={(e) => setDraftLabel(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') commitRename(take.id);
                                if (e.key === 'Escape') setEditingId(null);
                              }}
                              autoFocus
                              className="flex-1 min-w-0 h-6 px-2 rounded-md elevated-card text-xs text-[var(--text-primary)]"
                            />
                            <button
                              type="button"
                              onClick={() => commitRename(take.id)}
                              className="w-6 h-6 rounded-md studio-btn-active flex items-center justify-center"
                            >
                              <Check className="w-3 h-3" />
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center gap-1">
                            <span className="text-xs font-bold text-[var(--text-primary)] truncate">
                              {title}
                            </span>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setEditingId(take.id);
                                setDraftLabel(title);
                              }}
                              aria-label={`Rename ${title}`}
                              className="w-5 h-5 rounded studio-btn text-[var(--text-muted)] flex items-center justify-center"
                            >
                              <Pencil className="w-2.5 h-2.5" />
                            </button>
                          </div>
                        )}
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-1 font-mono text-[10px] tabular-nums text-[var(--text-muted)]">
                          <span className="inline-flex items-center gap-0.5">
                            <Clock className="w-2.5 h-2.5" />
                            {formatTimecode(take.durationSec, true)}
                          </span>
                          <span>
                            {take.width}×{take.height}
                          </span>
                          <span>{sizeMb} MB</span>
                        </div>
                      </div>
                      {pacingScore !== null && (
                        <span className="px-1.5 py-0.5 rounded-md bg-[var(--signal-emerald-soft)] text-emerald-700 dark:text-emerald-300 font-mono text-[9px] font-bold shrink-0">
                          {pacingScore}%
                        </span>
                      )}
                    </div>

                    <div
                      className="flex items-center justify-between gap-1 pt-1 border-t border-[var(--border-hairline)]"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => onQuickShareTake(take)}
                        className="h-6 px-2 rounded-lg studio-btn text-[10px] font-semibold text-[var(--text-muted)] inline-flex items-center gap-1"
                      >
                        <Share2 className="w-3 h-3" />
                        <span>Share</span>
                      </button>
                      <button
                        type="button"
                        data-testid={`delete-take-btn-${take.id}`}
                        onClick={() => onDeleteTake(take.id)}
                        aria-label={`Delete ${title}`}
                        className="w-6 h-6 rounded-lg studio-btn text-[var(--text-muted)] hover:text-rose-500 flex items-center justify-center"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* Column 2: Video Preview with Live Karaoke Captions + Interactive Waveform Silence Cleanup */}
        <section className="lg:col-span-6 elevated-card rounded-2xl flex flex-col min-h-0 overflow-hidden">
          {!clip ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-3">
              <div className="w-14 h-14 rounded-2xl recessed-well flex items-center justify-center text-[var(--accent-brand)]">
                <Film className="w-7 h-7" />
              </div>
              <h3 className="font-display text-base font-bold text-[var(--text-primary)]">
                Ready for Your First Take
              </h3>
              <p className="text-xs text-[var(--text-muted)] max-w-sm leading-relaxed">
                Hit the crimson Record button on the Stage. Finished takes automatically load here
                with waveform silence cleanup, karaoke captions, and 4K multi-format export.
              </p>
              <button
                type="button"
                onClick={onGoToStage}
                className="h-9 px-4 rounded-xl studio-btn-active text-xs font-semibold inline-flex items-center gap-2"
              >
                <MonitorPlay className="w-4 h-4" />
                <span>Return to Stage</span>
              </button>
            </div>
          ) : (
            <>
              {/* Video Header Bar */}
              <div className="px-4 py-2.5 border-b border-[var(--border-hairline)] flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-display text-xs font-bold text-[var(--text-primary)] truncate">
                    {clip.label || 'Active Take'}
                  </span>
                  <span className="px-2 py-0.5 rounded-md recessed-well font-mono text-[10px] tabular-nums text-[var(--text-muted)]">
                    {formatTimecode(effectiveDuration, true)} final
                  </span>
                  {timelineSummary.savedDuration > 0.05 && (
                    <span className="px-2 py-0.5 rounded-md bg-[var(--signal-amber-soft)] text-amber-700 dark:text-amber-300 font-mono text-[10px] font-semibold tabular-nums">
                      -{formatTimecode(timelineSummary.savedDuration, true)} cut
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setSkipCutsInPreview((v) => !v)}
                    className={`h-7 px-2.5 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 ${
                      skipCutsInPreview
                        ? 'studio-pill-active'
                        : 'recessed-well studio-btn text-[var(--text-muted)]'
                    }`}
                  >
                    {skipCutsInPreview ? (
                      <Eye className="w-3 h-3" />
                    ) : (
                      <EyeOff className="w-3 h-3" />
                    )}
                    <span>Skip Cuts</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const video = videoRef.current;
                      if (!video) return;
                      const firstStart = timelineSummary.keptSegments[0]?.start ?? trimStart;
                      video.currentTime = firstStart;
                      setCurrentTime(firstStart);
                      void video.play().catch(() => {});
                    }}
                    className="h-7 px-2.5 rounded-lg studio-btn-active text-[11px] font-semibold inline-flex items-center gap-1"
                  >
                    <Play className="w-3 h-3" />
                    <span>Play Edited</span>
                  </button>
                </div>
              </div>

              {/* Center Video Viewport + Live Burned-in Karaoke Caption Preview */}
              <div className="flex-1 min-h-0 p-4 flex flex-col gap-3 overflow-y-auto studio-scroll">
                <div className="relative w-full aspect-video rounded-[16px] overflow-hidden bg-black stage-frame-shell shrink-0">
                  {clip.blob.size > 0 ? (
                    <video
                      ref={videoRef}
                      src={clip.url}
                      controls
                      playsInline
                      onLoadedMetadata={handleLoadedMetadata}
                      onTimeUpdate={handleTimeUpdate}
                      style={{
                        ...activeVideoZoomCss,
                        transition: 'transform 180ms ease-out',
                      }}
                      className="w-full h-full object-contain bg-black"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-center px-6 bg-[#0B0C10]">
                      <Film className="w-8 h-8 text-[var(--text-muted)] opacity-60" />
                      <p className="text-xs font-semibold text-[#F4F4F6]">
                        Recording preview unavailable (empty media stream)
                      </p>
                      <p className="text-[11px] text-[#8E95A5] max-w-xs">
                        Record for at least 1–2 seconds with an active stage or camera to generate a playable take.
                      </p>
                    </div>
                  )}

                  {/* Active Zoom / Chapter Telemetry Pill on Preview */}
                  {(activeZoomTransform.scale > 1.01 || activeChapter) && (
                    <div className="pointer-events-none absolute top-3 left-3 flex items-center gap-1.5 z-10">
                      {activeChapter && (
                        <span className="px-2.5 py-1 rounded-full bg-black/75 border border-white/15 text-[10px] font-semibold text-white">
                          {activeChapter.title}
                        </span>
                      )}
                      {activeZoomTransform.scale > 1.01 && (
                        <span
                          data-testid="takes-active-zoom-badge"
                          className="px-2.5 py-1 rounded-full bg-[var(--accent-brand)]/90 text-[10px] font-mono font-bold text-white tabular-nums"
                        >
                          Zoom {activeZoomTransform.scale.toFixed(2)}×
                        </span>
                      )}
                    </div>
                  )}

                  {/* Optional Non-Destructive Webcam Bubble Reframe Guide */}
                  {showReframeGuide && takeMetadata && (
                    <div
                      data-testid="takes-reframe-guide"
                      aria-hidden="true"
                      className="pointer-events-none absolute border-2 border-dashed border-sky-400/90 bg-sky-400/15 shadow-lg flex items-center justify-center"
                      style={{
                        width: `${Math.round(takeMetadata.reframeBubble.scale * 100)}%`,
                        aspectRatio: '1 / 1',
                        left: `${Math.round(takeMetadata.reframeBubble.x * 100)}%`,
                        top: `${Math.round(takeMetadata.reframeBubble.y * 100)}%`,
                        transform: 'translate(-50%, -50%)',
                        borderRadius:
                          takeMetadata.reframeBubble.shape === 'circle'
                            ? '9999px'
                            : takeMetadata.reframeBubble.shape === 'rounded'
                              ? '18px'
                              : '4px',
                      }}
                    >
                      <span className="px-1.5 py-0.5 rounded bg-black/75 text-[9px] font-mono text-sky-200">
                        CAM {Math.round(takeMetadata.reframeBubble.scale * 100)}%
                      </span>
                    </div>
                  )}

                  {/* Live Burned-In Karaoke Caption Overlay */}
                  {burnCaptions && activePreviewCaptionState && (
                    <div
                      data-testid="live-karaoke-caption-preview"
                      className={`pointer-events-none absolute inset-x-4 flex justify-center ${
                        captionStyle.position === 'top'
                          ? 'top-4'
                          : captionStyle.position === 'center'
                            ? 'top-1/2 -translate-y-1/2'
                            : 'bottom-16'
                      }`}
                    >
                      <div
                        className="px-3.5 py-2 rounded-xl text-center max-w-[90%] shadow-xl backdrop-blur-xs"
                        style={{
                          backgroundColor: `rgba(11, 12, 16, ${captionStyle.bgOpacity})`,
                          color: captionStyle.textColor,
                          fontSize:
                            captionStyle.fontSize === 'sm'
                              ? '13px'
                              : captionStyle.fontSize === 'lg'
                                ? '18px'
                                : '15px',
                          fontWeight: 700,
                        }}
                      >
                        {captionStyle.karaokeHighlight
                          ? activePreviewCaptionState.words.map((word, idx) => {
                              const isCurrent = idx === activePreviewCaptionState.activeWordIndex;
                              const isSpoken = idx < activePreviewCaptionState.activeWordIndex;
                              return (
                                <span
                                  key={`${word}-${idx}`}
                                  style={{
                                    color: isCurrent
                                      ? captionStyle.highlightColor
                                      : isSpoken
                                        ? '#ffffff'
                                        : 'rgba(244,244,246,0.68)',
                                  }}
                                >
                                  {word}
                                  {idx < activePreviewCaptionState.words.length - 1 ? ' ' : ''}
                                </span>
                              );
                            })
                          : activePreviewCaptionState.cue.text}
                      </div>
                    </div>
                  )}
                </div>

                {/* Interactive Waveform Silence Cleanup Track */}
                <div className="rounded-2xl recessed-well p-3 space-y-2.5 shrink-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Scissors className="w-3.5 h-3.5 text-amber-500" />
                      <span className="text-xs font-bold text-[var(--text-primary)]">
                        Waveform Silence Cleanup
                      </span>
                      {isAnalyzingAudio && (
                        <span className="inline-flex items-center gap-1 text-[10px] text-[var(--text-muted)]">
                          <Loader2 className="w-3 h-3 animate-spin" />
                          Analyzing…
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        data-testid="clean-silences-btn"
                        onClick={handleOneClickCleanSilences}
                        className="h-7 px-2.5 rounded-lg bg-[var(--signal-amber-soft)] border border-amber-500/35 text-amber-700 dark:text-amber-300 text-[11px] font-bold inline-flex items-center gap-1 hover:brightness-110 transition-all"
                      >
                        <Sparkles className="w-3 h-3" />
                        <span>Clean Silences</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          const next = !autoDetectRepetitions;
                          setAutoDetectRepetitions(next);
                          runRepetitionDetection(repetitionRules, next);
                        }}
                        aria-pressed={autoDetectRepetitions}
                        className={`h-7 px-2 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 ${
                          autoDetectRepetitions
                            ? 'studio-pill-active'
                            : 'elevated-card studio-btn text-[var(--text-muted)]'
                        }`}
                      >
                        <Repeat className="w-3 h-3" />
                        <span>Retakes</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleAddManualCut}
                        className="h-7 px-2 rounded-lg elevated-card studio-btn text-[11px] font-semibold inline-flex items-center gap-1"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Manual Cut</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          hasUserTrimmedRef.current = false;
                          setTrimStart(0);
                          setTrimEnd(duration);
                          setCuts([]);
                          setAutoRemoveSilences(false);
                          setAutoDetectRepetitions(false);
                        }}
                        aria-label="Reset timeline edits"
                        className="h-7 w-7 rounded-lg elevated-card studio-btn text-[var(--text-muted)] flex items-center justify-center"
                      >
                        <RotateCcw className="w-3 h-3" />
                      </button>
                    </div>
                  </div>

                  <WaveformTimeline
                    waveformPeaks={audioAnalysis?.waveformPeaks ?? []}
                    hasAudio={Boolean(audioAnalysis?.hasAudibleSignal)}
                    duration={duration}
                    currentTime={currentTime}
                    trimStart={trimStart}
                    trimEnd={trimEnd}
                    cuts={cuts}
                    selectedCutId={selectedCutId}
                    onSeek={handleSeek}
                    onSelectCut={(id) => setSelectedCutId(id)}
                  />

                  {/* Silence Threshold & Trim Quick Controls */}
                  <div className="grid grid-cols-3 gap-2.5 pt-1 text-[10px]">
                    <div className="space-y-1">
                      <div className="flex justify-between font-mono text-[var(--text-muted)]">
                        <span>Silence Gate</span>
                        <span>{silenceRules.thresholdDb} dB</span>
                      </div>
                      <input
                        type="range"
                        min={-55}
                        max={-18}
                        step={1}
                        value={silenceRules.thresholdDb}
                        onChange={(e) => {
                          const next = {
                            ...silenceRules,
                            thresholdDb: parseInt(e.target.value, 10),
                          };
                          setSilenceRules(next);
                          if (autoRemoveSilences) runSilenceDetection(next, true);
                        }}
                        className="w-full studio-slider"
                      />
                    </div>
                    <div className="space-y-1">
                      <div className="flex justify-between font-mono text-[var(--text-muted)]">
                        <span>Trim In</span>
                        <span>{formatTimecode(trimStart, true)}</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={Math.max(0.5, duration)}
                        step={0.1}
                        value={trimStart}
                        onChange={(e) => {
                          hasUserTrimmedRef.current = true;
                          const clamped = clampTrimRange(
                            parseFloat(e.target.value),
                            trimEnd,
                            duration,
                            0.5
                          );
                          setTrimStart(clamped.start);
                          setTrimEnd(clamped.end);
                          handleSeek(clamped.start);
                        }}
                        className="w-full studio-slider"
                      />
                    </div>
                    <div className="space-y-1">
                      <div className="flex justify-between font-mono text-[var(--text-muted)]">
                        <span>Trim Out</span>
                        <span>{formatTimecode(trimEnd, true)}</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={Math.max(0.5, duration)}
                        step={0.1}
                        value={trimEnd}
                        onChange={(e) => {
                          hasUserTrimmedRef.current = true;
                          const clamped = clampTrimRange(
                            trimStart,
                            parseFloat(e.target.value),
                            duration,
                            0.5
                          );
                          setTrimStart(clamped.start);
                          setTrimEnd(clamped.end);
                        }}
                        className="w-full studio-slider"
                      />
                    </div>
                  </div>

                  {/* Active Silence / Retake Cut Pills */}
                  {cuts.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {cuts.map((cut) => (
                        <button
                          key={cut.id}
                          type="button"
                          onClick={() =>
                            setCuts((prev) =>
                              prev.map((c) =>
                                c.id === cut.id ? { ...c, enabled: !c.enabled } : c
                              )
                            )
                          }
                          className={`px-2 py-0.5 rounded-md font-mono text-[10px] font-semibold border transition-colors ${
                            cut.enabled
                              ? 'bg-[var(--signal-amber-soft)] border-amber-500/35 text-amber-700 dark:text-amber-300'
                              : 'elevated-card text-[var(--text-muted)] line-through opacity-60'
                          }`}
                        >
                          {cut.label} ({formatTimecode(cut.start, true)}–{formatTimecode(cut.end, true)})
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </>
          )}
        </section>

        {/* Column 3: Right Tabbed Panel — Edit | Pacing | Captions | Export */}
        <section className="lg:col-span-3 elevated-card rounded-2xl flex flex-col min-h-0 overflow-hidden">
          <div
            role="tablist"
            aria-label="Post-production inspector"
            className="grid grid-cols-4 gap-1 p-2 border-b border-[var(--border-hairline)] shrink-0"
          >
            <button
              type="button"
              role="tab"
              data-testid="takes-tab-edit"
              aria-selected={rightTab === 'edit'}
              onClick={() => setRightTab('edit')}
              className={`h-8 rounded-xl text-[11px] font-semibold inline-flex items-center justify-center gap-1 transition-all ${
                rightTab === 'edit'
                  ? 'studio-btn-active'
                  : 'studio-btn text-[var(--text-muted)]'
              }`}
            >
              <Sliders className="w-3.5 h-3.5 shrink-0" />
              <span>Edit</span>
            </button>

            <button
              type="button"
              role="tab"
              data-testid="takes-tab-pacing"
              aria-selected={rightTab === 'pacing'}
              onClick={() => setRightTab('pacing')}
              className={`h-8 rounded-xl text-[11px] font-semibold inline-flex items-center justify-center gap-1 transition-all ${
                rightTab === 'pacing'
                  ? 'studio-btn-active'
                  : 'studio-btn text-[var(--text-muted)]'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5 shrink-0" />
              <span>Pacing</span>
            </button>

            <button
              type="button"
              role="tab"
              data-testid="takes-tab-captions"
              aria-selected={rightTab === 'captions'}
              onClick={() => setRightTab('captions')}
              className={`h-8 rounded-xl text-[11px] font-semibold inline-flex items-center justify-center gap-1 transition-all ${
                rightTab === 'captions'
                  ? 'studio-btn-active'
                  : 'studio-btn text-[var(--text-muted)]'
              }`}
            >
              <Subtitles className="w-3.5 h-3.5 shrink-0" />
              <span>Captions</span>
            </button>

            <button
              type="button"
              role="tab"
              data-testid="takes-tab-export"
              aria-selected={rightTab === 'export'}
              onClick={() => setRightTab('export')}
              className={`h-8 rounded-xl text-[11px] font-semibold inline-flex items-center justify-center gap-1 transition-all ${
                rightTab === 'export'
                  ? 'studio-btn-active'
                  : 'studio-btn text-[var(--text-muted)]'
              }`}
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              <span>Export</span>
            </button>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto p-3.5 space-y-3.5 studio-scroll">
            {!clip ? (
              <p className="text-xs text-[var(--text-muted)] text-center py-8">
                Select or record a take to edit chapters, zoom keyframes, pacing, captions, and export.
              </p>
            ) : rightTab === 'edit' && takeMetadata ? (
              <div className="space-y-3.5" data-testid="takes-edit-panel">
                {/* 1. Slide Chapters */}
                <div className="rounded-xl recessed-well p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-[var(--text-primary)]">
                      Chapters ({takeMetadata.chapters.length})
                    </span>
                    <button
                      type="button"
                      data-testid="add-chapter-btn"
                      onClick={() => {
                        const nextChapter = {
                          id: `ch-${Date.now()}`,
                          title: `Chapter ${takeMetadata.chapters.length + 1}`,
                          timeSec: Number(currentTime.toFixed(2)),
                        };
                        persistTakeMetadata({
                          chapters: upsertTakeChapter(takeMetadata.chapters, nextChapter),
                        });
                      }}
                      className="h-6 px-2 rounded-lg elevated-card studio-btn text-[10px] font-semibold inline-flex items-center gap-1"
                    >
                      <BookmarkPlus className="w-3 h-3 text-[var(--accent-brand)]" />
                      <span>+ Chapter</span>
                    </button>
                  </div>

                  {takeMetadata.chapters.length === 0 ? (
                    <p className="text-[10px] text-[var(--text-muted)]">
                      Add chapter markers to jump between sections or export structured timelines.
                    </p>
                  ) : (
                    <div className="space-y-1.5">
                      {takeMetadata.chapters.map((ch) => {
                        const isActive = activeChapter?.id === ch.id;
                        return (
                          <div
                            key={ch.id}
                            className={`p-1.5 rounded-lg border flex items-center gap-1.5 ${
                              isActive
                                ? 'studio-pill-active'
                                : 'elevated-card border-[var(--border-hairline)]'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => handleSeek(ch.timeSec)}
                              className="px-1.5 py-0.5 rounded bg-black/15 font-mono text-[10px] tabular-nums shrink-0"
                              title="Jump to chapter"
                            >
                              {formatTimecode(ch.timeSec, true)}
                            </button>
                            <input
                              type="text"
                              value={ch.title}
                              onChange={(e) =>
                                persistTakeMetadata({
                                  chapters: upsertTakeChapter(takeMetadata.chapters, {
                                    ...ch,
                                    title: e.target.value,
                                  }),
                                })
                              }
                              className="flex-1 min-w-0 bg-transparent text-[11px] font-medium text-[var(--text-primary)] outline-none"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                persistTakeMetadata({
                                  chapters: deleteTakeChapter(takeMetadata.chapters, ch.id),
                                })
                              }
                              aria-label={`Delete chapter ${ch.title}`}
                              className="text-[var(--text-muted)] hover:text-rose-500 shrink-0"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* 2. Editable Zoom Keyframes */}
                <div className="rounded-xl recessed-well p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-[var(--text-primary)] inline-flex items-center gap-1.5">
                      <Focus className="w-3.5 h-3.5 text-[var(--accent-brand)]" />
                      <span>Zoom Keyframes ({takeMetadata.zoomKeyframes.length})</span>
                    </span>
                    <button
                      type="button"
                      data-testid="add-zoom-keyframe-btn"
                      onClick={() => {
                        const kf = createZoomKeyframe({
                          startSec: Number(currentTime.toFixed(2)),
                          endSec: Number(
                            Math.min(Math.max(0.6, duration), currentTime + 2.5).toFixed(2)
                          ),
                          x: 0.5,
                          y: 0.5,
                          scale: 1.5,
                          label: `Focus #${takeMetadata.zoomKeyframes.length + 1}`,
                        });
                        persistTakeMetadata({
                          zoomKeyframes: upsertZoomKeyframe(takeMetadata.zoomKeyframes, kf),
                        });
                        handleSeek(kf.startSec);
                      }}
                      className="h-6 px-2 rounded-lg elevated-card studio-btn text-[10px] font-semibold inline-flex items-center gap-1"
                    >
                      <Plus className="w-3 h-3 text-[var(--accent-brand)]" />
                      <span>+ Focus</span>
                    </button>
                  </div>

                  {takeMetadata.zoomKeyframes.length === 0 ? (
                    <p className="text-[10px] text-[var(--text-muted)]">
                      Click the Stage during Smart Auto-Zoom recording or add focus keyframes here to ease zoom during playback.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {takeMetadata.zoomKeyframes.map((kf) => (
                        <div
                          key={kf.id}
                          className="p-2 rounded-lg elevated-card border border-[var(--border-hairline)] space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleSeek(kf.startSec)}
                              className="font-mono text-[10px] text-[var(--accent-brand)] font-semibold tabular-nums hover:underline"
                            >
                              {formatTimecode(kf.startSec, true)} → {formatTimecode(kf.endSec, true)}
                            </button>
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono text-[10px] font-bold text-[var(--text-primary)] tabular-nums">
                                {kf.scale.toFixed(2)}×
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  persistTakeMetadata({
                                    zoomKeyframes: deleteZoomKeyframe(
                                      takeMetadata.zoomKeyframes,
                                      kf.id
                                    ),
                                  })
                                }
                                aria-label="Delete zoom keyframe"
                                className="text-[var(--text-muted)] hover:text-rose-500"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          </div>

                          <input
                            type="range"
                            min={1.15}
                            max={2.2}
                            step={0.05}
                            value={kf.scale}
                            onChange={(e) =>
                              persistTakeMetadata({
                                zoomKeyframes: upsertZoomKeyframe(takeMetadata.zoomKeyframes, {
                                  ...kf,
                                  scale: parseFloat(e.target.value),
                                }),
                              })
                            }
                            className="w-full studio-slider"
                          />

                          <div className="grid grid-cols-5 gap-1">
                            {ZOOM_FOCUS_PRESETS.map((pt) => {
                              const activePt =
                                Math.abs(kf.x - pt.x) < 0.08 && Math.abs(kf.y - pt.y) < 0.08;
                              return (
                                <button
                                  key={pt.id}
                                  type="button"
                                  onClick={() =>
                                    persistTakeMetadata({
                                      zoomKeyframes: upsertZoomKeyframe(
                                        takeMetadata.zoomKeyframes,
                                        { ...kf, x: pt.x, y: pt.y }
                                      ),
                                    })
                                  }
                                  className={`h-6 rounded text-[9px] font-semibold border transition-colors ${
                                    activePt
                                      ? 'studio-pill-active'
                                      : 'recessed-well text-[var(--text-muted)]'
                                  }`}
                                >
                                  {pt.label}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* 3. Non-Destructive Webcam Bubble Reframe Metadata */}
                <div className="rounded-xl recessed-well p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-[var(--text-primary)]">
                      Bubble Reframe Spec
                    </span>
                    <button
                      type="button"
                      data-testid="toggle-reframe-guide-btn"
                      onClick={() => setShowReframeGuide((v) => !v)}
                      className={`h-6 px-2 rounded-lg border text-[10px] font-semibold ${
                        showReframeGuide
                          ? 'studio-pill-active'
                          : 'elevated-card studio-btn text-[var(--text-muted)]'
                      }`}
                    >
                      {showReframeGuide ? 'Hide Guide' : 'Show Guide'}
                    </button>
                  </div>

                  <div className="grid grid-cols-3 gap-1">
                    {(['circle', 'rounded', 'square'] as WebcamShape[]).map((shape) => (
                      <button
                        key={shape}
                        type="button"
                        onClick={() =>
                          persistTakeMetadata({
                            reframeBubble: { ...takeMetadata.reframeBubble, shape },
                          })
                        }
                        className={`h-7 rounded-lg border text-[10px] font-semibold capitalize ${
                          takeMetadata.reframeBubble.shape === shape
                            ? 'studio-pill-active'
                            : 'elevated-card text-[var(--text-muted)]'
                        }`}
                      >
                        {shape}
                      </button>
                    ))}
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between font-mono text-[10px] text-[var(--text-muted)]">
                      <span>Bubble Size</span>
                      <span>{Math.round(takeMetadata.reframeBubble.scale * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={0.16}
                      max={0.44}
                      step={0.02}
                      value={takeMetadata.reframeBubble.scale}
                      onChange={(e) =>
                        persistTakeMetadata({
                          reframeBubble: {
                            ...takeMetadata.reframeBubble,
                            scale: parseFloat(e.target.value),
                          },
                        })
                      }
                      className="w-full studio-slider"
                    />
                  </div>

                  <div className="grid grid-cols-4 gap-1">
                    {BUBBLE_CORNER_PRESETS.map((corner) => (
                      <button
                        key={corner.id}
                        type="button"
                        onClick={() =>
                          persistTakeMetadata({
                            reframeBubble: {
                              ...takeMetadata.reframeBubble,
                              x: corner.x,
                              y: corner.y,
                            },
                          })
                        }
                        className="h-6 rounded-lg elevated-card studio-btn font-mono text-[10px] font-semibold"
                      >
                        {corner.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* 4. Non-Destructive Speaker / Transcript Notes */}
                <div className="rounded-xl recessed-well p-3 space-y-1.5">
                  <span className="block text-[11px] font-bold text-[var(--text-primary)]">
                    Take Notes
                  </span>
                  <textarea
                    rows={3}
                    value={takeMetadata.transcriptNotes}
                    onChange={(e) =>
                      persistTakeMetadata({ transcriptNotes: e.target.value })
                    }
                    placeholder="Notes or script summary saved alongside this take…"
                    className="w-full p-2 rounded-lg elevated-card text-[11px] text-[var(--text-primary)] resize-none outline-none"
                  />
                </div>
              </div>
            ) : rightTab === 'pacing' ? (
              effectivePerformanceSummary && (
                <PerformanceSummaryView summary={effectivePerformanceSummary} />
              )
            ) : rightTab === 'captions' ? (
              <div className="space-y-3">
                {/* Transcript & Filler Word Cleanup Card */}
                {normalizedCaptions.length > 0 && (
                  <div
                    data-testid="filler-cleanup-card"
                    className="rounded-xl recessed-well p-3 space-y-2 border border-[var(--border-hairline)]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-[var(--text-primary)] inline-flex items-center gap-1.5">
                        <Wand2 className="w-3.5 h-3.5 text-amber-500" />
                        <span>Transcript Filler Cleanup</span>
                      </span>
                      <span className="font-mono text-[10px] text-[var(--text-muted)] tabular-nums">
                        {fillerMatches.length > 0
                          ? `${fillerMatches.length} filler cues`
                          : 'Clean'}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        data-testid="clean-filler-text-btn"
                        disabled={fillerMatches.length === 0}
                        onClick={() => {
                          const cleanedCount = fillerMatches.length;
                          const cues = cleanFillersFromCaptions(normalizedCaptions);
                          syncCaptions(cues);
                          setFillerStatusNote(
                            cleanedCount > 0
                              ? `Removed filler words across ${cleanedCount} caption cue${cleanedCount === 1 ? '' : 's'}.`
                              : 'No filler words found.'
                          );
                        }}
                        className="h-7 px-2 rounded-lg elevated-card studio-btn text-[10px] font-semibold disabled:opacity-45"
                      >
                        Clean Filler Text
                      </button>
                      <button
                        type="button"
                        data-testid="cut-filler-segments-btn"
                        disabled={fillerMatches.length === 0}
                        onClick={() => {
                          const addedCuts = buildFillerCutRanges(normalizedCaptions);
                          if (addedCuts.length === 0) return;
                          updateCutsAndPersist((prev) =>
                            [...prev, ...addedCuts].sort((a, b) => a.start - b.start)
                          );
                          setSkipCutsInPreview(true);
                          setFillerStatusNote(
                            `Added ${addedCuts.length} non-destructive filler cut${addedCuts.length === 1 ? '' : 's'} to timeline.`
                          );
                        }}
                        className="h-7 px-2 rounded-lg bg-[var(--signal-amber-soft)] border border-amber-500/35 text-amber-700 dark:text-amber-300 text-[10px] font-semibold disabled:opacity-45"
                      >
                        Cut Fillers
                      </button>
                    </div>
                    {fillerStatusNote && (
                      <p className="text-[10px] text-[var(--accent-brand)]">{fillerStatusNote}</p>
                    )}
                  </div>
                )}
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    data-testid="generate-captions-btn"
                    onClick={handleGenerateCaptions}
                    className="flex-1 h-8 px-2.5 rounded-xl studio-btn-active text-[11px] font-semibold inline-flex items-center justify-center gap-1.5"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Auto-Generate</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const startSec = Number(Math.max(0, currentTime).toFixed(2));
                      const endSec = Number(Math.min(Math.max(0.5, duration), startSec + 2).toFixed(2));
                      syncCaptions([
                        ...captions,
                        {
                          id: `cue-${Date.now()}`,
                          startSec,
                          endSec: Math.max(startSec + 0.3, endSec),
                          text: 'New caption line',
                        },
                      ]);
                    }}
                    className="h-8 px-2.5 rounded-xl recessed-well studio-btn text-[11px] font-semibold inline-flex items-center gap-1"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Cue</span>
                  </button>
                </div>

                {/* Burn-In Karaoke Swatches & Options */}
                <div className="rounded-xl recessed-well p-3 space-y-2.5">
                  <label className="flex items-center justify-between text-xs font-semibold text-[var(--text-primary)] cursor-pointer">
                    <span>Burn-In Karaoke Captions</span>
                    <input
                      type="checkbox"
                      data-testid="burn-captions-toggle"
                      checked={burnCaptions}
                      onChange={(e) => setBurnCaptions(e.target.checked)}
                      className="accent-indigo-600 w-4 h-4 cursor-pointer"
                    />
                  </label>

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-[var(--text-muted)]">Karaoke Highlight</span>
                    <div className="flex items-center gap-1.5">
                      {KARAOKE_SWATCHES.map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          aria-label={`Karaoke highlight ${hex}`}
                          onClick={() =>
                            setCaptionStyle((prev) => ({
                              ...prev,
                              karaokeHighlight: true,
                              highlightColor: hex,
                            }))
                          }
                          className={`w-5 h-5 rounded-full border-2 transition-transform ${
                            captionStyle.highlightColor === hex
                              ? 'border-[var(--text-primary)] scale-115'
                              : 'border-transparent'
                          }`}
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5 pt-1">
                    <button
                      type="button"
                      data-testid="download-srt-btn"
                      onClick={() => void handleDownloadSubtitleFile('srt')}
                      className="h-7 rounded-lg elevated-card studio-btn font-mono text-[11px] font-semibold"
                    >
                      Download .SRT
                    </button>
                    <button
                      type="button"
                      data-testid="download-vtt-btn"
                      onClick={() => void handleDownloadSubtitleFile('vtt')}
                      className="h-7 rounded-lg elevated-card studio-btn font-mono text-[11px] font-semibold"
                    >
                      Download .VTT
                    </button>
                  </div>
                </div>

                {/* Caption Cue List */}
                <div className="space-y-1.5">
                  {normalizedCaptions.length === 0 ? (
                    <p className="text-[11px] text-[var(--text-muted)] text-center py-4">
                      Click Auto-Generate to build timed karaoke subtitles from your script &amp; slides.
                    </p>
                  ) : (
                    normalizedCaptions.map((cue) => (
                      <div key={cue.id} className="p-2 rounded-xl recessed-well space-y-1.5">
                        <div className="flex items-center justify-between font-mono text-[10px] text-[var(--text-muted)] tabular-nums">
                          <span>
                            {formatTimecode(cue.startSec, true)} → {formatTimecode(cue.endSec, true)}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              syncCaptions(captions.filter((c) => c.id !== cue.id))
                            }
                            aria-label="Delete caption cue"
                            className="text-[var(--text-muted)] hover:text-rose-500"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                        <input
                          type="text"
                          value={cue.text}
                          onChange={(e) =>
                            syncCaptions(
                              captions.map((c) =>
                                c.id === cue.id ? { ...c, text: e.target.value } : c
                              )
                            )
                          }
                          className="w-full h-7 px-2 rounded-lg elevated-card text-xs text-[var(--text-primary)]"
                        />
                      </div>
                    ))
                  )}
                </div>
              </div>
            ) : (
              /* Export Tab */
              <div className="space-y-3.5">
                <div className="space-y-1.5">
                  <span className="block text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Output Format
                  </span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {EXPORT_FORMAT_OPTIONS.map((opt) => {
                      const active = selectedFormat === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          data-testid={`export-format-${opt.id}`}
                          onClick={() => setSelectedFormat(opt.id)}
                          className={`py-2 px-2 rounded-xl border text-center transition-colors ${
                            active
                              ? 'studio-pill-active font-bold'
                              : 'recessed-well studio-btn text-[var(--text-primary)]'
                          }`}
                        >
                          <div className="font-mono text-xs font-bold uppercase">{opt.label}</div>
                          <div className="text-[9px] text-[var(--text-muted)] truncate">
                            {opt.badge}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {selectedFormat !== 'wav' && (
                  <div className="space-y-1.5">
                    <span className="block text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      Export Resolution
                    </span>
                    <div className="grid grid-cols-3 gap-1.5">
                      {RESOLUTION_PRESET_OPTIONS.map((opt) => {
                        const active = selectedResolution === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setSelectedResolution(opt.id)}
                            className={`h-8 rounded-xl border font-mono text-[11px] font-semibold transition-colors ${
                              active
                                ? 'studio-pill-active'
                                : 'recessed-well studio-btn text-[var(--text-muted)]'
                            }`}
                          >
                            {opt.shortLabel}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Companion .SRT Sidecar Toggle */}
                {selectedFormat !== 'wav' && selectedFormat !== 'gif' && (
                  <label className="flex items-center justify-between gap-2 p-2.5 rounded-xl recessed-well cursor-pointer">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[var(--text-primary)]">
                        Download companion .SRT
                      </div>
                      <div className="text-[10px] text-[var(--text-muted)]">
                        {normalizedCaptions.length > 0
                          ? `${normalizedCaptions.length} timed subtitle cues ready`
                          : 'Generate captions in Captions tab first'}
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      data-testid="export-sidecar-srt-checkbox"
                      checked={downloadSrtWithVideo}
                      onChange={(e) => setDownloadSrtWithVideo(e.target.checked)}
                      className="accent-indigo-600 w-4 h-4 cursor-pointer shrink-0"
                    />
                  </label>
                )}

                {/* Summary Spec Card */}
                <div className="p-3 rounded-xl recessed-well space-y-1.5 font-mono text-[11px] tabular-nums">
                  <div className="flex justify-between">
                    <span className="text-[var(--text-muted)]">Duration</span>
                    <span className="text-[var(--text-primary)] font-semibold">
                      {formatTimecode(effectiveDuration, true)}
                    </span>
                  </div>
                  {selectedFormat !== 'wav' && (
                    <div className="flex justify-between">
                      <span className="text-[var(--text-muted)]">Dimensions</span>
                      <span className="text-[var(--text-primary)] font-semibold">
                        {outputDims.width}×{outputDims.height}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span className="text-[var(--text-muted)]">Est. Size</span>
                    <span className="text-[var(--text-primary)] font-semibold">
                      {estimatedMb} MB
                    </span>
                  </div>
                </div>

                {exportError && (
                  <p className="text-[11px] text-rose-500 bg-rose-500/10 border border-rose-500/30 rounded-xl p-2.5">
                    {exportError}
                  </p>
                )}

                {exportSuccessNote && (
                  <p className="text-[11px] text-emerald-600 dark:text-emerald-300 bg-[var(--signal-emerald-soft)] rounded-xl p-2.5 flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    <span>{exportSuccessNote}</span>
                  </p>
                )}

                {shareStatusNote && (
                  <p className="text-[11px] text-[var(--accent-brand)] bg-[var(--accent-brand-soft)] rounded-xl p-2">
                    {shareStatusNote}
                  </p>
                )}

                {isExporting ? (
                  <div className="space-y-1.5">
                    <div className="flex justify-between text-[11px] font-mono text-[var(--text-muted)]">
                      <span className="truncate">{exportStage}</span>
                      <span>{exportProgress}%</span>
                    </div>
                    <div className="h-2 rounded-full bg-black/20 overflow-hidden">
                      <div
                        className="h-full bg-[var(--accent-brand)] transition-all"
                        style={{ width: `${exportProgress}%` }}
                      />
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <button
                      type="button"
                      data-testid="export-download-btn"
                      onClick={() => void handleExportVideo()}
                      className="w-full h-10 rounded-xl studio-btn-active text-xs font-bold inline-flex items-center justify-center gap-2"
                    >
                      <Download className="w-4 h-4" />
                      <span>Export {selectedFormat.toUpperCase()}</span>
                    </button>

                    <button
                      type="button"
                      onClick={async () => {
                        const stamp = new Date(clip.createdAt)
                          .toISOString()
                          .slice(0, 19)
                          .replace(/[:T]/g, '-');
                        const res = await shareExportedClip({
                          blob: lastExportedFile?.blob ?? clip.blob,
                          filename:
                            lastExportedFile?.filename ?? `ntk-cam-studio-${stamp}.${clip.extension}`,
                          title: `${clip.label || projectTitle} — NTK Cam Studio`,
                          text: `Watch "${clip.label || projectTitle}"`,
                          fallbackUrl: shareUrl,
                        });
                        setShareStatusNote(res.message);
                      }}
                      className="w-full h-9 rounded-xl recessed-well studio-btn text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                    >
                      <Share2 className="w-3.5 h-3.5 text-[var(--accent-brand)]" />
                      <span>Quick Share Clip</span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
