import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, ArrowRightLeft, Minimize2, Radio, Share2, X } from 'lucide-react';
import { CanvasCompositor } from './components/CanvasCompositor';
import { FloatingSlideStrip } from './components/FloatingSlideStrip';
import { FloatingStudioDock } from './components/FloatingStudioDock';
import { JoinClassroomModal } from './components/JoinClassroomModal';
import { KeyboardShortcutsModal } from './components/KeyboardShortcutsModal';
import { LiveBroadcastPanel } from './components/LiveBroadcastPanel';
import {
  MobileBottomDock,
  MobileBottomSheet,
  MobileLayoutPicker,
  MobileQuickStageRail,
  QuickGuideModal,
  type MobileSheetTab,
} from './components/MobileStudioDock';
import { OfflineIndicator } from './components/OfflineIndicator';
import { SlideManager } from './components/SlideManager';
import { SlideStudioWorkspace } from './components/SlideStudioWorkspace';
import { StageAnnotationRail } from './components/StageAnnotationRail';
import {
  ScreenShareOverlayIndicator,
  SmartAutoAdvanceOverlay,
  StageMicWaveform,
} from './components/StageOverlays';
import { StudentClassroomView } from './components/StudentClassroomView';
import { StudioDesignPanel } from './components/StudioDesignPanel';
import { StudioTopHeader, type WorkspaceMode } from './components/StudioTopHeader';
import { TakesExportWorkspace } from './components/TakesExportWorkspace';
import {
  FloatingTeleprompter,
  TeleprompterSidebarPanel,
  type TeleprompterSettings,
} from './components/Teleprompter';
import { WebcamControls } from './components/WebcamControls';
import { useCloudSync } from './hooks/useCloudSync';
import { useLiveCaptions } from './hooks/useLiveCaptions';
import { useLiveClassroomHost } from './hooks/useLiveClassroomHost';
import { useMediaDevices } from './hooks/useMediaDevices';
import { useRecorderEngine } from './hooks/useRecorderEngine';
import { useTeleprompterTts } from './hooks/useTeleprompterTts';
import { useTheme } from './hooks/useTheme';
import type {
  AnnotationStroke,
  AnnotationTool,
  AudioMixerConfig,
  AutoZoomConfig,
  BrandWatermark,
  CaptionCue,
  InstantPresetId,
  LiveReaction,
  LowerThirdConfig,
  RecordedClip,
  SidebarTab,
  SlideAdjustments,
  SlideEditorDraft,
  SlideItem,
  SlideTransitionEffect,
  SlideVisitSegment,
  StageConfig,
  StageDesignConfig,
  StageTextOverlay,
  StagedProgramState,
  StudioScenePreset,
  TakeMetadata,
  WebcamConfig,
  ZoomKeyframe,
} from './types/studio';
import {
  BACKDROP_PRESETS,
  createStarterSlides,
  DEFAULT_TELEPROMPTER_SCRIPT,
} from './utils/starterSlides';
import { saveBlobToDevice, saveDataUrlToDevice } from './utils/nativeDownload';
import type { SegmentationEngineStatus } from './utils/cameraSegmentation';
import {
  addSlidesToDeck,
  applyAdjustmentsToAllSlides,
  deleteSlideFromDeck,
  moveSlideInDeck,
  type SlideDeckState,
  updateSlideAdjustmentsInDeck,
} from './utils/slideDeck';
import {
  ANNOTATION_COLORS,
  DEFAULT_STAGE_DESIGN,
  DEFAULT_WEBCAM_EFFECTS,
  pruneExpiredAnnotations,
  pruneExpiredReactions,
} from './utils/studioEffects';
import {
  clampSlideDurationSec,
  DEFAULT_SLIDE_AUTO_ADVANCE_SEC,
  resolveNextSlideIndex,
} from './utils/smartAutoAdvance';
import { DEFAULT_SLIDE_TRANSITION } from './utils/smartTransitions';
import { buildPerformanceSummary } from './utils/performanceSummary';
import {
  createSceneFromStudioState,
  deleteScenePreset,
  loadScenePresets,
  saveScenePresets,
  updateSceneFromStudioState,
} from './utils/scenePresets';
import {
  DEFAULT_AUDIO_NORMALIZATION,
  getNextTargetPeakDbfs,
} from './utils/audioNormalizer';
import { DEFAULT_AUDIO_MIXER } from './utils/audioMixer';
import {
  buildProjectBackupFilename,
  parseStudioProjectBundle,
  serializeStudioProjectBundle,
} from './utils/projectBundle';
import {
  buildProjectShareUrl,
  parseSharedProjectFromUrl,
  shareExportedClip,
  type SharedProjectSnapshot,
} from './utils/quickShare';
import {
  createStudioHistory,
  pushStudioSnapshot,
  redoStudioHistory,
  replacePresentSnapshot,
  undoStudioHistory,
  type StudioHistoryState,
} from './utils/studioHistory';
import { sharedSlideAssetCache } from './utils/slidePreloader';
import {
  deletePersistedTake,
  loadPersistedTakes,
  savePersistedTake,
} from './utils/takesStorage';
import { loadStudioPrefs, saveStudioPrefs } from './utils/theme';
import type { TeleprompterScrollMetrics } from './utils/teleprompterTimer';
import { parseClassroomCodeFromUrl, type CoPilotActionEvent } from './utils/liveClassroom';
import {
  createZoomKeyframe,
  DEFAULT_AUTO_ZOOM_CONFIG,
  getModeTargetScale,
} from './utils/autoZoom';
import { applyInstantPreset } from './utils/studioPresets';
import { buildInitialTakeMetadata } from './utils/takeMetadata';
import {
  buildVirtualOutputDescriptor,
  formatVirtualOutputReadout,
  type VirtualOutputState,
} from './utils/virtualOutput';
import { getCanvasDimensions } from './utils/compositorMath';

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const initialPrefsRef = useRef(loadStudioPrefs());
  const initialSharedProjectRef = useRef<SharedProjectSnapshot | null>(
    typeof window !== 'undefined' ? parseSharedProjectFromUrl(window.location.search) : null
  );

  const theme = useTheme();

  const [deck, setDeck] = useState<SlideDeckState>(() => ({
    slides: createStarterSlides(),
    activeIndex: 0,
  }));
  const slides = deck.slides;
  const activeSlideIndex = deck.activeIndex;

  const [stageConfig, setStageConfig] = useState<StageConfig>(() => {
    const shared = initialSharedProjectRef.current;
    const validBackdrop =
      shared && BACKDROP_PRESETS.some((b) => b.id === shared.backdropId)
        ? shared.backdropId
        : BACKDROP_PRESETS[0].id;
    return {
      aspectRatio: shared?.aspectRatio ?? '16:9',
      resolution: shared?.resolution ?? '1080p',
      layout: shared?.layout ?? 'pip',
      sourceMode: 'slides',
      backdropId: validBackdrop,
      slidePadding: 0,
      slideRadius: 0,
      transition: 'crossfade',
    };
  });

  const [webcamConfig, setWebcamConfig] = useState<WebcamConfig>({
    enabled: true,
    shape: 'circle',
    scale: 0.28,
    x: 0.86,
    y: 0.77,
    mirror: true,
    autoCenter: false,
    backgroundBlur: false,
    borderStyle: 'subtle',
    shadow: true,
    effects: { ...DEFAULT_WEBCAM_EFFECTS },
  });

  const [stageDesign, setStageDesign] = useState<StageDesignConfig>(() => {
    const saved = initialPrefsRef.current;
    return {
      lowerThird: {
        ...DEFAULT_STAGE_DESIGN.lowerThird,
        name: saved.lowerThirdName ?? DEFAULT_STAGE_DESIGN.lowerThird.name,
        title: saved.lowerThirdTitle ?? DEFAULT_STAGE_DESIGN.lowerThird.title,
        style: saved.lowerThirdStyle ?? DEFAULT_STAGE_DESIGN.lowerThird.style,
        accentColor: saved.lowerThirdAccent ?? DEFAULT_STAGE_DESIGN.lowerThird.accentColor,
      },
      textOverlays: [],
      watermark: {
        ...DEFAULT_STAGE_DESIGN.watermark,
        text: saved.watermarkText ?? DEFAULT_STAGE_DESIGN.watermark.text,
        opacity: saved.watermarkOpacity ?? DEFAULT_STAGE_DESIGN.watermark.opacity,
        size: saved.watermarkSize ?? DEFAULT_STAGE_DESIGN.watermark.size,
      },
      handRaised: false,
    };
  });

  const [annotationTool, setAnnotationTool] = useState<AnnotationTool>('select');
  const [annotationColor, setAnnotationColor] = useState<string>(ANNOTATION_COLORS[0].value);
  const [autoFadeInk, setAutoFadeInk] = useState<boolean>(false);
  const [annotations, setAnnotations] = useState<AnnotationStroke[]>([]);
  const [reactions, setReactions] = useState<LiveReaction[]>([]);

  const [teleprompter, setTeleprompter] = useState<TeleprompterSettings>(() => {
    const saved = initialPrefsRef.current;
    return {
      script: saved.teleprompterScript ?? DEFAULT_TELEPROMPTER_SCRIPT,
      fontSize: saved.teleprompterFontSize ?? 22,
      scrollSpeed: saved.teleprompterScrollSpeed ?? 32,
      isScrolling: false,
      isFloatingOpen: false,
      opacity: 0.9,
    };
  });
  const [prompterResetSignal, setPrompterResetSignal] = useState(0);
  const [teleprompterScrollMetrics, setTeleprompterScrollMetrics] =
    useState<TeleprompterScrollMetrics | null>(null);

  // Three-Mode Floating Workspace Architecture ('stage' | 'slides' | 'takes')
  const [workspaceMode, setWorkspaceMode] = useState<WorkspaceMode>('stage');
  const [projectTitle, setProjectTitle] = useState<string>(
    () => initialSharedProjectRef.current?.title || 'Product Launch Keynote'
  );
  const [shutterFlash, setShutterFlash] = useState(false);

  const [cleanFeedMode, setCleanFeedMode] = useState(false);
  const [mobileSheetTab, setMobileSheetTab] = useState<MobileSheetTab | null>(null);
  const [quickGuideOpen, setQuickGuideOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [livePanelOpen, setLivePanelOpen] = useState(false);
  const [joinClassModalOpen, setJoinClassModalOpen] = useState(false);
  const [studentClassroomCode, setStudentClassroomCode] = useState<string | null>(() =>
    typeof window !== 'undefined' ? parseClassroomCodeFromUrl(window.location.search) : null
  );

  // Recording Takes Library (persisted across reloads in IndexedDB)
  const [takes, setTakes] = useState<RecordedClip[]>([]);
  const [activeTakeId, setActiveTakeId] = useState<string | null>(null);
  const [exportedTakeIds, setExportedTakeIds] = useState<Record<string, boolean>>({});
  const [customBgmFile, setCustomBgmFile] = useState<File | null>(null);
  const [recorderError, setRecorderError] = useState<string | null>(null);
  const [shareToast, setShareToast] = useState<string | null>(null);
  const [sharedProjectBanner, setSharedProjectBanner] = useState<string | null>(() =>
    initialSharedProjectRef.current
      ? `Loaded shared studio setup: "${initialSharedProjectRef.current.title}" (${initialSharedProjectRef.current.layout} · ${initialSharedProjectRef.current.aspectRatio})`
      : null
  );
  const [segmentationStatus, setSegmentationStatus] = useState<SegmentationEngineStatus>('idle');

  const takesRef = useRef<RecordedClip[]>(takes);
  takesRef.current = takes;

  // Smart Auto-Advance state
  const [autoAdvanceEnabled, setAutoAdvanceEnabled] = useState(false);
  const [autoAdvancePaused, setAutoAdvancePaused] = useState(false);
  const [autoAdvanceLoop, setAutoAdvanceLoop] = useState(false);
  const [autoAdvanceRemainingMs, setAutoAdvanceRemainingMs] = useState(0);
  const [autoAdvanceResetNonce, setAutoAdvanceResetNonce] = useState(0);

  // Scene Preset system state (persisted in localStorage)
  const [scenes, setScenes] = useState<StudioScenePreset[]>(() => loadScenePresets());
  const [activeSceneId, setActiveSceneId] = useState<string | null>(null);

  // Instant-Polish Presets, Smart Auto-Zoom, Preview/Program Staging & Virtual Output
  const [activeInstantPresetId, setActiveInstantPresetId] = useState<InstantPresetId | null>(null);
  const [autoZoomConfig, setAutoZoomConfig] = useState<AutoZoomConfig>(() => ({
    ...DEFAULT_AUTO_ZOOM_CONFIG,
  }));
  const [liveZoomTarget, setLiveZoomTarget] = useState<{
    active: boolean;
    x: number;
    y: number;
    scale: number;
  }>({ active: false, x: 0.5, y: 0.5, scale: 1 });
  const zoomAutoResetTimerRef = useRef<number | null>(null);
  const recordedZoomKeyframesRef = useRef<ZoomKeyframe[]>([]);
  const activeRecordedZoomRef = useRef<{
    startSec: number;
    x: number;
    y: number;
    scale: number;
  } | null>(null);

  const [stagingModeEnabled, setStagingModeEnabled] = useState<boolean>(false);
  const [stagedPreview, setStagedPreview] = useState<StagedProgramState | null>(null);

  const [virtualOutputState, setVirtualOutputState] = useState<VirtualOutputState>('standby');
  const virtualOutVideoRef = useRef<HTMLVideoElement | null>(null);
  const virtualOutStreamRef = useRef<MediaStream | null>(null);

  // Recorder microphone audio normalization (auto-level + peak limiter) + Mic/Screen Audio Mixer
  const [audioNormalizationEnabled, setAudioNormalizationEnabled] = useState<boolean>(
    DEFAULT_AUDIO_NORMALIZATION.enabled
  );
  const [audioTargetPeakDbfs, setAudioTargetPeakDbfs] = useState<number>(
    DEFAULT_AUDIO_NORMALIZATION.targetPeakDbfs
  );
  const [audioMixer, setAudioMixer] = useState<AudioMixerConfig>({ ...DEFAULT_AUDIO_MIXER });

  // Unified Undo / Redo history for slides, stage design, overlays, layout, and annotations
  const historyRef = useRef<StudioHistoryState | null>(null);
  if (historyRef.current === null) {
    historyRef.current = createStudioHistory({
      deck,
      stageConfig,
      stageDesign,
      annotations,
    });
  }
  const suppressHistoryPushRef = useRef<boolean>(false);
  const [historyMeta, setHistoryMeta] = useState({ canUndo: false, canRedo: false });

  useEffect(() => {
    const currentHistory = historyRef.current;
    if (!currentHistory) return;
    const snapshot = { deck, stageConfig, stageDesign, annotations };
    if (suppressHistoryPushRef.current) {
      suppressHistoryPushRef.current = false;
      historyRef.current = replacePresentSnapshot(currentHistory, snapshot);
    } else {
      historyRef.current = pushStudioSnapshot(currentHistory, snapshot);
    }
    setHistoryMeta({
      canUndo: historyRef.current.past.length > 0,
      canRedo: historyRef.current.future.length > 0,
    });
  }, [annotations, deck, stageConfig, stageDesign]);

  const handleStudioUndo = useCallback(() => {
    const currentHistory = historyRef.current;
    if (!currentHistory) return;
    const { history: nextHistory, snapshot } = undoStudioHistory(currentHistory);
    if (!snapshot) return;
    suppressHistoryPushRef.current = true;
    historyRef.current = nextHistory;
    setDeck(snapshot.deck);
    setStageConfig(snapshot.stageConfig);
    setStageDesign(snapshot.stageDesign);
    setAnnotations(snapshot.annotations);
    setHistoryMeta({
      canUndo: nextHistory.past.length > 0,
      canRedo: nextHistory.future.length > 0,
    });
  }, []);

  const handleStudioRedo = useCallback(() => {
    const currentHistory = historyRef.current;
    if (!currentHistory) return;
    const { history: nextHistory, snapshot } = redoStudioHistory(currentHistory);
    if (!snapshot) return;
    suppressHistoryPushRef.current = true;
    historyRef.current = nextHistory;
    setDeck(snapshot.deck);
    setStageConfig(snapshot.stageConfig);
    setStageDesign(snapshot.stageDesign);
    setAnnotations(snapshot.annotations);
    setHistoryMeta({
      canUndo: nextHistory.past.length > 0,
      canRedo: nextHistory.future.length > 0,
    });
  }, []);

  // Apply shared URL theme preference once on initial load if present
  useEffect(() => {
    const shared = initialSharedProjectRef.current;
    if (shared?.theme) {
      theme.setPreference(shared.theme);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    saveScenePresets(scenes);
  }, [scenes]);

  // Keep upcoming slide assets preloaded in background even when another inspector tab is active
  useEffect(() => {
    sharedSlideAssetCache.preloadDeck(slides, activeSlideIndex, {
      autoAdvanceEnabled,
      autoAdvanceLoop,
    });
  }, [activeSlideIndex, autoAdvanceEnabled, autoAdvanceLoop, slides]);

  const media = useMediaDevices();

  // Hydrate previously persisted recording takes from IndexedDB on startup
  useEffect(() => {
    let cancelled = false;
    void loadPersistedTakes().then((stored) => {
      if (cancelled || stored.length === 0) return;
      setTakes((prev) => {
        const existingIds = new Set(prev.map((t) => t.id));
        const additions = stored.filter((t) => !existingIds.has(t.id));
        return [...prev, ...additions].sort((a, b) => b.createdAt - a.createdAt);
      });
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Keep live microphone hardware noise suppression constraint synced with AudioMixerConfig
  useEffect(() => {
    void media.applyMicNoiseSuppression(audioMixer.micNoiseSuppressionEnabled);
  }, [audioMixer.micNoiseSuppressionEnabled, media.applyMicNoiseSuppression]);

  // Firebase Firestore Cloud Sync (persists slide decks, scene presets, custom media assets, and studio preferences)
  const cloudSync = useCloudSync({
    localState: {
      slides,
      activeSlideIndex,
      autoAdvanceLoop,
      scenes,
      activeSceneId,
      themePreference: theme.preference,
      stageConfig,
      stageDesign,
      customVirtualBgUrl: webcamConfig.effects.customBgUrl,
      teleprompter,
      audioNormalizationEnabled,
      audioTargetPeakDbfs,
    },
    onApplyRemotePreferences: useCallback(
      (prefs) => {
        suppressHistoryPushRef.current = true;
        theme.setPreference(prefs.themePreference);
        setStageConfig((prev) => ({
          ...prev,
          ...prefs.stagePatch,
        }));
        setAudioNormalizationEnabled(prefs.audioNormalizationEnabled);
        setAudioTargetPeakDbfs(prefs.audioTargetPeakDbfs);
        setStageDesign((prev) => ({
          ...prev,
          lowerThird: {
            ...prev.lowerThird,
            ...prefs.lowerThirdPatch,
          },
          watermark: {
            ...prev.watermark,
            ...prefs.watermarkPatch,
          },
        }));
        setTeleprompter((prev) => ({
          ...prev,
          ...prefs.teleprompterPatch,
        }));
      },
      [theme.setPreference]
    ),
    onApplyRemoteScenes: useCallback((remoteScenes) => {
      setScenes(remoteScenes);
    }, []),
    onApplyRemoteActiveSceneId: useCallback((remoteSceneId) => {
      setActiveSceneId(remoteSceneId);
    }, []),
    onApplyRemoteDeckSlides: useCallback((remoteSlides, remoteIndex) => {
      suppressHistoryPushRef.current = true;
      setDeck((prev) => {
        const nextIdx =
          typeof remoteIndex === 'number'
            ? Math.max(0, Math.min(Math.max(0, remoteSlides.length - 1), remoteIndex))
            : Math.max(0, Math.min(Math.max(0, remoteSlides.length - 1), prev.activeIndex));
        return {
          slides: remoteSlides,
          activeIndex: nextIdx,
        };
      });
    }, []),
    onApplyRemoteDeckMeta: useCallback((meta) => {
      if (typeof meta.autoAdvanceLoop === 'boolean') {
        setAutoAdvanceLoop(meta.autoAdvanceLoop);
      }
      if (typeof meta.activeSlideIndex === 'number') {
        const idx = meta.activeSlideIndex;
        suppressHistoryPushRef.current = true;
        setDeck((prev) => ({
          ...prev,
          activeIndex: Math.max(0, Math.min(Math.max(0, prev.slides.length - 1), idx)),
        }));
      }
    }, []),
    onApplyRemoteMediaAssets: useCallback((assets) => {
      suppressHistoryPushRef.current = true;
      setStageDesign((prev) => ({
        ...prev,
        watermark: {
          ...prev.watermark,
          logoDataUrl: assets.watermarkLogoDataUrl,
        },
      }));
      setWebcamConfig((prev) => ({
        ...prev,
        effects: {
          ...prev.effects,
          customBgUrl: assets.customVirtualBgUrl,
        },
      }));
    }, []),
  });

  // Sync editable project title when a cloud deck is switched or loaded
  const prevCloudDeckTitleRef = useRef(cloudSync.activeDeckTitle);
  useEffect(() => {
    if (cloudSync.activeDeckTitle && cloudSync.activeDeckTitle !== prevCloudDeckTitleRef.current) {
      prevCloudDeckTitleRef.current = cloudSync.activeDeckTitle;
      setProjectTitle(cloudSync.activeDeckTitle);
    }
  }, [cloudSync.activeDeckTitle]);

  const handleChangeProjectTitle = useCallback(
    (nextTitle: string) => {
      setProjectTitle(nextTitle);
      if (cloudSync.user && nextTitle.trim().length > 0) {
        void cloudSync.renameActiveDeck(nextTitle.trim());
      }
    },
    [cloudSync]
  );

  // Persist lightweight presenter preferences across reloads
  useEffect(() => {
    saveStudioPrefs({
      lowerThirdName: stageDesign.lowerThird.name,
      lowerThirdTitle: stageDesign.lowerThird.title,
      lowerThirdStyle: stageDesign.lowerThird.style,
      lowerThirdAccent: stageDesign.lowerThird.accentColor,
      watermarkText: stageDesign.watermark.text,
      watermarkOpacity: stageDesign.watermark.opacity,
      watermarkSize: stageDesign.watermark.size,
      teleprompterScript: teleprompter.script,
      teleprompterFontSize: teleprompter.fontSize,
      teleprompterScrollSpeed: teleprompter.scrollSpeed,
    });
  }, [
    stageDesign.lowerThird.accentColor,
    stageDesign.lowerThird.name,
    stageDesign.lowerThird.style,
    stageDesign.lowerThird.title,
    stageDesign.watermark.opacity,
    stageDesign.watermark.size,
    stageDesign.watermark.text,
    teleprompter.fontSize,
    teleprompter.script,
    teleprompter.scrollSpeed,
  ]);

  // Gracefully return to Slide Deck if the user clicks the browser's built-in "Stop sharing" bar
  const prevScreenActiveRef = useRef<boolean>(media.screenActive);
  useEffect(() => {
    if (prevScreenActiveRef.current && !media.screenActive) {
      setStageConfig((prev) =>
        prev.sourceMode === 'screen' ? { ...prev, sourceMode: 'slides' } : prev
      );
    }
    prevScreenActiveRef.current = media.screenActive;
  }, [media.screenActive]);

  // Per-slide timing tracker during recording for post-recording Performance Summary
  const slidesRef = useRef(slides);
  slidesRef.current = slides;
  const activeSlideIndexRef = useRef(activeSlideIndex);
  activeSlideIndexRef.current = activeSlideIndex;
  const sourceModeRef = useRef(stageConfig.sourceMode);
  sourceModeRef.current = stageConfig.sourceMode;

  const slideTimingTrackerRef = useRef<{
    sessionActive: boolean;
    currentSlideId: string | null;
    currentSlideIndex: number;
    currentSlideTitle: string;
    segmentStartWallMs: number | null;
    elapsedBeforeSegmentSec: number;
    segments: SlideVisitSegment[];
  }>({
    sessionActive: false,
    currentSlideId: null,
    currentSlideIndex: -1,
    currentSlideTitle: '',
    segmentStartWallMs: null,
    elapsedBeforeSegmentSec: 0,
    segments: [],
  });

  const flushSlideTimingSegment = useCallback((nowMs: number) => {
    const tracker = slideTimingTrackerRef.current;
    if (tracker.segmentStartWallMs === null || !tracker.currentSlideId) return;
    const durationSec = Math.max(0, (nowMs - tracker.segmentStartWallMs) / 1000);
    if (durationSec >= 0.05) {
      const startElapsedSec = tracker.elapsedBeforeSegmentSec;
      const endElapsedSec = startElapsedSec + durationSec;
      tracker.segments.push({
        slideId: tracker.currentSlideId,
        slideIndex: tracker.currentSlideIndex,
        slideTitle: tracker.currentSlideTitle,
        startElapsedSec,
        endElapsedSec,
        durationSec,
      });
      tracker.elapsedBeforeSegmentSec = endElapsedSec;
    }
    tracker.segmentStartWallMs = null;
    tracker.currentSlideId = null;
  }, []);

  const beginSlideTimingSegment = useCallback((nowMs: number) => {
    const tracker = slideTimingTrackerRef.current;
    if (sourceModeRef.current !== 'slides') {
      tracker.segmentStartWallMs = null;
      tracker.currentSlideId = null;
      return;
    }
    const idx = activeSlideIndexRef.current;
    const slide = slidesRef.current[idx];
    if (!slide) {
      tracker.segmentStartWallMs = null;
      tracker.currentSlideId = null;
      return;
    }
    tracker.currentSlideId = slide.id;
    tracker.currentSlideIndex = idx;
    tracker.currentSlideTitle = slide.title;
    tracker.segmentStartWallMs = nowMs;
  }, []);

  const consumeLiveCaptionsRef = useRef<() => CaptionCue[]>(() => []);
  const webcamConfigRef = useRef(webcamConfig);
  webcamConfigRef.current = webcamConfig;
  const teleprompterScriptRef = useRef(teleprompter.script);
  teleprompterScriptRef.current = teleprompter.script;
  const recorderStatusRef = useRef<'idle' | 'countdown' | 'recording' | 'paused'>('idle');
  const recorderElapsedRef = useRef<number>(0);

  const flushActiveRecordedZoom = useCallback((endSec: number) => {
    const open = activeRecordedZoomRef.current;
    if (!open) return;
    if (endSec > open.startSec + 0.15) {
      recordedZoomKeyframesRef.current = [
        ...recordedZoomKeyframesRef.current,
        createZoomKeyframe({
          startSec: Number(open.startSec.toFixed(2)),
          endSec: Number(endSec.toFixed(2)),
          x: open.x,
          y: open.y,
          scale: open.scale,
          label: `Auto-Focus #${recordedZoomKeyframesRef.current.length + 1}`,
        }),
      ];
    }
    activeRecordedZoomRef.current = null;
  }, []);

  const handleRecordingComplete = useCallback(
    (clip: RecordedClip) => {
      flushSlideTimingSegment(performance.now());
      flushActiveRecordedZoom(clip.durationSec);
      const tracker = slideTimingTrackerRef.current;
      const performanceSummary = buildPerformanceSummary(
        slidesRef.current,
        tracker.segments,
        clip.durationSec
      );
      tracker.sessionActive = false;
      tracker.segments = [];
      tracker.elapsedBeforeSegmentSec = 0;

      const capturedCaptions = consumeLiveCaptionsRef.current();
      const capturedZooms = [...recordedZoomKeyframesRef.current];
      recordedZoomKeyframesRef.current = [];
      activeRecordedZoomRef.current = null;

      const metadata = buildInitialTakeMetadata({
        performanceSummary,
        webcamConfig: webcamConfigRef.current,
        zoomKeyframes: capturedZooms,
        transcriptNotes: teleprompterScriptRef.current,
      });

      const takeNumber = takesRef.current.length + 1;
      const savedTake: RecordedClip = {
        ...clip,
        label: clip.label ?? `Take ${takeNumber}`,
        performanceSummary,
        captions: capturedCaptions,
        metadata,
      };

      setTakes((prev) => [savedTake, ...prev]);
      setActiveTakeId(savedTake.id);
      setCleanFeedMode(false);
      setWorkspaceMode('takes');
      void savePersistedTake(savedTake);
    },
    [flushActiveRecordedZoom, flushSlideTimingSegment]
  );

  const recorder = useRecorderEngine({
    canvasRef,
    aspectRatio: stageConfig.aspectRatio,
    resolution: stageConfig.resolution,
    micStream: media.micStream,
    screenStream: media.screenStream,
    audioNormalizationEnabled,
    audioTargetPeakDbfs,
    audioMixer,
    customBgmFile,
    onRecordingComplete: handleRecordingComplete,
    onError: (msg) => setRecorderError(msg),
  });

  // Live Web Speech API caption capture during recording (with graceful fallback)
  const liveCaptions = useLiveCaptions({
    enabled: true,
    recordingStatus: recorder.status,
    elapsedSec: recorder.elapsedSec,
    micActive: media.micActive,
  });
  consumeLiveCaptionsRef.current = liveCaptions.consumeCapturedCues;

  // Teleprompter Text-to-Speech pacing rehearsal (auto-stops when recording begins)
  const tts = useTeleprompterTts({
    script: teleprompter.script,
    autoStopWhenActive: recorder.status === 'countdown' || recorder.status === 'recording',
  });

  // Sync per-slide performance timer & auto-zoom keyframe capture with recording lifecycle
  recorderStatusRef.current = recorder.status;
  recorderElapsedRef.current = recorder.elapsedSec;
  const prevRecorderStatusRef = useRef(recorder.status);
  useEffect(() => {
    const prev = prevRecorderStatusRef.current;
    prevRecorderStatusRef.current = recorder.status;
    const now = performance.now();
    const tracker = slideTimingTrackerRef.current;

    if (recorder.status === 'recording' && prev !== 'recording') {
      if (prev === 'paused' && tracker.sessionActive) {
        beginSlideTimingSegment(now);
      } else {
        tracker.sessionActive = true;
        tracker.segments = [];
        tracker.elapsedBeforeSegmentSec = 0;
        tracker.segmentStartWallMs = null;
        tracker.currentSlideId = null;
        recordedZoomKeyframesRef.current = [];
        activeRecordedZoomRef.current = null;
        beginSlideTimingSegment(now);
      }
    } else if (recorder.status === 'paused' && prev === 'recording') {
      flushSlideTimingSegment(now);
      flushActiveRecordedZoom(recorderElapsedRef.current);
    } else if (recorder.status === 'idle' && (prev === 'recording' || prev === 'paused')) {
      flushSlideTimingSegment(now);
      flushActiveRecordedZoom(recorderElapsedRef.current);
    }
  }, [beginSlideTimingSegment, flushActiveRecordedZoom, flushSlideTimingSegment, recorder.status]);

  // Flush and switch slide timing whenever active slide or source mode changes mid-recording
  useEffect(() => {
    if (recorder.status !== 'recording') return;
    const tracker = slideTimingTrackerRef.current;
    if (!tracker.sessionActive) return;

    const now = performance.now();
    const currentSlide = slides[activeSlideIndex];
    const targetSlideId =
      stageConfig.sourceMode === 'slides' && currentSlide ? currentSlide.id : null;

    if (tracker.currentSlideId !== targetSlideId) {
      flushSlideTimingSegment(now);
      if (targetSlideId) {
        beginSlideTimingSegment(now);
      }
    }
  }, [
    activeSlideIndex,
    beginSlideTimingSegment,
    flushSlideTimingSegment,
    recorder.status,
    slides,
    stageConfig.sourceMode,
  ]);

  const handleStopRecording = useCallback(() => {
    flushSlideTimingSegment(performance.now());
    recorder.stopRecording();
  }, [flushSlideTimingSegment, recorder]);

  // Revoke all recorded take object URLs cleanly only on unmount (takes remain playable across modal closes)
  useEffect(() => {
    return () => {
      takesRef.current.forEach((take) => {
        URL.revokeObjectURL(take.url);
      });
    };
  }, []);

  // Warn before accidentally closing/reloading during an active recording or while unexported takes exist
  useEffect(() => {
    const hasUnexportedTake = takes.some((t) => !exportedTakeIds[t.id]);
    const shouldWarn =
      recorder.status === 'recording' || recorder.status === 'paused' || hasUnexportedTake;
    if (!shouldWarn) return;

    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [exportedTakeIds, recorder.status, takes]);

  const activeBackdrop = useMemo(
    () => BACKDROP_PRESETS.find((b) => b.id === stageConfig.backdropId) ?? BACKDROP_PRESETS[0],
    [stageConfig.backdropId]
  );

  const activeSlide = slides[activeSlideIndex] ?? null;
  const activeSlideDurationSec = clampSlideDurationSec(activeSlide?.autoAdvanceSec ?? 0);

  const nextAutoAdvanceIndex = useMemo(
    () => resolveNextSlideIndex(activeSlideIndex, slides.length, autoAdvanceLoop),
    [activeSlideIndex, autoAdvanceLoop, slides.length]
  );
  const nextAutoAdvanceSlideTitle =
    nextAutoAdvanceIndex !== null ? (slides[nextAutoAdvanceIndex]?.title ?? null) : null;

  // Reset countdown whenever slide changes, duration changes, or auto-advance starts
  useEffect(() => {
    setAutoAdvanceRemainingMs(activeSlideDurationSec * 1000);
  }, [activeSlideIndex, activeSlideDurationSec, autoAdvanceEnabled, autoAdvanceResetNonce]);

  // Run Smart Auto-Advance 100ms countdown tick while active in Stage Slides mode
  useEffect(() => {
    if (
      !autoAdvanceEnabled ||
      autoAdvancePaused ||
      stageConfig.sourceMode !== 'slides' ||
      workspaceMode !== 'stage' ||
      slides.length < 2 ||
      activeSlideDurationSec <= 0
    ) {
      return;
    }

    let lastTick = performance.now();
    const intervalId = window.setInterval(() => {
      const now = performance.now();
      const delta = Math.max(0, Math.min(500, now - lastTick));
      lastTick = now;

      setAutoAdvanceRemainingMs((prev) => {
        const next = prev - delta;
        if (next <= 0) {
          const targetIdx = resolveNextSlideIndex(activeSlideIndex, slides.length, autoAdvanceLoop);
          if (targetIdx !== null) {
            setDeck((d) => ({ ...d, activeIndex: targetIdx }));
          } else {
            setAutoAdvanceEnabled(false);
            setAutoAdvancePaused(false);
          }
          return 0;
        }
        return next;
      });
    }, 100);

    return () => window.clearInterval(intervalId);
  }, [
    activeSlideDurationSec,
    activeSlideIndex,
    autoAdvanceEnabled,
    autoAdvanceLoop,
    autoAdvancePaused,
    slides.length,
    stageConfig.sourceMode,
    workspaceMode,
  ]);

  const updateStage = useCallback((patch: Partial<StageConfig>) => {
    setStageConfig((prev) => ({ ...prev, ...patch }));
  }, []);

  // Route layout/backdrop/sourceMode edits into Preview when Preview/Program Staging Mode is active
  const handleStageOrPreviewPatch = useCallback(
    (patch: Partial<StageConfig>) => {
      if (
        stagingModeEnabled &&
        (patch.layout !== undefined ||
          patch.backdropId !== undefined ||
          patch.sourceMode !== undefined)
      ) {
        setStagedPreview((prev) => ({
          slideIndex: prev?.slideIndex ?? activeSlideIndexRef.current,
          layout: patch.layout ?? prev?.layout ?? stageConfig.layout,
          backdropId: patch.backdropId ?? prev?.backdropId ?? stageConfig.backdropId,
          sourceMode: patch.sourceMode ?? prev?.sourceMode ?? stageConfig.sourceMode,
        }));
        const nonStagedPatch: Partial<StageConfig> = { ...patch };
        delete nonStagedPatch.layout;
        delete nonStagedPatch.backdropId;
        delete nonStagedPatch.sourceMode;
        if (Object.keys(nonStagedPatch).length > 0) {
          setStageConfig((prev) => ({ ...prev, ...nonStagedPatch }));
        }
        return;
      }
      setStageConfig((prev) => ({ ...prev, ...patch }));
    },
    [stageConfig.backdropId, stageConfig.layout, stageConfig.sourceMode, stagingModeEnabled]
  );

  const handleToggleStagingMode = useCallback(() => {
    setStagingModeEnabled((enabled) => {
      if (!enabled) {
        setStagedPreview({
          slideIndex: activeSlideIndexRef.current,
          layout: stageConfig.layout,
          backdropId: stageConfig.backdropId,
          sourceMode: stageConfig.sourceMode,
        });
        return true;
      }
      setStagedPreview(null);
      return false;
    });
  }, [stageConfig.backdropId, stageConfig.layout, stageConfig.sourceMode]);

  const handlePushStagedLive = useCallback(() => {
    if (!stagedPreview) return;
    setDeck((prev) => ({
      ...prev,
      activeIndex: Math.max(
        0,
        Math.min(Math.max(0, prev.slides.length - 1), stagedPreview.slideIndex)
      ),
    }));
    setStageConfig((prev) => ({
      ...prev,
      layout: stagedPreview.layout,
      backdropId: stagedPreview.backdropId,
      sourceMode: stagedPreview.sourceMode,
    }));
  }, [stagedPreview]);

  const handleDiscardStaged = useCallback(() => {
    setStagedPreview({
      slideIndex: activeSlideIndexRef.current,
      layout: stageConfig.layout,
      backdropId: stageConfig.backdropId,
      sourceMode: stageConfig.sourceMode,
    });
  }, [stageConfig.backdropId, stageConfig.layout, stageConfig.sourceMode]);

  const handleResetStageZoom = useCallback(() => {
    if (zoomAutoResetTimerRef.current !== null) {
      window.clearTimeout(zoomAutoResetTimerRef.current);
      zoomAutoResetTimerRef.current = null;
    }
    if (recorderStatusRef.current === 'recording') {
      flushActiveRecordedZoom(recorderElapsedRef.current);
    }
    setLiveZoomTarget({ active: false, x: 0.5, y: 0.5, scale: 1 });
  }, [flushActiveRecordedZoom]);

  const handleTriggerStageZoom = useCallback(
    (x: number, y: number) => {
      const targetScale = getModeTargetScale(autoZoomConfig.mode);
      if (targetScale <= 1.01) return;

      if (zoomAutoResetTimerRef.current !== null) {
        window.clearTimeout(zoomAutoResetTimerRef.current);
        zoomAutoResetTimerRef.current = null;
      }

      if (recorderStatusRef.current === 'recording') {
        const nowElapsed = recorderElapsedRef.current;
        flushActiveRecordedZoom(nowElapsed);
        activeRecordedZoomRef.current = {
          startSec: nowElapsed,
          x,
          y,
          scale: targetScale,
        };
      }

      setLiveZoomTarget({ active: true, x, y, scale: targetScale });

      const holdMs = Math.max(1200, Math.round(autoZoomConfig.holdSec * 1000));
      zoomAutoResetTimerRef.current = window.setTimeout(() => {
        zoomAutoResetTimerRef.current = null;
        if (recorderStatusRef.current === 'recording') {
          flushActiveRecordedZoom(recorderElapsedRef.current);
        }
        setLiveZoomTarget({ active: false, x: 0.5, y: 0.5, scale: 1 });
      }, holdMs);
    },
    [autoZoomConfig.holdSec, autoZoomConfig.mode, flushActiveRecordedZoom]
  );

  // Reset live zoom when autoZoomConfig mode turns off or active slide switches
  useEffect(() => {
    if (autoZoomConfig.mode === 'off') {
      handleResetStageZoom();
    }
  }, [autoZoomConfig.mode, handleResetStageZoom]);

  useEffect(() => {
    return () => {
      if (zoomAutoResetTimerRef.current !== null) {
        window.clearTimeout(zoomAutoResetTimerRef.current);
      }
    };
  }, []);

  const handleApplyInstantPreset = useCallback(
    (presetId: InstantPresetId) => {
      const next = applyInstantPreset(presetId, stageConfig, webcamConfig, stageDesign);
      if (stagingModeEnabled) {
        setStagedPreview((prev) => ({
          slideIndex: prev?.slideIndex ?? activeSlideIndexRef.current,
          layout: next.stageConfig.layout,
          backdropId: next.stageConfig.backdropId,
          sourceMode: next.stageConfig.sourceMode,
        }));
      } else {
        setStageConfig(next.stageConfig);
      }
      setWebcamConfig(next.webcamConfig);
      setStageDesign(next.stageDesign);
      setAutoZoomConfig((prev) => ({ ...prev, mode: next.autoZoomMode }));
      setActiveInstantPresetId(presetId);
    },
    [stageConfig, stageDesign, stagingModeEnabled, webcamConfig]
  );

  const virtualOutputDims = useMemo(
    () => getCanvasDimensions(stageConfig.aspectRatio, stageConfig.resolution),
    [stageConfig.aspectRatio, stageConfig.resolution]
  );

  const virtualOutputReadout = useMemo(
    () =>
      formatVirtualOutputReadout(
        buildVirtualOutputDescriptor({
          aspectRatio: stageConfig.aspectRatio,
          resolution: stageConfig.resolution,
          state: virtualOutputState,
          fps: 30,
        })
      ),
    [stageConfig.aspectRatio, stageConfig.resolution, virtualOutputState]
  );

  const stopVirtualOutput = useCallback(() => {
    if (
      typeof document !== 'undefined' &&
      'pictureInPictureElement' in document &&
      document.pictureInPictureElement === virtualOutVideoRef.current
    ) {
      void document.exitPictureInPicture().catch(() => {});
    }
    if (virtualOutStreamRef.current) {
      virtualOutStreamRef.current.getTracks().forEach((t) => t.stop());
      virtualOutStreamRef.current = null;
    }
    if (virtualOutVideoRef.current) {
      virtualOutVideoRef.current.srcObject = null;
    }
    setVirtualOutputState('standby');
  }, []);

  const handleToggleVirtualOutput = useCallback(async () => {
    if (virtualOutputState !== 'standby') {
      stopVirtualOutput();
      return;
    }
    const canvas = canvasRef.current;
    const video = virtualOutVideoRef.current;
    if (!canvas || typeof canvas.captureStream !== 'function') {
      setShareToast('Virtual Program Output requires a browser supporting canvas.captureStream().');
      window.setTimeout(() => setShareToast(null), 3500);
      return;
    }
    try {
      const stream = canvas.captureStream(30);
      virtualOutStreamRef.current = stream;
      if (video) {
        video.srcObject = stream;
        video.muted = true;
        await video.play().catch(() => {});
        const canPip =
          'pictureInPictureEnabled' in document &&
          Boolean(document.pictureInPictureEnabled) &&
          typeof video.requestPictureInPicture === 'function';
        if (canPip) {
          try {
            await video.requestPictureInPicture();
            setVirtualOutputState('pip-monitor');
            setShareToast('Clean Program Monitor popped out via Picture-in-Picture.');
            window.setTimeout(() => setShareToast(null), 3200);
            return;
          } catch {
            // Fall through gracefully to active MediaStream output mode
          }
        }
      }
      setVirtualOutputState('streaming');
      setShareToast(
        `Clean Program Output stream active (${virtualOutputDims.width}×${virtualOutputDims.height} · 30fps) — ready for OBS / Window Capture.`
      );
      window.setTimeout(() => setShareToast(null), 3600);
    } catch {
      stopVirtualOutput();
    }
  }, [stopVirtualOutput, virtualOutputDims.height, virtualOutputDims.width, virtualOutputState]);

  useEffect(() => {
    const video = virtualOutVideoRef.current;
    if (!video) return;
    const onLeavePip = () => {
      stopVirtualOutput();
    };
    video.addEventListener('leavepictureinpicture', onLeavePip);
    return () => {
      video.removeEventListener('leavepictureinpicture', onLeavePip);
    };
  }, [stopVirtualOutput]);

  useEffect(() => {
    return () => {
      stopVirtualOutput();
    };
  }, [stopVirtualOutput]);

  const updateWebcam = useCallback((patch: Partial<WebcamConfig>) => {
    setWebcamConfig((prev) => ({ ...prev, ...patch }));
  }, []);

  const updateTeleprompter = useCallback((patch: Partial<TeleprompterSettings>) => {
    setTeleprompter((prev) => ({ ...prev, ...patch }));
  }, []);

  const updateLowerThird = useCallback((patch: Partial<LowerThirdConfig>) => {
    setStageDesign((prev) => ({
      ...prev,
      lowerThird: { ...prev.lowerThird, ...patch },
    }));
  }, []);

  const updateWatermark = useCallback((patch: Partial<BrandWatermark>) => {
    setStageDesign((prev) => ({
      ...prev,
      watermark: { ...prev.watermark, ...patch },
    }));
  }, []);

  const updateAudioMixer = useCallback((patch: Partial<AudioMixerConfig>) => {
    setAudioMixer((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleRenameTake = useCallback((takeId: string, label: string) => {
    setTakes((prev) =>
      prev.map((t) => {
        if (t.id !== takeId) return t;
        const updated = { ...t, label };
        void savePersistedTake(updated);
        return updated;
      })
    );
  }, []);

  const handleDeleteTake = useCallback((takeId: string) => {
    setTakes((prev) => {
      const target = prev.find((t) => t.id === takeId);
      if (target) {
        URL.revokeObjectURL(target.url);
      }
      return prev.filter((t) => t.id !== takeId);
    });
    setActiveTakeId((current) => (current === takeId ? null : current));
    void deletePersistedTake(takeId);
  }, []);

  const handleUpdateTakeCaptions = useCallback((takeId: string, nextCaptions: CaptionCue[]) => {
    setTakes((prev) =>
      prev.map((t) => {
        if (t.id !== takeId) return t;
        const updated = { ...t, captions: nextCaptions };
        void savePersistedTake(updated);
        return updated;
      })
    );
  }, []);

  const handleUpdateTakeMetadata = useCallback((takeId: string, nextMetadata: TakeMetadata) => {
    setTakes((prev) =>
      prev.map((t) => {
        if (t.id !== takeId) return t;
        const updated = { ...t, metadata: nextMetadata };
        void savePersistedTake(updated);
        return updated;
      })
    );
  }, []);

  const handleAddStitchedTake = useCallback((stitchedClip: RecordedClip) => {
    setTakes((prev) => [stitchedClip, ...prev]);
    setActiveTakeId(stitchedClip.id);
    void savePersistedTake(stitchedClip);
  }, []);

  const projectShareUrl = useMemo(() => {
    const base =
      typeof window !== 'undefined'
        ? `${window.location.origin}${window.location.pathname}`
        : 'https://studio.local/';
    return buildProjectShareUrl(base, {
      title: projectTitle || cloudSync.activeDeckTitle,
      deckId: cloudSync.activeDeckId,
      layout: stageConfig.layout,
      aspectRatio: stageConfig.aspectRatio,
      resolution: stageConfig.resolution,
      backdropId: stageConfig.backdropId,
      theme: theme.preference,
      slideCount: slides.length,
      slideTitles: slides.map((s) => s.title),
      scriptPreview: teleprompter.script,
    });
  }, [
    cloudSync.activeDeckId,
    cloudSync.activeDeckTitle,
    projectTitle,
    slides,
    stageConfig.aspectRatio,
    stageConfig.backdropId,
    stageConfig.layout,
    stageConfig.resolution,
    teleprompter.script,
    theme.preference,
  ]);

  const handleQuickShareTake = useCallback(
    async (take: RecordedClip) => {
      const stamp = new Date(take.createdAt).toISOString().slice(0, 19).replace(/[:T]/g, '-');
      const filename = `ntk-cam-studio-${stamp}.${take.extension}`;
      const res = await shareExportedClip({
        blob: take.blob,
        filename,
        title: `${take.label || projectTitle} — NTK Cam Studio`,
        text: `Watch "${take.label || projectTitle}" (${take.width}×${take.height}).`,
        fallbackUrl: projectShareUrl,
      });
      setShareToast(res.message);
      window.setTimeout(() => setShareToast(null), 3500);
    },
    [projectShareUrl, projectTitle]
  );

  const handleExportProjectBundle = useCallback(() => {
    const title = projectTitle || cloudSync.activeDeckTitle;
    const json = serializeStudioProjectBundle({
      deckTitle: title,
      activeSlideIndex,
      autoAdvanceLoop,
      slides,
      scenes,
      activeSceneId,
      stageConfig,
      webcamConfig,
      stageDesign,
      teleprompter: {
        script: teleprompter.script,
        fontSize: teleprompter.fontSize,
        scrollSpeed: teleprompter.scrollSpeed,
        opacity: teleprompter.opacity,
        mirror: Boolean(teleprompter.mirror),
      },
      audioNormalizationEnabled,
      audioTargetPeakDbfs,
      audioMixer,
      autoZoomConfig,
      themePreference: theme.preference,
    });
    const filename = buildProjectBackupFilename(title);
    void saveBlobToDevice(new Blob([json], { type: 'application/json;charset=utf-8' }), filename);
  }, [
    activeSceneId,
    activeSlideIndex,
    audioMixer,
    audioNormalizationEnabled,
    audioTargetPeakDbfs,
    autoAdvanceLoop,
    autoZoomConfig,
    cloudSync.activeDeckTitle,
    projectTitle,
    scenes,
    slides,
    stageConfig,
    stageDesign,
    teleprompter.fontSize,
    teleprompter.mirror,
    teleprompter.opacity,
    teleprompter.script,
    teleprompter.scrollSpeed,
    theme.preference,
    webcamConfig,
  ]);

  const handleImportProjectBundle = useCallback(
    async (file: File): Promise<string | null> => {
      const raw = await file.text();
      const bundle = parseStudioProjectBundle(raw);
      suppressHistoryPushRef.current = true;
      setProjectTitle(bundle.deckTitle);
      setDeck({
        slides: bundle.slides,
        activeIndex: bundle.activeSlideIndex,
      });
      setAutoAdvanceLoop(bundle.autoAdvanceLoop);
      setScenes(bundle.scenes);
      setActiveSceneId(bundle.activeSceneId);
      setStageConfig(bundle.stageConfig);
      setWebcamConfig(bundle.webcamConfig);
      setStageDesign(bundle.stageDesign);
      setTeleprompter((prev) => ({
        ...prev,
        ...bundle.teleprompter,
        isScrolling: false,
      }));
      setAudioNormalizationEnabled(bundle.audioNormalizationEnabled);
      setAudioTargetPeakDbfs(bundle.audioTargetPeakDbfs);
      setAudioMixer(bundle.audioMixer);
      if (bundle.autoZoomConfig) {
        setAutoZoomConfig(bundle.autoZoomConfig);
      }
      theme.setPreference(bundle.themePreference);
      return `Restored "${bundle.deckTitle}" (${bundle.slides.length} slides).`;
    },
    [theme.setPreference]
  );

  const handleAddTextOverlay = useCallback((style: StageTextOverlay['style']) => {
    const id = `ov-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const defaults: Record<StageTextOverlay['style'], Omit<StageTextOverlay, 'id'>> = {
      headline: {
        text: 'Key Takeaway',
        style: 'headline',
        x: 0.5,
        y: 0.16,
        textColor: '#ffffff',
        bgColor: '#0f172a',
        fontSize: 38,
      },
      callout: {
        text: 'Live Walkthrough',
        style: 'callout',
        x: 0.5,
        y: 0.22,
        textColor: '#ffffff',
        bgColor: '#2563eb',
        fontSize: 24,
      },
      badge: {
        text: 'Q4 UPDATE',
        style: 'badge',
        x: 0.18,
        y: 0.14,
        textColor: '#ffffff',
        bgColor: '#059669',
        fontSize: 18,
      },
    };
    setStageDesign((prev) => ({
      ...prev,
      textOverlays: [...prev.textOverlays, { id, ...defaults[style] }],
    }));
    setAnnotationTool('select');
  }, []);

  const handleUpdateTextOverlay = useCallback((id: string, patch: Partial<StageTextOverlay>) => {
    setStageDesign((prev) => ({
      ...prev,
      textOverlays: prev.textOverlays.map((ov) => (ov.id === id ? { ...ov, ...patch } : ov)),
    }));
  }, []);

  const handleDeleteTextOverlay = useCallback((id: string) => {
    setStageDesign((prev) => ({
      ...prev,
      textOverlays: prev.textOverlays.filter((ov) => ov.id !== id),
    }));
  }, []);

  const handleToggleHandRaised = useCallback(() => {
    setStageDesign((prev) => ({ ...prev, handRaised: !prev.handRaised }));
  }, []);

  const handleApplyScene = useCallback(
    (sceneId: string) => {
      const target = scenes.find((s) => s.id === sceneId);
      if (!target) return;

      setStageConfig((prev) => ({
        ...prev,
        layout: target.layout,
        backdropId: target.backdropId,
        slidePadding: target.slidePadding,
        slideRadius: target.slideRadius,
      }));

      setWebcamConfig((prev) => ({
        ...prev,
        enabled: target.webcam.enabled,
        shape: target.webcam.shape,
        scale: target.webcam.scale,
        x: target.webcam.x,
        y: target.webcam.y,
        borderStyle: target.webcam.borderStyle,
        shadow: target.webcam.shadow,
        effects: { ...target.webcam.effects },
      }));

      setStageDesign((prev) => ({
        ...prev,
        lowerThird: {
          ...prev.lowerThird,
          enabled: target.lowerThirdEnabled,
        },
        textOverlays: target.textOverlays.map((ov) => ({ ...ov })),
      }));

      setActiveSceneId(target.id);
    },
    [scenes]
  );

  const handleSaveNewScene = useCallback(
    (name: string) => {
      const created = createSceneFromStudioState(name, stageConfig, webcamConfig, stageDesign);
      setScenes((prev) => [...prev, created]);
      setActiveSceneId(created.id);
    },
    [stageConfig, webcamConfig, stageDesign]
  );

  const handleUpdateScene = useCallback(
    (sceneId: string) => {
      setScenes((prev) =>
        prev.map((scene) =>
          scene.id === sceneId
            ? updateSceneFromStudioState(scene, stageConfig, webcamConfig, stageDesign)
            : scene
        )
      );
      setActiveSceneId(sceneId);
    },
    [stageConfig, webcamConfig, stageDesign]
  );

  const handleDeleteScene = useCallback((sceneId: string) => {
    setScenes((prev) => deleteScenePreset(prev, sceneId));
    setActiveSceneId((current) => (current === sceneId ? null : current));
  }, []);

  const handleAddAnnotation = useCallback((stroke: AnnotationStroke) => {
    setAnnotations((prev) => [...prev, stroke]);
  }, []);

  const handleClearAnnotations = useCallback(() => {
    setAnnotations([]);
  }, []);

  const handleTriggerReaction = useCallback((emoji: string) => {
    const reaction: LiveReaction = {
      id: `react-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      emoji,
      x: 0.22 + Math.random() * 0.56,
      createdAt: Date.now(),
      durationMs: 2400,
      driftX: (Math.random() > 0.5 ? 1 : -1) * (14 + Math.random() * 14),
    };
    setReactions((prev) => [...prev.slice(-14), reaction]);
  }, []);

  const handlePruneExpiredEffects = useCallback((now: number) => {
    setAnnotations((prev) => {
      if (!prev.some((s) => s.autoFade)) return prev;
      const next = pruneExpiredAnnotations(prev, now);
      return next.length === prev.length ? prev : next;
    });
    setReactions((prev) => {
      if (prev.length === 0) return prev;
      const next = pruneExpiredReactions(prev, now);
      return next.length === prev.length ? prev : next;
    });
  }, []);

  const handleTakeSnapshot = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setShutterFlash(true);
    window.setTimeout(() => setShutterFlash(false), 380);
    const dataUrl = canvas.toDataURL('image/png');
    const filename = `ntk-cam-studio-stage-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.png`;
    void saveDataUrlToDevice(dataUrl, filename);
  }, []);

  const handleToggleCamera = useCallback(async () => {
    if (media.cameraActive) {
      media.disableCamera();
    } else {
      const ok = await media.enableCamera();
      if (ok) {
        updateWebcam({ enabled: true });
      }
    }
  }, [media, updateWebcam]);

  const handleToggleMic = useCallback(async () => {
    if (media.micActive) {
      media.disableMic();
    } else {
      await media.enableMic();
    }
  }, [media]);

  const handleStartScreenShare = useCallback(async () => {
    const ok = await media.startScreenShare();
    if (ok) {
      updateStage({ sourceMode: 'screen' });
    }
  }, [media, updateStage]);

  const handleStopScreenShare = useCallback(() => {
    media.stopScreenShare();
    updateStage({ sourceMode: 'slides' });
  }, [media, updateStage]);

  const handlePrevSlideLive = useCallback(() => {
    setDeck((prev) => ({
      ...prev,
      activeIndex: Math.max(0, prev.activeIndex - 1),
    }));
  }, []);

  const handleNextSlideLive = useCallback(() => {
    setDeck((prev) => ({
      ...prev,
      activeIndex: Math.min(Math.max(0, prev.slides.length - 1), prev.activeIndex + 1),
    }));
  }, []);

  const handleSelectSlideLive = useCallback((index: number) => {
    setDeck((prev) => ({
      ...prev,
      activeIndex: Math.max(0, Math.min(Math.max(0, prev.slides.length - 1), index)),
    }));
  }, []);

  const handlePrevSlide = useCallback(() => {
    if (stagingModeEnabled) {
      setStagedPreview((prev) => {
        const curIdx = prev?.slideIndex ?? activeSlideIndexRef.current;
        return {
          slideIndex: Math.max(0, curIdx - 1),
          layout: prev?.layout ?? stageConfig.layout,
          backdropId: prev?.backdropId ?? stageConfig.backdropId,
          sourceMode: prev?.sourceMode ?? stageConfig.sourceMode,
        };
      });
      return;
    }
    handlePrevSlideLive();
  }, [
    handlePrevSlideLive,
    stageConfig.backdropId,
    stageConfig.layout,
    stageConfig.sourceMode,
    stagingModeEnabled,
  ]);

  const handleNextSlide = useCallback(() => {
    if (stagingModeEnabled) {
      setStagedPreview((prev) => {
        const curIdx = prev?.slideIndex ?? activeSlideIndexRef.current;
        const maxIdx = Math.max(0, slidesRef.current.length - 1);
        return {
          slideIndex: Math.min(maxIdx, curIdx + 1),
          layout: prev?.layout ?? stageConfig.layout,
          backdropId: prev?.backdropId ?? stageConfig.backdropId,
          sourceMode: prev?.sourceMode ?? stageConfig.sourceMode,
        };
      });
      return;
    }
    handleNextSlideLive();
  }, [
    handleNextSlideLive,
    stageConfig.backdropId,
    stageConfig.layout,
    stageConfig.sourceMode,
    stagingModeEnabled,
  ]);

  const handleSelectSlide = useCallback(
    (index: number) => {
      if (stagingModeEnabled) {
        const maxIdx = Math.max(0, slidesRef.current.length - 1);
        const clamped = Math.max(0, Math.min(maxIdx, index));
        setStagedPreview((prev) => ({
          slideIndex: clamped,
          layout: prev?.layout ?? stageConfig.layout,
          backdropId: prev?.backdropId ?? stageConfig.backdropId,
          sourceMode: prev?.sourceMode ?? stageConfig.sourceMode,
        }));
        return;
      }
      handleSelectSlideLive(index);
    },
    [
      handleSelectSlideLive,
      stageConfig.backdropId,
      stageConfig.layout,
      stageConfig.sourceMode,
      stagingModeEnabled,
    ]
  );

  const handleAddSlides = useCallback((newSlides: SlideItem[]) => {
    const normalizedSlides = newSlides.map((s) => ({
      ...s,
      autoAdvanceSec: s.autoAdvanceSec ?? DEFAULT_SLIDE_AUTO_ADVANCE_SEC,
      transition: s.transition ?? DEFAULT_SLIDE_TRANSITION,
    }));
    setDeck((prev) => addSlidesToDeck(prev, normalizedSlides));

    const slidesWithNotes = normalizedSlides.filter((s) => s.notes && s.notes.trim().length > 0);
    if (slidesWithNotes.length > 0) {
      const formattedScript = normalizedSlides
        .map((slide, idx) => {
          const header = `[Slide ${idx + 1}: ${slide.title}]`;
          return slide.notes?.trim() ? `${header}\n${slide.notes.trim()}` : header;
        })
        .join('\n\n');
      setTeleprompter((prev) => ({
        ...prev,
        script: formattedScript,
      }));
      setPrompterResetSignal((n) => n + 1);
    }
  }, []);

  const handleUpdateSlideDuration = useCallback((index: number, seconds: number) => {
    const safeSec = clampSlideDurationSec(seconds);
    setDeck((prev) => ({
      ...prev,
      slides: prev.slides.map((slide, i) =>
        i === index ? { ...slide, autoAdvanceSec: safeSec } : slide
      ),
    }));
  }, []);

  const handleApplyDurationToAll = useCallback((seconds: number) => {
    const safeSec = clampSlideDurationSec(seconds);
    setDeck((prev) => ({
      ...prev,
      slides: prev.slides.map((slide) => ({ ...slide, autoAdvanceSec: safeSec })),
    }));
  }, []);

  const handleUpdateSlideTransition = useCallback(
    (index: number, transition: SlideTransitionEffect) => {
      setDeck((prev) => ({
        ...prev,
        slides: prev.slides.map((slide, i) => (i === index ? { ...slide, transition } : slide)),
      }));
    },
    []
  );

  const handleApplyTransitionToAll = useCallback((transition: SlideTransitionEffect) => {
    setDeck((prev) => ({
      ...prev,
      slides: prev.slides.map((slide) => ({ ...slide, transition })),
    }));
  }, []);

  const handleToggleAutoAdvance = useCallback(() => {
    setAutoAdvanceEnabled((prev) => {
      setAutoAdvancePaused(false);
      return !prev;
    });
  }, []);

  const handleAdvanceSlideNow = useCallback(() => {
    setDeck((prev) => {
      const targetIdx = resolveNextSlideIndex(prev.activeIndex, prev.slides.length, autoAdvanceLoop);
      if (targetIdx === null) return prev;
      return { ...prev, activeIndex: targetIdx };
    });
  }, [autoAdvanceLoop]);

  const handleUpdateSlideAdjustments = useCallback(
    (index: number, patch: Partial<SlideAdjustments>) => {
      setDeck((prev) => updateSlideAdjustmentsInDeck(prev, index, patch));
    },
    []
  );

  const handleApplyAdjustmentsToAll = useCallback((adjustments: SlideAdjustments) => {
    setDeck((prev) => applyAdjustmentsToAllSlides(prev, adjustments));
  }, []);

  const handleDeleteSlide = useCallback((index: number) => {
    setDeck((prev) => deleteSlideFromDeck(prev, index));
  }, []);

  const handleMoveSlide = useCallback((fromIndex: number, toIndex: number) => {
    setDeck((prev) => moveSlideInDeck(prev, fromIndex, toIndex));
  }, []);

  const handleUpdateSlideNotes = useCallback((index: number, notes: string) => {
    setDeck((prev) => ({
      ...prev,
      slides: prev.slides.map((slide, i) => (i === index ? { ...slide, notes } : slide)),
    }));
  }, []);

  const handleUpdateSlideDesign = useCallback(
    (
      index: number,
      result: {
        title: string;
        dataUrl: string;
        width: number;
        height: number;
        draft: SlideEditorDraft;
      }
    ) => {
      setDeck((prev) => ({
        ...prev,
        slides: prev.slides.map((s, idx) =>
          idx === index
            ? {
                ...s,
                title: result.title,
                dataUrl: result.dataUrl,
                width: result.width,
                height: result.height,
                editorDraft: result.draft,
              }
            : s
        ),
      }));
    },
    []
  );

  const handleCreateDesignedSlide = useCallback(
    (result: {
      title: string;
      dataUrl: string;
      width: number;
      height: number;
      draft: SlideEditorDraft;
    }) => {
      const newSlide: SlideItem = {
        id: `design-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title: result.title,
        dataUrl: result.dataUrl,
        width: result.width,
        height: result.height,
        sourceType: 'template',
        editorDraft: result.draft,
        autoAdvanceSec: DEFAULT_SLIDE_AUTO_ADVANCE_SEC,
        transition: DEFAULT_SLIDE_TRANSITION,
      };
      handleAddSlides([newSlide]);
      updateStage({ sourceMode: 'slides' });
    },
    [handleAddSlides, updateStage]
  );

  // Keyboard shortcuts: modals Escape dismiss, '?' cheat sheet, 'F' Clean Feed, Ctrl/Cmd+Z undo, Ctrl/Cmd+Shift+Z redo, slides, layouts, and tools
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (cleanFeedMode) {
          setCleanFeedMode(false);
          return;
        }
        if (shortcutsOpen) {
          setShortcutsOpen(false);
          return;
        }
        if (quickGuideOpen) {
          setQuickGuideOpen(false);
          return;
        }
        if (mobileSheetTab) {
          setMobileSheetTab(null);
          return;
        }
      }

      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.key === '?' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        setQuickGuideOpen(false);
        setShortcutsOpen((open) => !open);
        return;
      }

      if (shortcutsOpen || quickGuideOpen) return;

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        handleStudioUndo();
        return;
      }

      if (
        ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && e.shiftKey) ||
        (e.ctrlKey && !e.metaKey && e.key.toLowerCase() === 'y')
      ) {
        e.preventDefault();
        handleStudioRedo();
        return;
      }

      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (workspaceMode !== 'stage') return;

      if (e.key === 'ArrowRight' && stageConfig.sourceMode === 'slides') {
        handleNextSlide();
      } else if (e.key === 'ArrowLeft' && stageConfig.sourceMode === 'slides') {
        handlePrevSlide();
      } else if (e.key === '1') {
        updateStage({ layout: 'pip' });
      } else if (e.key === '2') {
        updateStage({ layout: 'side-by-side' });
      } else if (e.key === '3') {
        updateStage({ layout: 'screen-only' });
      } else if (e.key === '4') {
        updateStage({ layout: 'camera-only' });
      } else if (e.key === 'f' || e.key === 'F') {
        setCleanFeedMode((v) => !v);
      } else if (e.key === 'v' || e.key === 'V' || e.key === 'Escape') {
        setAnnotationTool('select');
      } else if (e.key === 'p' || e.key === 'P') {
        setAnnotationTool('pen');
      } else if (e.key === 'h' || e.key === 'H') {
        setAnnotationTool('highlighter');
      } else if (e.key === 'a' || e.key === 'A') {
        setAnnotationTool('arrow');
      } else if (e.key === 'l' || e.key === 'L') {
        setAnnotationTool('laser');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    cleanFeedMode,
    handleNextSlide,
    handlePrevSlide,
    handleStudioRedo,
    handleStudioUndo,
    mobileSheetTab,
    quickGuideOpen,
    shortcutsOpen,
    stageConfig.sourceMode,
    updateStage,
    workspaceMode,
  ]);

  const activeBannerMessage = media.permissionIssue?.message ?? recorderError;

  const handleRetryPermission = () => {
    if (!media.permissionIssue) return;
    const src = media.permissionIssue.source;
    media.dismissIssue();
    if (src === 'camera') void media.enableCamera();
    else if (src === 'microphone') void media.enableMic();
    else if (src === 'screen') void handleStartScreenShare();
  };

  const screenAudioActive = Boolean(
    media.screenStream?.getAudioTracks().some((t) => t.readyState === 'live')
  );

  const liveFaceVisible = stageConfig.layout !== 'screen-only' && webcamConfig.enabled;
  const handleToggleLiveFaceVisible = useCallback(() => {
    if (stageConfig.layout === 'screen-only' || !webcamConfig.enabled) {
      updateStage({ layout: 'pip' });
      updateWebcam({ enabled: true });
    } else {
      updateStage({ layout: 'screen-only' });
    }
  }, [stageConfig.layout, webcamConfig.enabled, updateStage, updateWebcam]);

  const handleCoPilotAction = useCallback(
    (event: CoPilotActionEvent) => {
      if (event.action === 'prev-slide') {
        handlePrevSlideLive();
      } else if (event.action === 'next-slide') {
        handleNextSlideLive();
      } else if (event.action === 'goto-slide' && typeof event.slideIndex === 'number') {
        handleSelectSlideLive(event.slideIndex);
      } else if (event.action === 'toggle-face') {
        handleToggleLiveFaceVisible();
      }
      setShareToast(`Co-Pilot ${event.fromName} updated the live stage.`);
      window.setTimeout(() => setShareToast(null), 2600);
    },
    [handleNextSlideLive, handlePrevSlideLive, handleSelectSlideLive, handleToggleLiveFaceVisible]
  );

  const liveClassroom = useLiveClassroomHost({
    canvasRef,
    micStream: media.micStream,
    screenStream: media.screenStream,
    micMuted: audioMixer.micMuted || !media.micActive,
    screenMuted: audioMixer.screenAudioMuted,
    projectTitle,
    defaultHostName: stageDesign.lowerThird.name || 'Instructor',
    stageDescriptor: {
      slideIndex: activeSlideIndex,
      slideCount: slides.length,
      slideTitle: activeSlide?.title ?? 'Live Stage',
      slideNotes: activeSlide?.notes ?? '',
      layout: stageConfig.layout,
      faceVisible: liveFaceVisible,
      sourceMode: stageConfig.sourceMode,
    },
    onIncomingReaction: useCallback(
      (rx) => {
        handleTriggerReaction(rx.emoji);
      },
      [handleTriggerReaction]
    ),
    onCoPilotAction: handleCoPilotAction,
  });

  const hasStagedDiff = Boolean(
    stagingModeEnabled &&
      stagedPreview &&
      (stagedPreview.slideIndex !== activeSlideIndex ||
        stagedPreview.layout !== stageConfig.layout ||
        stagedPreview.backdropId !== stageConfig.backdropId ||
        stagedPreview.sourceMode !== stageConfig.sourceMode)
  );
  const stagedSlide =
    stagingModeEnabled && stagedPreview ? (slides[stagedPreview.slideIndex] ?? null) : null;

  const handleExitStudentClassroom = useCallback(() => {
    setStudentClassroomCode(null);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.delete('classroom');
      url.searchParams.delete('join');
      url.searchParams.delete('room');
      window.history.replaceState({}, '', url.pathname + url.search);
    }
  }, []);

  if (studentClassroomCode) {
    return (
      <>
        <StudentClassroomView
          initialCode={studentClassroomCode}
          onExitToStudio={handleExitStudentClassroom}
          themePreference={theme.preference}
          resolvedTheme={theme.resolvedTheme}
          systemPrefersDark={theme.systemPrefersDark}
          onChangeThemePreference={theme.setPreference}
        />
        <OfflineIndicator />
      </>
    );
  }

  // Mobile sheet inspector renderer (used exclusively on < lg viewports)
  const renderInspectorPanel = (tab: SidebarTab) => {
    if (tab === 'webcam') {
      return (
        <WebcamControls
          webcamConfig={webcamConfig}
          aspectRatio={stageConfig.aspectRatio}
          cameraActive={media.cameraActive}
          micActive={media.micActive}
          audioLevel={media.audioLevel}
          segmentationStatus={segmentationStatus}
          videoDevices={media.videoDevices}
          audioDevices={media.audioDevices}
          selectedVideoId={media.selectedVideoId}
          selectedAudioId={media.selectedAudioId}
          onChangeWebcam={updateWebcam}
          onToggleCamera={() => void handleToggleCamera()}
          onToggleMic={() => void handleToggleMic()}
          onSelectVideoDevice={media.setSelectedVideoId}
          onSelectAudioDevice={media.setSelectedAudioId}
        />
      );
    }

    if (tab === 'slides') {
      return (
        <SlideManager
          slides={slides}
          activeSlideIndex={activeSlideIndex}
          stageConfig={stageConfig}
          backdrops={BACKDROP_PRESETS}
          screenActive={media.screenActive}
          autoAdvanceEnabled={autoAdvanceEnabled}
          autoAdvancePaused={autoAdvancePaused}
          autoAdvanceLoop={autoAdvanceLoop}
          onSelectSlide={handleSelectSlide}
          onAddSlides={handleAddSlides}
          onDeleteSlide={handleDeleteSlide}
          onMoveSlide={handleMoveSlide}
          onUpdateSlideNotes={handleUpdateSlideNotes}
          onUpdateSlideAdjustments={handleUpdateSlideAdjustments}
          onApplyAdjustmentsToAll={handleApplyAdjustmentsToAll}
          onUpdateSlideDuration={handleUpdateSlideDuration}
          onApplyDurationToAll={handleApplyDurationToAll}
          onUpdateSlideTransition={handleUpdateSlideTransition}
          onApplyTransitionToAll={handleApplyTransitionToAll}
          onToggleAutoAdvance={handleToggleAutoAdvance}
          onToggleAutoAdvancePause={() => setAutoAdvancePaused((p) => !p)}
          onToggleAutoAdvanceLoop={() => setAutoAdvanceLoop((l) => !l)}
          onChangeStage={updateStage}
          onStartScreenShare={handleStartScreenShare}
          onStopScreenShare={handleStopScreenShare}
          onOpenSlideEditor={() => {
            setMobileSheetTab(null);
            setWorkspaceMode('slides');
          }}
          onEditSlide={(idx) => {
            handleSelectSlide(idx);
            setMobileSheetTab(null);
            setWorkspaceMode('slides');
          }}
        />
      );
    }

    if (tab === 'design') {
      return (
        <StudioDesignPanel
          design={stageDesign}
          aspectRatio={stageConfig.aspectRatio}
          scenes={scenes}
          activeSceneId={activeSceneId}
          onApplyScene={handleApplyScene}
          onSaveNewScene={handleSaveNewScene}
          onUpdateScene={handleUpdateScene}
          onDeleteScene={handleDeleteScene}
          onUpdateLowerThird={updateLowerThird}
          onAddTextOverlay={handleAddTextOverlay}
          onUpdateTextOverlay={handleUpdateTextOverlay}
          onDeleteTextOverlay={handleDeleteTextOverlay}
          onUpdateWatermark={updateWatermark}
        />
      );
    }

    return (
      <TeleprompterSidebarPanel
        settings={teleprompter}
        tts={tts}
        scrollMetrics={teleprompterScrollMetrics}
        onUpdate={updateTeleprompter}
        onResetScroll={() => {
          setPrompterResetSignal((n) => n + 1);
          setTeleprompterScrollMetrics((prev) => (prev ? { ...prev, scrollTop: 0 } : null));
        }}
      />
    );
  };

  return (
    <div
      className="h-[100dvh] w-screen flex flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)] overflow-hidden transition-colors duration-200"
      data-workspace-mode={workspaceMode}
      data-recording-status={recorder.status}
      data-theme-preference={theme.preference}
      data-resolved-theme={theme.resolvedTheme}
      data-active-scene={activeSceneId ?? ''}
      data-audio-normalization={audioNormalizationEnabled ? 'on' : 'off'}
      data-audio-target-peak={audioTargetPeakDbfs}
      data-cloud-sync-status={cloudSync.status}
      data-clean-feed={cleanFeedMode ? 'on' : 'off'}
    >
      {/* Slim Floating Top Studio Header (Hidden in Clean Feed Mode) */}
      {!cleanFeedMode && (
        <StudioTopHeader
          workspaceMode={workspaceMode}
          onChangeWorkspaceMode={(mode) => {
            setCleanFeedMode(false);
            setWorkspaceMode(mode);
          }}
          projectTitle={projectTitle}
          onChangeProjectTitle={handleChangeProjectTitle}
          takesCount={takes.length}
          aspectRatio={stageConfig.aspectRatio}
          resolution={stageConfig.resolution}
          layout={stageConfig.layout}
          backdropId={stageConfig.backdropId}
          slideTitles={slides.map((s) => s.title)}
          scriptPreview={teleprompter.script}
          isRecordingOrPaused={recorder.status === 'recording' || recorder.status === 'paused'}
          canUndo={historyMeta.canUndo}
          canRedo={historyMeta.canRedo}
          onUndo={handleStudioUndo}
          onRedo={handleStudioRedo}
          onChangeAspectRatio={(aspectRatio) => updateStage({ aspectRatio })}
          onChangeResolution={(resolution) => updateStage({ resolution })}
          onEnterCleanFeed={() => {
            setWorkspaceMode('stage');
            setCleanFeedMode(true);
          }}
          onOpenShortcuts={() => setShortcutsOpen(true)}
          onOpenQuickGuide={() => setQuickGuideOpen(true)}
          cloudSync={cloudSync}
          onExportProjectBundle={handleExportProjectBundle}
          onImportProjectBundle={handleImportProjectBundle}
          themePreference={theme.preference}
          resolvedTheme={theme.resolvedTheme}
          systemPrefersDark={theme.systemPrefersDark}
          onChangeThemePreference={theme.setPreference}
          isLiveBroadcast={liveClassroom.isLive}
          liveViewerCount={liveClassroom.roomState?.viewerCount ?? 0}
          liveRaisedHandsCount={liveClassroom.roomState?.raisedHands.length ?? 0}
          onOpenLivePanel={() => {
            setWorkspaceMode('stage');
            setLivePanelOpen((v) => !v);
          }}
          onOpenJoinClass={() => setJoinClassModalOpen(true)}
        />
      )}

      {/* Floating Exit Clean Feed Pill (Centered Top, Minimal Chrome) */}
      {cleanFeedMode && (
        <button
          type="button"
          data-testid="exit-clean-feed-btn"
          onClick={() => setCleanFeedMode(false)}
          className="fixed top-4 left-1/2 -translate-x-1/2 z-50 h-9 px-4 rounded-full glass-bar text-xs font-medium text-[var(--text-primary)] inline-flex items-center gap-2 transition-opacity opacity-85 hover:opacity-100"
        >
          <span className="w-2 h-2 rounded-full led-emerald pulse-led" />
          <span>Clean Feed Active</span>
          <span className="text-[var(--text-muted)]">·</span>
          <Minimize2 className="w-3.5 h-3.5 text-[var(--text-muted)]" />
          <span className="font-mono text-[11px] text-[var(--text-muted)]">Esc to Exit</span>
        </button>
      )}

      {/* Permission / Error Notification Toast */}
      {activeBannerMessage && !cleanFeedMode && (
        <div
          role="alert"
          className="mx-auto w-[calc(100%-24px)] max-w-[1440px] mt-1 px-3 py-2 rounded-xl bg-[var(--signal-amber-soft)] border border-[var(--signal-amber)]/35 text-[var(--text-primary)] flex items-center justify-between gap-2 text-xs z-20 shrink-0"
        >
          <div className="flex items-center gap-2 min-w-0">
            <AlertCircle className="w-4 h-4 text-[var(--signal-amber)] shrink-0" />
            <span className="leading-snug">{activeBannerMessage}</span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {media.permissionIssue && (
              <button
                type="button"
                onClick={handleRetryPermission}
                className="h-7 px-2.5 rounded-lg bg-[var(--signal-amber)]/20 hover:bg-[var(--signal-amber)]/30 text-[var(--text-primary)] font-medium transition-colors"
              >
                Retry
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                media.dismissIssue();
                setRecorderError(null);
              }}
              aria-label="Dismiss notification"
              className="w-7 h-7 rounded-lg hover:bg-[var(--btn-hover-bg)] text-[var(--text-muted)] hover:text-[var(--text-primary)] flex items-center justify-center"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Shared Project Link / Quick Share Toast */}
      {(sharedProjectBanner || shareToast) && !cleanFeedMode && (
        <div
          data-testid="shared-project-banner"
          className="mx-auto w-[calc(100%-24px)] max-w-[1440px] mt-1 px-3 py-2 rounded-xl bg-[var(--accent-brand-soft)] border border-[var(--accent-brand-border)] text-[var(--text-primary)] flex items-center justify-between gap-2 text-xs z-20 shrink-0"
        >
          <div className="flex items-center gap-2 min-w-0">
            <Share2 className="w-3.5 h-3.5 text-[var(--accent-brand)] shrink-0" />
            <span className="truncate">{shareToast ?? sharedProjectBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              setSharedProjectBanner(null);
              setShareToast(null);
            }}
            aria-label="Dismiss share notice"
            className="w-6 h-6 rounded-lg hover:bg-[var(--btn-hover-bg)] text-[var(--text-muted)] hover:text-[var(--text-primary)] flex items-center justify-center shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* MODE 1: STAGE WORKSPACE (Floating Canvas + Left Slide Strip + Annotation Rail + Bottom Studio Dock) */}
      {workspaceMode === 'stage' && (
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden relative">
          <div className="flex-1 min-h-0 w-full max-w-[1480px] mx-auto px-2 sm:px-4 pt-1 pb-2 flex items-stretch gap-3 overflow-hidden relative">
            {/* Collapsible Floating Left Slide Strip (Hidden in Clean Feed Mode) */}
            {!cleanFeedMode && (
              <FloatingSlideStrip
                slides={slides}
                activeSlideIndex={activeSlideIndex}
                autoAdvanceEnabled={autoAdvanceEnabled}
                autoAdvancePaused={autoAdvancePaused}
                autoAdvanceLoop={autoAdvanceLoop}
                onSelectSlide={handleSelectSlide}
                onPrevSlide={handlePrevSlide}
                onNextSlide={handleNextSlide}
                onDeleteSlide={handleDeleteSlide}
                onAddSlides={handleAddSlides}
                onToggleAutoAdvance={handleToggleAutoAdvance}
                onToggleAutoAdvancePause={() => setAutoAdvancePaused((p) => !p)}
                onOpenSlideStudio={() => setWorkspaceMode('slides')}
              />
            )}

            {/* Slim Vertical Frosted Annotation Rail on Left Edge of Stage */}
            {!cleanFeedMode && (
              <StageAnnotationRail
                activeTool={annotationTool}
                annotationColor={annotationColor}
                autoFadeInk={autoFadeInk}
                annotationCount={annotations.length}
                onSelectTool={setAnnotationTool}
                onSelectColor={setAnnotationColor}
                onToggleAutoFade={() => setAutoFadeInk((v) => !v)}
                onClearAnnotations={handleClearAnnotations}
              />
            )}

            {/* Centerpiece Presentation Stage (~80% Viewport) */}
            <main className="relative flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden">
              {/* Preview / Program Staging Bar (Shown only when Preview Staging is active) */}
              {stagingModeEnabled && !cleanFeedMode && (
                <div
                  data-testid="preview-staging-bar"
                  className="mb-2 px-3 py-2 rounded-2xl glass-bar border border-[var(--border-hairline)] flex flex-wrap items-center justify-between gap-2 shrink-0 z-20"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold">
                      <Radio className="w-3.5 h-3.5 text-[var(--signal-rec)] shrink-0" />
                      <span className="text-[var(--text-muted)] uppercase tracking-wider text-[10px]">
                        Program
                      </span>
                      <span className="font-mono text-[11px] text-[var(--text-primary)]">
                        Slide {activeSlideIndex + 1} · {stageConfig.layout}
                      </span>
                    </div>

                    <ArrowRightLeft className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />

                    <div className="flex items-center gap-2 min-w-0">
                      {stagedSlide && (
                        <img
                          src={stagedSlide.dataUrl}
                          alt={stagedSlide.title}
                          className="w-11 h-6 rounded object-cover border border-[var(--accent-brand-border)] shrink-0"
                        />
                      )}
                      <div className="min-w-0">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--accent-brand)] block leading-none">
                          {hasStagedDiff ? 'Staged Preview' : 'Preview Ready'}
                        </span>
                        <span className="font-mono text-[11px] text-[var(--text-primary)] truncate block">
                          Slide {(stagedPreview?.slideIndex ?? activeSlideIndex) + 1} ·{' '}
                          {stagedPreview?.layout ?? stageConfig.layout}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      data-testid="push-live-cut-btn"
                      disabled={!hasStagedDiff}
                      onClick={handlePushStagedLive}
                      className="h-7 px-3 rounded-lg studio-btn-active text-[11px] font-bold disabled:opacity-45"
                    >
                      Push Live (Cut)
                    </button>
                    {hasStagedDiff && (
                      <button
                        type="button"
                        onClick={handleDiscardStaged}
                        className="h-7 px-2.5 rounded-lg recessed-well studio-btn text-[11px] font-semibold"
                      >
                        Discard
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleToggleStagingMode}
                      className="h-7 px-2 rounded-lg recessed-well studio-btn text-[11px] text-[var(--text-muted)]"
                    >
                      Exit
                    </button>
                  </div>
                </div>
              )}

              {/* Presenter-Only Floating Teleprompter (Never Rendered to Canvas) */}
              <FloatingTeleprompter
                settings={teleprompter}
                tts={tts}
                resetSignal={prompterResetSignal}
                resolvedTheme={theme.resolvedTheme}
                onUpdate={updateTeleprompter}
                onScrollMetricsChange={setTeleprompterScrollMetrics}
                onClose={() => updateTeleprompter({ isFloatingOpen: false, isScrolling: false })}
              />

              {/* Real-Time Canvas Compositor */}
              <CanvasCompositor
                canvasRef={canvasRef}
                stageConfig={stageConfig}
                webcamConfig={webcamConfig}
                stageDesign={stageDesign}
                backdrop={activeBackdrop}
                activeSlide={activeSlide}
                slideIndex={activeSlideIndex}
                slideCount={slides.length}
                cameraStream={media.cameraStream}
                screenStream={media.screenStream}
                isRecording={recorder.status === 'recording'}
                annotationTool={annotationTool}
                annotationColor={annotationColor}
                autoFadeInk={autoFadeInk}
                annotations={annotations}
                reactions={reactions}
                onUpdateWebcamPosition={(x, y) => updateWebcam({ x, y })}
                onUpdateTextOverlayPosition={(id, x, y) => handleUpdateTextOverlay(id, { x, y })}
                onUpdateLowerThirdPosition={(x, y) => updateLowerThird({ x, y })}
                onUpdateWatermarkPosition={(x, y) => updateWatermark({ x, y })}
                onAddAnnotation={handleAddAnnotation}
                onPruneExpiredEffects={handlePruneExpiredEffects}
                onPrevSlide={handlePrevSlide}
                onNextSlide={handleNextSlide}
                onSegmentationStatusChange={setSegmentationStatus}
                paused={false}
                autoZoomConfig={autoZoomConfig}
                liveZoomTarget={liveZoomTarget}
                onTriggerStageZoom={handleTriggerStageZoom}
                onResetStageZoom={handleResetStageZoom}
                stageOverlayChildren={
                  <>
                    <ScreenShareOverlayIndicator
                      visible={stageConfig.sourceMode === 'screen'}
                      screenInfo={media.screenShareInfo}
                      onStartOrSwitchShare={() => void handleStartScreenShare()}
                      onStopShare={handleStopScreenShare}
                    />
                    <SmartAutoAdvanceOverlay
                      visible={
                        autoAdvanceEnabled &&
                        stageConfig.sourceMode === 'slides' &&
                        slides.length > 0 &&
                        Boolean(activeSlide)
                      }
                      durationSec={activeSlideDurationSec}
                      remainingMs={autoAdvanceRemainingMs}
                      paused={autoAdvancePaused}
                      nextSlideTitle={nextAutoAdvanceSlideTitle}
                      onTogglePause={() => setAutoAdvancePaused((p) => !p)}
                      onResetTimer={() => setAutoAdvanceResetNonce((n) => n + 1)}
                      onAdvanceNow={handleAdvanceSlideNow}
                      onDisable={() => {
                        setAutoAdvanceEnabled(false);
                        setAutoAdvancePaused(false);
                      }}
                    />
                    <StageMicWaveform
                      micActive={media.micActive}
                      micAnalyser={media.micAnalyser}
                      audioLevel={media.audioLevel}
                      resolvedTheme={theme.resolvedTheme}
                      onToggleMic={() => void handleToggleMic()}
                    />
                  </>
                }
              />

              {/* HD PNG Snapshot Shutter Flash Overlay */}
              {shutterFlash && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 z-40 rounded-[20px] bg-white shutter-flash"
                />
              )}

              {/* 3-2-1 Translucent Countdown Ring Overlay (DOM-only, never burned into video) */}
              {recorder.status === 'countdown' && (
                <div
                  data-testid="countdown-overlay"
                  className="absolute inset-0 z-40 bg-black/55 backdrop-blur-sm flex flex-col items-center justify-center gap-4 rounded-[20px]"
                >
                  <div className="relative w-32 h-32 rounded-full glass-bar flex items-center justify-center border-2 border-[var(--signal-rec)]/70 shadow-[0_0_40px_rgba(239,68,68,0.45)]">
                    <span
                      key={recorder.countdown}
                      className="font-mono text-6xl font-bold tabular-nums text-[var(--text-primary)] count-pop"
                    >
                      {recorder.countdown}
                    </span>
                  </div>
                  <p className="text-sm font-medium text-white tracking-tight">
                    Rolling studio cameras…
                  </p>
                  <button
                    type="button"
                    onClick={recorder.cancelCountdown}
                    className="min-h-[40px] px-5 rounded-full glass-bar text-xs font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors"
                  >
                    Cancel
                  </button>
                </div>
              )}

              {/* Mobile Thumb-Friendly Quick Stage Actions */}
              {!cleanFeedMode && (
                <MobileQuickStageRail
                  activeTool={annotationTool}
                  annotationColor={annotationColor}
                  annotationCount={annotations.length}
                  handRaised={stageDesign.handRaised}
                  onSelectTool={setAnnotationTool}
                  onSelectColor={setAnnotationColor}
                  onUndoAnnotation={handleStudioUndo}
                  onClearAnnotations={handleClearAnnotations}
                  onTriggerReaction={handleTriggerReaction}
                  onToggleHandRaised={handleToggleHandRaised}
                  onOpenLayoutSheet={() => setMobileSheetTab('layout')}
                  onTakeSnapshot={handleTakeSnapshot}
                />
              )}
            </main>

            {/* Docked Live Classroom Tutor Panel (Inline on lg+, floating overlay on < lg) */}
            {!cleanFeedMode && (
              <LiveBroadcastPanel
                open={livePanelOpen}
                onClose={() => setLivePanelOpen(false)}
                classroom={liveClassroom}
                projectTitle={projectTitle}
                defaultHostName={stageDesign.lowerThird.name || 'Instructor'}
                faceVisible={liveFaceVisible}
                onToggleFaceVisible={handleToggleLiveFaceVisible}
              />
            )}
          </div>

          {/* Centered Floating Bottom Studio Dock (Desktop, Hidden in Clean Feed Mode) */}
          {!cleanFeedMode && (
            <div className="hidden lg:flex justify-center px-4 pb-3 pt-1 shrink-0 z-30">
              <FloatingStudioDock
                stageConfig={stageConfig}
                backdrops={BACKDROP_PRESETS}
                screenActive={media.screenActive}
                onChangeStage={handleStageOrPreviewPatch}
                onStartScreenShare={handleStartScreenShare}
                onStopScreenShare={handleStopScreenShare}
                webcamConfig={webcamConfig}
                aspectRatio={stageConfig.aspectRatio}
                cameraActive={media.cameraActive}
                micActive={media.micActive}
                screenAudioActive={screenAudioActive}
                audioLevel={media.audioLevel}
                segmentationStatus={segmentationStatus}
                videoDevices={media.videoDevices}
                audioDevices={media.audioDevices}
                selectedVideoId={media.selectedVideoId}
                selectedAudioId={media.selectedAudioId}
                onChangeWebcam={updateWebcam}
                onToggleCamera={() => void handleToggleCamera()}
                onToggleMic={() => void handleToggleMic()}
                onSelectVideoDevice={media.setSelectedVideoId}
                onSelectAudioDevice={media.setSelectedAudioId}
                audioMixer={audioMixer}
                audioNormalizationEnabled={audioNormalizationEnabled}
                audioTargetPeakDbfs={audioTargetPeakDbfs}
                normalizationGainDb={recorder.normalizationGainDb}
                customBgmName={customBgmFile?.name ?? null}
                onChangeAudioMixer={updateAudioMixer}
                onToggleAudioNormalization={() => setAudioNormalizationEnabled((v) => !v)}
                onCycleTargetPeak={() =>
                  setAudioTargetPeakDbfs((cur) => getNextTargetPeakDbfs(cur))
                }
                onSelectCustomBgm={(file) => {
                  setCustomBgmFile(file);
                  if (file) {
                    updateAudioMixer({ bgmPreset: 'custom', bgmMuted: false });
                  }
                }}
                stageDesign={stageDesign}
                scenes={scenes}
                activeSceneId={activeSceneId}
                onApplyScene={handleApplyScene}
                onSaveNewScene={handleSaveNewScene}
                onUpdateScene={handleUpdateScene}
                onDeleteScene={handleDeleteScene}
                onUpdateLowerThird={updateLowerThird}
                onAddTextOverlay={handleAddTextOverlay}
                onUpdateTextOverlay={handleUpdateTextOverlay}
                onDeleteTextOverlay={handleDeleteTextOverlay}
                onUpdateWatermark={updateWatermark}
                teleprompter={teleprompter}
                tts={tts}
                teleprompterScrollMetrics={teleprompterScrollMetrics}
                onUpdateTeleprompter={updateTeleprompter}
                onResetTeleprompterScroll={() => {
                  setPrompterResetSignal((n) => n + 1);
                  setTeleprompterScrollMetrics((prev) => (prev ? { ...prev, scrollTop: 0 } : null));
                }}
                handRaised={stageDesign.handRaised}
                onTriggerReaction={handleTriggerReaction}
                onToggleHandRaised={handleToggleHandRaised}
                onTakeSnapshot={handleTakeSnapshot}
                activeInstantPresetId={activeInstantPresetId}
                onApplyInstantPreset={handleApplyInstantPreset}
                autoZoomConfig={autoZoomConfig}
                liveZoomActive={liveZoomTarget.active}
                onChangeAutoZoom={(patch) =>
                  setAutoZoomConfig((prev) => ({ ...prev, ...patch }))
                }
                onResetStageZoom={handleResetStageZoom}
                stagingModeEnabled={stagingModeEnabled}
                onToggleStagingMode={handleToggleStagingMode}
                virtualOutputState={virtualOutputState}
                virtualOutputReadout={virtualOutputReadout}
                onToggleVirtualOutput={() => void handleToggleVirtualOutput()}
                recordingStatus={recorder.status}
                elapsedSec={recorder.elapsedSec}
                onStartRecording={recorder.startRecording}
                onCancelCountdown={recorder.cancelCountdown}
                onPauseRecording={recorder.pauseRecording}
                onResumeRecording={recorder.resumeRecording}
                onStopRecording={handleStopRecording}
              />
            </div>
          )}

          {/* Mobile Native Bottom Dock (Shown on < lg screens in Stage Mode) */}
          {!cleanFeedMode && (
            <MobileBottomDock
              status={recorder.status}
              elapsedSec={recorder.elapsedSec}
              cameraActive={media.cameraActive}
              micActive={media.micActive}
              audioLevel={media.audioLevel}
              activeSheet={mobileSheetTab}
              onToggleCamera={() => void handleToggleCamera()}
              onToggleMic={() => void handleToggleMic()}
              onStartRecording={recorder.startRecording}
              onCancelCountdown={recorder.cancelCountdown}
              onPauseRecording={recorder.pauseRecording}
              onResumeRecording={recorder.resumeRecording}
              onStopRecording={handleStopRecording}
              onOpenSheet={(tab) => setMobileSheetTab(tab)}
            />
          )}
        </div>
      )}

      {/* MODE 2: SLIDE STUDIO WORKSPACE (WYSIWYG 1080p Slide Creator, Templates, Color Correction & Playback) */}
      {workspaceMode === 'slides' && (
        <SlideStudioWorkspace
          slides={slides}
          activeSlideIndex={activeSlideIndex}
          autoAdvanceEnabled={autoAdvanceEnabled}
          autoAdvancePaused={autoAdvancePaused}
          autoAdvanceLoop={autoAdvanceLoop}
          onSelectSlide={handleSelectSlideLive}
          onAddSlides={handleAddSlides}
          onUpdateSlideDesign={handleUpdateSlideDesign}
          onCreateDesignedSlide={handleCreateDesignedSlide}
          onDeleteSlide={handleDeleteSlide}
          onMoveSlide={handleMoveSlide}
          onUpdateSlideNotes={handleUpdateSlideNotes}
          onUpdateSlideAdjustments={handleUpdateSlideAdjustments}
          onApplyAdjustmentsToAll={handleApplyAdjustmentsToAll}
          onUpdateSlideDuration={handleUpdateSlideDuration}
          onApplyDurationToAll={handleApplyDurationToAll}
          onUpdateSlideTransition={handleUpdateSlideTransition}
          onApplyTransitionToAll={handleApplyTransitionToAll}
          onToggleAutoAdvance={handleToggleAutoAdvance}
          onToggleAutoAdvancePause={() => setAutoAdvancePaused((p) => !p)}
          onToggleAutoAdvanceLoop={() => setAutoAdvanceLoop((l) => !l)}
          onBackToStage={() => setWorkspaceMode('stage')}
        />
      )}

      {/* MODE 3: TAKES & EXPORT WORKSPACE (Persistent Takes, Multi-Take Stitcher, Karaoke Captions, Silence Cleanup & Export) */}
      {workspaceMode === 'takes' && (
        <TakesExportWorkspace
          takes={takes}
          activeTakeId={activeTakeId}
          slides={slides}
          teleprompterScript={teleprompter.script}
          projectTitle={projectTitle}
          shareUrl={projectShareUrl}
          onSelectTake={(id) => setActiveTakeId(id)}
          onRenameTake={handleRenameTake}
          onDeleteTake={handleDeleteTake}
          onUpdateTakeCaptions={handleUpdateTakeCaptions}
          onUpdateTakeMetadata={handleUpdateTakeMetadata}
          onQuickShareTake={(take) => void handleQuickShareTake(take)}
          onAddStitchedTake={handleAddStitchedTake}
          onExportComplete={(takeId) => {
            setExportedTakeIds((prev) => ({ ...prev, [takeId]: true }));
          }}
          onGoToStage={() => setWorkspaceMode('stage')}
        />
      )}

      {/* Hidden Clean Program Monitor Video Sink (for Picture-in-Picture / Virtual Camera Output) */}
      <video ref={virtualOutVideoRef} muted playsInline className="hidden" aria-hidden="true" />

      {/* Mobile Native Slide-Up Studio Controls Bottom Sheet */}
      <MobileBottomSheet
        activeTab={mobileSheetTab}
        onSelectTab={setMobileSheetTab}
        onClose={() => setMobileSheetTab(null)}
      >
        {mobileSheetTab === 'layout' ? (
          <MobileLayoutPicker
            layout={stageConfig.layout}
            aspectRatio={stageConfig.aspectRatio}
            resolution={stageConfig.resolution}
            isRecordingOrPaused={recorder.status === 'recording' || recorder.status === 'paused'}
            themePreference={theme.preference}
            systemPrefersDark={theme.systemPrefersDark}
            onChangeLayout={(layout) => updateStage({ layout })}
            onChangeAspectRatio={(aspectRatio) => updateStage({ aspectRatio })}
            onChangeResolution={(resolution) => updateStage({ resolution })}
            onChangeThemePreference={theme.setPreference}
          />
        ) : mobileSheetTab ? (
          renderInspectorPanel(mobileSheetTab)
        ) : null}
      </MobileBottomSheet>

      {/* Novice-Friendly Quick Start Guide */}
      <QuickGuideModal
        open={quickGuideOpen}
        onClose={() => setQuickGuideOpen(false)}
        onOpenShortcuts={() => setShortcutsOpen(true)}
      />

      {/* Join Live Classroom Modal (Zero-Login Student Entry by Room Code or Link) */}
      <JoinClassroomModal
        open={joinClassModalOpen}
        onClose={() => setJoinClassModalOpen(false)}
        onJoinCode={(code) => {
          setJoinClassModalOpen(false);
          setStudentClassroomCode(code);
        }}
      />

      {/* Keyboard Shortcuts Cheat Sheet Modal ('?' key) */}
      <KeyboardShortcutsModal open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />

      {/* Non-intrusive PWA Offline Connectivity Indicator */}
      <OfflineIndicator />
    </div>
  );
}
