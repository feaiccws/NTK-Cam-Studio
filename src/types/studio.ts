export type AspectRatio = '16:9' | '9:16' | '1:1';

export type VideoResolutionPreset = '2160p' | '1440p' | '1080p' | '720p' | '480p' | '360p';

export type ExportFormat = 'mp4' | 'webm' | 'mkv' | 'gif' | 'wav';

export type LayoutMode = 'pip' | 'side-by-side' | 'screen-only' | 'camera-only';

export type WebcamShape = 'circle' | 'rounded' | 'square';

export type WebcamCorner = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';

export type WebcamBorderStyle = 'none' | 'subtle' | 'bright' | 'accent';

export type SourceMode = 'slides' | 'screen';

export type TransitionStyle = 'crossfade' | 'fade-black' | 'none';

export type SlideTransitionEffect = 'fade' | 'slide' | 'push' | 'none';

export type SlidePacingStatus = 'on-target' | 'over' | 'under' | 'unvisited' | 'unpaced';

export interface SlideVisitSegment {
  slideId: string;
  slideIndex: number;
  slideTitle: string;
  startElapsedSec: number;
  endElapsedSec: number;
  durationSec: number;
}

export interface SlidePerformanceMetric {
  slideId: string;
  slideIndex: number;
  title: string;
  thumbnailUrl?: string;
  configuredSec: number;
  actualSec: number;
  visits: number;
  firstVisitSec: number | null;
  deltaSec: number | null;
  deltaPct: number | null;
  status: SlidePacingStatus;
}

export interface RecordingPerformanceSummary {
  totalRecordedSec: number;
  totalConfiguredSec: number;
  slidesVisitedCount: number;
  totalSlidesCount: number;
  onTargetCount: number;
  overTimeCount: number;
  underTimeCount: number;
  unvisitedCount: number;
  unpacedCount: number;
  pacingScorePct: number | null;
  slides: SlidePerformanceMetric[];
  segments: SlideVisitSegment[];
}

export type RecordingStatus = 'idle' | 'countdown' | 'recording' | 'paused';

export type SidebarTab = 'webcam' | 'slides' | 'design' | 'script';

export type ThemePreference = 'system' | 'light' | 'dark';

export type ResolvedTheme = 'light' | 'dark';

export type CameraFilterPreset =
  | 'none'
  | 'studio-warm'
  | 'cool-crisp'
  | 'cinema'
  | 'bw'
  | 'vintage';

export type VirtualBgMode =
  | 'none'
  | 'blur-light'
  | 'blur-strong'
  | 'remove'
  | 'studio-dark'
  | 'modern-office'
  | 'bokeh'
  | 'color'
  | 'custom';

export type AnnotationTool = 'select' | 'pen' | 'highlighter' | 'arrow' | 'laser';

export type SlideTemplateId = 'minimal-dark' | 'executive-split' | 'metric-card' | 'editorial-quote';

export interface SlideAdjustments {
  /** Percentage 50..150 (100 = neutral) */
  brightness: number;
  /** Percentage 50..150 (100 = neutral) */
  contrast: number;
  /** Percentage 0..200 (100 = neutral) */
  saturation: number;
}

export interface WebcamEffects {
  filterPreset: CameraFilterPreset;
  /** 0..100 soft-focus skin smoothing / studio diffusion */
  skinSmooth: number;
  /** Percentage 70..180 (100 = neutral) */
  brightness: number;
  /** Percentage 70..140 (100 = neutral) */
  contrast: number;
  /** Percentage 50..160 (100 = neutral) */
  saturation: number;
  /** Zoom-style studio low-light enhancement toggle */
  lowLightBoost: boolean;
  /** 0..100 adjustable studio low-light brightness lift */
  lowLightLevel: number;
  /** AI-segmented virtual background / blur / removal mode */
  virtualBg: VirtualBgMode;
  /** Optional user-uploaded virtual background image data URL */
  customBgUrl: string | null;
  /** Custom solid/gradient virtual background color hex (when virtualBg === 'color') */
  customBgColor?: string;
  /** Cutout edge feathering softness in pixels (0..8, default 2) */
  bgEdgeFeather?: number;
}

export interface AnnotationPoint {
  /** Normalized 0..1 X coordinate on canvas */
  x: number;
  /** Normalized 0..1 Y coordinate on canvas */
  y: number;
}

export interface AnnotationStroke {
  id: string;
  tool: 'pen' | 'highlighter' | 'arrow';
  color: string;
  width: number;
  points: AnnotationPoint[];
  createdAt: number;
  autoFade: boolean;
}

export interface LiveReaction {
  id: string;
  emoji: string;
  /** Normalized starting X coordinate (0.15..0.85) */
  x: number;
  createdAt: number;
  durationMs: number;
  /** Gentle horizontal sway amplitude in canvas px */
  driftX: number;
}

export interface LowerThirdConfig {
  enabled: boolean;
  name: string;
  title: string;
  accentColor: string;
  style: 'minimal' | 'broadcast' | 'glass';
  position: WebcamCorner;
  /** Normalized center X (0..1) on canvas */
  x: number;
  /** Normalized center Y (0..1) on canvas */
  y: number;
}

export interface StageTextOverlay {
  id: string;
  text: string;
  style: 'headline' | 'callout' | 'badge';
  /** Normalized center X (0..1) */
  x: number;
  /** Normalized center Y (0..1) */
  y: number;
  textColor: string;
  bgColor: string;
  fontSize: number;
}

export interface BrandWatermark {
  enabled: boolean;
  text: string;
  logoDataUrl: string | null;
  corner: WebcamCorner;
  /** Normalized center X (0..1) on canvas */
  x: number;
  /** Normalized center Y (0..1) on canvas */
  y: number;
  /** 0.2..1.0 */
  opacity: number;
  /** 0.6..2.0 relative scale */
  size: number;
}

export interface StageDesignConfig {
  lowerThird: LowerThirdConfig;
  textOverlays: StageTextOverlay[];
  watermark: BrandWatermark;
  handRaised: boolean;
}

export interface StudioScenePreset {
  id: string;
  name: string;
  isBuiltIn?: boolean;
  layout: LayoutMode;
  backdropId: string;
  slidePadding: number;
  slideRadius: number;
  webcam: {
    enabled: boolean;
    shape: WebcamShape;
    scale: number;
    x: number;
    y: number;
    borderStyle: WebcamBorderStyle;
    shadow: boolean;
    effects: WebcamEffects;
  };
  lowerThirdEnabled: boolean;
  textOverlays: StageTextOverlay[];
}

export interface TimeRange {
  start: number;
  end: number;
}

export type CutReason = 'silence' | 'repetition' | 'manual';

export interface TimelineCut {
  id: string;
  start: number;
  end: number;
  reason: CutReason;
  /** When true, this segment is cut (removed) from preview & export; when false, it is kept */
  enabled: boolean;
  label: string;
  /** Optional 0..100 acoustic match confidence for repetition cuts */
  confidence?: number;
}

export interface SilenceDetectionRules {
  /** Audio level in dBFS below which audio is considered silence (-55 to -18) */
  thresholdDb: number;
  /** Minimum continuous pause duration (seconds) before flagging as removable silence */
  minDurationSec: number;
  /** Natural breathing padding (seconds) kept before and after speech edges */
  paddingSec: number;
}

export interface RepetitionDetectionRules {
  /** Acoustic similarity threshold (0.55 to 0.92) to flag repeated spoken phrases */
  sensitivity: number;
  /** Minimum utterance length in seconds to evaluate for repetition */
  minPhraseSec: number;
  /** Maximum gap in seconds between an initial take and a retake */
  maxGapSec: number;
  /** Rule for which take to keep when a repetition is detected */
  keepTake: 'last' | 'first';
}

export interface BackdropPreset {
  id: string;
  name: string;
  category: 'solid' | 'gradient' | 'studio';
  previewCss: string;
  colors: string[];
  angle?: number;
  radialSpot?: { x: number; y: number; color: string };
}

export type SlideEditorLayout = 'hero-title' | 'two-column' | 'metric-spotlight' | 'split-quote';

export interface SlideEditorDraft {
  layout: SlideEditorLayout;
  theme: 'dark' | 'light';
  badge: string;
  heading: string;
  subtitle: string;
  bullets: string[];
  metricValue: string;
  metricLabel: string;
  accentColor: string;
}

export interface SlideItem {
  id: string;
  title: string;
  dataUrl: string;
  width: number;
  height: number;
  sourceType: 'starter' | 'image' | 'pdf' | 'pptx' | 'template' | 'video';
  /** Optional object/data URL for embedded video slides */
  videoUrl?: string;
  /** Optional structured draft so visually designed slides can be reopened and re-edited */
  editorDraft?: SlideEditorDraft;
  notes?: string;
  adjustments?: SlideAdjustments;
  /** Per-slide Smart Auto-Advance duration in seconds (0 = manual hold) */
  autoAdvanceSec?: number;
  /** Per-slide Smart Transition effect (fade, slide, push, none) */
  transition?: SlideTransitionEffect;
}

export interface WebcamConfig {
  enabled: boolean;
  shape: WebcamShape;
  /** Scale relative to shortest canvas dimension (0.16 to 0.48) */
  scale: number;
  /** Normalized center X position (0..1) on canvas */
  x: number;
  /** Normalized center Y position (0..1) on canvas */
  y: number;
  mirror: boolean;
  autoCenter: boolean;
  backgroundBlur: boolean;
  borderStyle: WebcamBorderStyle;
  shadow: boolean;
  effects: WebcamEffects;
}

export interface StageConfig {
  aspectRatio: AspectRatio;
  resolution: VideoResolutionPreset;
  layout: LayoutMode;
  sourceMode: SourceMode;
  backdropId: string;
  slidePadding: number; // 0 to 80 (in 1080p reference px)
  slideRadius: number;  // 0 to 36
  transition: TransitionStyle;
}

export interface CaptionCue {
  id: string;
  startSec: number;
  endSec: number;
  text: string;
}

export interface CaptionStyleConfig {
  fontSize: 'sm' | 'md' | 'lg';
  position: 'bottom' | 'center' | 'top';
  textColor: string;
  /** 0..1 backdrop box opacity */
  bgOpacity: number;
  /** Highlights the active spoken word progressively across each cue */
  karaokeHighlight: boolean;
  highlightColor: string;
}

export type BgmPresetId = 'none' | 'warm-studio' | 'focus-pulse' | 'minimal-chord' | 'custom';

export interface AudioMixerConfig {
  /** 0..1.5 (1.0 = 100%) */
  micVolume: number;
  micMuted: boolean;
  /** Real-time WebRTC hardware noise suppression + 85Hz high-pass rumble filter */
  micNoiseSuppressionEnabled: boolean;
  micNoiseGateEnabled: boolean;
  /** Gate floor threshold in dBFS (-60 to -20, default -44) */
  micNoiseGateThresholdDb: number;
  /** 0..1.5 (1.0 = 100%) */
  screenAudioVolume: number;
  screenAudioMuted: boolean;
  /** Background music bed preset or uploaded custom audio */
  bgmPreset: BgmPresetId;
  /** 0..1.0 (0.22 = 22%) */
  bgmVolume: number;
  bgmMuted: boolean;
  /** Automatically lower background music smoothly while speaking */
  bgmAutoDuckEnabled: boolean;
  /** Attenuation applied to music while speaking (-24 to -4 dB) */
  bgmDuckingDb: number;
}

export interface BumperCardConfig {
  enabled: boolean;
  durationSec: number;
  title: string;
  subtitle: string;
  accentColor: string;
}

export type AutoZoomMode = 'off' | 'subtle' | 'dynamic';

export interface ZoomKeyframe {
  id: string;
  /** Start time in seconds (take timeline) */
  startSec: number;
  /** End time in seconds (take timeline) */
  endSec: number;
  /** Normalized focus point X (0..1) */
  x: number;
  /** Normalized focus point Y (0..1) */
  y: number;
  /** Zoom scale multiplier (1.0 .. 2.4) */
  scale: number;
  label?: string;
}

export interface AutoZoomConfig {
  mode: AutoZoomMode;
  /** Smooth transition easing duration in ms (250..1200) */
  easingMs: number;
  /** Seconds before live click-zoom automatically eases back out (0 = manual hold) */
  holdSec: number;
}

export type InstantPresetId =
  | 'solo-explainer'
  | 'slide-walkthrough'
  | 'live-class'
  | 'cam-only';

export interface StagedProgramState {
  slideIndex: number;
  layout: LayoutMode;
  backdropId: string;
  sourceMode: SourceMode;
}

export interface TakeChapter {
  id: string;
  timeSec: number;
  title: string;
  slideIndex?: number;
}

export interface TakeBubbleReframe {
  enabled: boolean;
  shape: WebcamShape;
  scale: number;
  x: number;
  y: number;
}

export interface TakeMetadata {
  version: 1;
  chapters: TakeChapter[];
  zoomKeyframes: ZoomKeyframe[];
  reframeBubble: TakeBubbleReframe;
  savedCuts: TimelineCut[];
  transcriptNotes: string;
}

export interface RecordedClip {
  id: string;
  label?: string;
  blob: Blob;
  url: string;
  mimeType: string;
  extension: 'webm' | 'mp4' | 'mkv';
  durationSec: number;
  width: number;
  height: number;
  aspectRatio: AspectRatio;
  resolution: VideoResolutionPreset;
  createdAt: number;
  /** Post-recording per-slide timing & pacing performance summary */
  performanceSummary?: RecordingPerformanceSummary;
  /** Captured or edited subtitle cues for SRT/VTT export and video burn-in */
  captions?: CaptionCue[];
  /** Non-destructive post-production metadata (chapters, zoom keyframes, bubble reframe, cuts, notes) */
  metadata?: TakeMetadata;
}

export interface MediaPermissionIssue {
  source: 'camera' | 'microphone' | 'screen';
  message: string;
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}
