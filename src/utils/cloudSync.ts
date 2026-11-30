import type {
  AspectRatio,
  CameraFilterPreset,
  LayoutMode,
  SlideAdjustments,
  SlideItem,
  SlideTransitionEffect,
  StageConfig,
  StageDesignConfig,
  StageTextOverlay,
  StudioScenePreset,
  ThemePreference,
  VideoResolutionPreset,
  VirtualBgMode,
  WebcamBorderStyle,
  WebcamShape,
} from '../types/studio';
import type { TeleprompterSettings } from '../components/Teleprompter';
import { DEFAULT_WEBCAM_EFFECTS } from './studioEffects';
import { DEFAULT_AUDIO_NORMALIZATION } from './audioNormalizer';

const DEFAULT_CLOUD_SLIDE_ADJUSTMENTS: SlideAdjustments = {
  brightness: 100,
  contrast: 100,
  saturation: 100,
};

export const DEFAULT_CLOUD_DECK_ID = 'default-deck';
export const DEFAULT_CLOUD_DECK_TITLE = 'Main Presentation Deck';
export const STUDIO_PREFS_DOC_ID = 'studio';
export const MAX_CLOUD_SLIDE_DATA_URL_CHARS = 450000;
export const TARGET_CLOUD_SLIDE_DATA_URL_CHARS = 390000;
export const MAX_CLOUD_SLIDES = 100;
export const MAX_CLOUD_TEXT_OVERLAYS = 12;

export type CloudResolution = '4k' | '1440p' | '1080p' | '720p' | '480p' | '360p';
export type CloudWatermarkSize = 'sm' | 'md' | 'lg';
export type CloudFilterPreset =
  | 'none'
  | 'studio-warm'
  | 'cool-crisp'
  | 'soft-glow'
  | 'cinematic'
  | 'monochrome';
export type CloudSlideSourceType = 'image' | 'pdf' | 'pptx' | 'template';

export interface CloudWorkspaceMutable {
  displayName: string;
  activeDeckId: string;
  activeSceneId: string;
}

export interface CloudStudioPreferencesMutable {
  themePreference: ThemePreference;
  aspectRatio: AspectRatio;
  resolution: CloudResolution;
  layout: LayoutMode;
  backdropId: string;
  slidePadding: number;
  slideRadius: number;
  audioNormalizationEnabled: boolean;
  audioTargetPeakDbfs: number;
  lowerThirdName: string;
  lowerThirdTitle: string;
  lowerThirdStyle: 'broadcast' | 'glass' | 'minimal';
  lowerThirdAccent: string;
  watermarkText: string;
  watermarkOpacity: number;
  watermarkSize: CloudWatermarkSize;
  teleprompterScript: string;
  teleprompterFontSize: number;
  teleprompterScrollSpeed: number;
}

export interface CloudWebcamEffectsMap {
  filterPreset: CloudFilterPreset;
  brightness: number;
  contrast: number;
  saturation: number;
  skinSmooth: number;
  lowLightBoost: boolean;
  lowLightStrength: number;
  virtualBg: VirtualBgMode;
  customBgColor: string;
  bgEdgeFeather: number;
}

export interface CloudWebcamMap {
  enabled: boolean;
  shape: WebcamShape;
  scale: number;
  x: number;
  y: number;
  borderStyle: WebcamBorderStyle;
  shadow: boolean;
  effects: CloudWebcamEffectsMap;
}

export interface CloudScenePresetMutable {
  name: string;
  isBuiltIn: boolean;
  layout: LayoutMode;
  backdropId: string;
  slidePadding: number;
  slideRadius: number;
  lowerThirdEnabled: boolean;
  webcam: CloudWebcamMap;
  textOverlays: StageTextOverlay[];
}

export interface CloudSlideDeckMutable {
  title: string;
  slideCount: number;
  activeSlideIndex: number;
  autoAdvanceLoop: boolean;
}

export interface CloudSlideDocMutable {
  orderIndex: number;
  title: string;
  dataUrl: string;
  width: number;
  height: number;
  sourceType: CloudSlideSourceType;
  notes: string;
  autoAdvanceSec: number;
  transition: SlideTransitionEffect;
  adjustments: SlideAdjustments;
}

export interface HydratedCloudPreferences {
  themePreference: ThemePreference;
  stagePatch: Pick<
    StageConfig,
    'aspectRatio' | 'resolution' | 'layout' | 'backdropId' | 'slidePadding' | 'slideRadius'
  >;
  audioNormalizationEnabled: boolean;
  audioTargetPeakDbfs: number;
  lowerThirdPatch: {
    name: string;
    title: string;
    style: 'broadcast' | 'glass' | 'minimal';
    accentColor: string;
  };
  watermarkPatch: {
    text: string;
    opacity: number;
    size: number;
  };
  teleprompterPatch: Pick<TeleprompterSettings, 'script' | 'fontSize' | 'scrollSpeed'>;
}

const VALID_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(max, value));
}

export function sanitizeFirestoreId(raw: string | null | undefined, fallback: string): string {
  const cleaned = (raw ?? '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 128);
  if (cleaned.length > 0 && VALID_ID_RE.test(cleaned)) {
    return cleaned;
  }
  return fallback;
}

export function sanitizeOptionalFirestoreId(raw: string | null | undefined): string {
  if (!raw) return '';
  const cleaned = raw
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .slice(0, 128);
  return cleaned;
}

export function sanitizeHexColor(raw: unknown, fallback = '#2563eb'): string {
  if (typeof raw === 'string' && HEX_COLOR_RE.test(raw.trim())) {
    return raw.trim();
  }
  return fallback;
}

export function isValidCloudImageDataUrl(url: unknown): url is string {
  if (typeof url !== 'string') return false;
  if (url.length < 24 || url.length > MAX_CLOUD_SLIDE_DATA_URL_CHARS) return false;
  return (
    url.startsWith('data:image/png;base64,') ||
    url.startsWith('data:image/jpeg;base64,') ||
    url.startsWith('data:image/webp;base64,')
  );
}

export function toCloudResolution(res: VideoResolutionPreset): CloudResolution {
  if (res === '2160p') return '4k';
  if (
    res === '1440p' ||
    res === '1080p' ||
    res === '720p' ||
    res === '480p' ||
    res === '360p'
  ) {
    return res;
  }
  return '1080p';
}

export function fromCloudResolution(res: unknown): VideoResolutionPreset {
  if (res === '4k' || res === '2160p') return '2160p';
  if (
    res === '1440p' ||
    res === '1080p' ||
    res === '720p' ||
    res === '480p' ||
    res === '360p'
  ) {
    return res;
  }
  return '1080p';
}

export function toCloudWatermarkSize(size: number): CloudWatermarkSize {
  if (!Number.isFinite(size)) return 'md';
  if (size <= 0.85) return 'sm';
  if (size >= 1.3) return 'lg';
  return 'md';
}

export function fromCloudWatermarkSize(size: unknown): number {
  if (size === 'sm') return 0.75;
  if (size === 'lg') return 1.45;
  return 1.0;
}

export function toCloudFilterPreset(preset: CameraFilterPreset | string): CloudFilterPreset {
  switch (preset) {
    case 'studio-warm':
      return 'studio-warm';
    case 'cool-crisp':
      return 'cool-crisp';
    case 'cinema':
    case 'cinematic':
      return 'cinematic';
    case 'bw':
    case 'monochrome':
      return 'monochrome';
    case 'vintage':
    case 'soft-glow':
      return 'soft-glow';
    default:
      return 'none';
  }
}

export function fromCloudFilterPreset(preset: unknown): CameraFilterPreset {
  switch (preset) {
    case 'studio-warm':
      return 'studio-warm';
    case 'cool-crisp':
      return 'cool-crisp';
    case 'cinematic':
    case 'cinema':
      return 'cinema';
    case 'monochrome':
    case 'bw':
      return 'bw';
    case 'soft-glow':
    case 'vintage':
      return 'vintage';
    default:
      return 'none';
  }
}

export function toCloudSlideSourceType(src: SlideItem['sourceType']): CloudSlideSourceType {
  if (src === 'image' || src === 'pdf' || src === 'pptx' || src === 'template') {
    return src;
  }
  return 'template';
}

export function buildWorkspaceMutableFields(input: {
  displayName: string | null | undefined;
  activeDeckId: string;
  activeSceneId: string | null | undefined;
}): CloudWorkspaceMutable {
  return {
    displayName: (input.displayName ?? '').trim().slice(0, 80),
    activeDeckId: sanitizeFirestoreId(input.activeDeckId, DEFAULT_CLOUD_DECK_ID),
    activeSceneId: sanitizeOptionalFirestoreId(input.activeSceneId),
  };
}

export function buildPreferencesMutableFields(input: {
  themePreference: ThemePreference;
  stageConfig: StageConfig;
  stageDesign: StageDesignConfig;
  teleprompter: TeleprompterSettings;
  audioNormalizationEnabled: boolean;
  audioTargetPeakDbfs: number;
}): CloudStudioPreferencesMutable {
  const themePreference: ThemePreference =
    input.themePreference === 'light' ||
    input.themePreference === 'dark' ||
    input.themePreference === 'system'
      ? input.themePreference
      : 'system';

  const aspectRatio: AspectRatio =
    input.stageConfig.aspectRatio === '9:16' || input.stageConfig.aspectRatio === '1:1'
      ? input.stageConfig.aspectRatio
      : '16:9';

  const layout: LayoutMode =
    input.stageConfig.layout === 'side-by-side' ||
    input.stageConfig.layout === 'screen-only' ||
    input.stageConfig.layout === 'camera-only'
      ? input.stageConfig.layout
      : 'pip';

  const lowerThirdStyle: 'broadcast' | 'glass' | 'minimal' =
    input.stageDesign.lowerThird.style === 'broadcast' ||
    input.stageDesign.lowerThird.style === 'glass'
      ? input.stageDesign.lowerThird.style
      : 'minimal';

  return {
    themePreference,
    aspectRatio,
    resolution: toCloudResolution(input.stageConfig.resolution),
    layout,
    backdropId: sanitizeFirestoreId(input.stageConfig.backdropId, 'obsidian-studio').slice(0, 64),
    slidePadding: Math.round(clampNumber(input.stageConfig.slidePadding, 0, 80, 0)),
    slideRadius: Math.round(clampNumber(input.stageConfig.slideRadius, 0, 36, 0)),
    audioNormalizationEnabled: Boolean(input.audioNormalizationEnabled),
    audioTargetPeakDbfs: Number(
      clampNumber(
        input.audioTargetPeakDbfs,
        -12,
        -0.5,
        DEFAULT_AUDIO_NORMALIZATION.targetPeakDbfs
      ).toFixed(2)
    ),
    lowerThirdName: (input.stageDesign.lowerThird.name ?? '').slice(0, 80),
    lowerThirdTitle: (input.stageDesign.lowerThird.title ?? '').slice(0, 120),
    lowerThirdStyle,
    lowerThirdAccent: sanitizeHexColor(input.stageDesign.lowerThird.accentColor, '#2563eb'),
    watermarkText: (input.stageDesign.watermark.text ?? '').slice(0, 60),
    watermarkOpacity: Number(
      clampNumber(input.stageDesign.watermark.opacity, 0.1, 1.0, 0.65).toFixed(2)
    ),
    watermarkSize: toCloudWatermarkSize(input.stageDesign.watermark.size),
    teleprompterScript: (input.teleprompter.script ?? '').slice(0, 20000),
    teleprompterFontSize: Math.round(clampNumber(input.teleprompter.fontSize, 14, 42, 22)),
    teleprompterScrollSpeed: Math.round(clampNumber(input.teleprompter.scrollSpeed, 10, 120, 32)),
  };
}

export function hydratePreferencesFromCloud(
  raw: Record<string, unknown>
): HydratedCloudPreferences {
  const themePreference: ThemePreference =
    raw.themePreference === 'light' ||
    raw.themePreference === 'dark' ||
    raw.themePreference === 'system'
      ? raw.themePreference
      : 'system';

  const aspectRatio: AspectRatio =
    raw.aspectRatio === '9:16' || raw.aspectRatio === '1:1' ? raw.aspectRatio : '16:9';

  const layout: LayoutMode =
    raw.layout === 'side-by-side' ||
    raw.layout === 'screen-only' ||
    raw.layout === 'camera-only'
      ? raw.layout
      : 'pip';

  const lowerThirdStyle: 'broadcast' | 'glass' | 'minimal' =
    raw.lowerThirdStyle === 'broadcast' || raw.lowerThirdStyle === 'glass'
      ? raw.lowerThirdStyle
      : 'minimal';

  return {
    themePreference,
    stagePatch: {
      aspectRatio,
      resolution: fromCloudResolution(raw.resolution),
      layout,
      backdropId:
        typeof raw.backdropId === 'string' && raw.backdropId.trim()
          ? raw.backdropId.trim().slice(0, 64)
          : 'obsidian-studio',
      slidePadding: Math.round(clampNumber(raw.slidePadding, 0, 80, 0)),
      slideRadius: Math.round(clampNumber(raw.slideRadius, 0, 36, 0)),
    },
    audioNormalizationEnabled:
      typeof raw.audioNormalizationEnabled === 'boolean'
        ? raw.audioNormalizationEnabled
        : DEFAULT_AUDIO_NORMALIZATION.enabled,
    audioTargetPeakDbfs: clampNumber(
      raw.audioTargetPeakDbfs,
      -12,
      -0.5,
      DEFAULT_AUDIO_NORMALIZATION.targetPeakDbfs
    ),
    lowerThirdPatch: {
      name: typeof raw.lowerThirdName === 'string' ? raw.lowerThirdName.slice(0, 80) : '',
      title: typeof raw.lowerThirdTitle === 'string' ? raw.lowerThirdTitle.slice(0, 120) : '',
      style: lowerThirdStyle,
      accentColor: sanitizeHexColor(raw.lowerThirdAccent, '#2563eb'),
    },
    watermarkPatch: {
      text: typeof raw.watermarkText === 'string' ? raw.watermarkText.slice(0, 60) : '',
      opacity: clampNumber(raw.watermarkOpacity, 0.2, 1.0, 0.65),
      size: fromCloudWatermarkSize(raw.watermarkSize),
    },
    teleprompterPatch: {
      script: typeof raw.teleprompterScript === 'string' ? raw.teleprompterScript.slice(0, 20000) : '',
      fontSize: Math.round(clampNumber(raw.teleprompterFontSize, 14, 42, 22)),
      scrollSpeed: Math.round(clampNumber(raw.teleprompterScrollSpeed, 10, 120, 32)),
    },
  };
}

function sanitizeOverlayForCloud(ov: StageTextOverlay, index: number): StageTextOverlay {
  const style: StageTextOverlay['style'] =
    ov.style === 'headline' || ov.style === 'callout' || ov.style === 'badge'
      ? ov.style
      : 'callout';
  return {
    id: sanitizeFirestoreId(ov.id, `ov-${index + 1}`),
    text: (ov.text ?? '').slice(0, 140),
    style,
    x: Number(clampNumber(ov.x, 0, 1, 0.5).toFixed(4)),
    y: Number(clampNumber(ov.y, 0, 1, 0.2).toFixed(4)),
    textColor: sanitizeHexColor(ov.textColor, '#ffffff'),
    bgColor: sanitizeHexColor(ov.bgColor, '#0f172a'),
    fontSize: Math.round(clampNumber(ov.fontSize, 12, 96, 24)),
  };
}

const VALID_VIRTUAL_BGS = new Set<VirtualBgMode>([
  'none',
  'remove',
  'blur-light',
  'blur-strong',
  'studio-dark',
  'modern-office',
  'bokeh',
  'color',
  'custom',
]);

export function buildScenePresetMutableFields(scene: StudioScenePreset): CloudScenePresetMutable {
  const fx = scene.webcam.effects ?? DEFAULT_WEBCAM_EFFECTS;
  const rawBg = fx.virtualBg;
  const virtualBg: VirtualBgMode = VALID_VIRTUAL_BGS.has(rawBg) ? rawBg : 'none';

  const layout: LayoutMode =
    scene.layout === 'side-by-side' ||
    scene.layout === 'screen-only' ||
    scene.layout === 'camera-only'
      ? scene.layout
      : 'pip';

  const shape: WebcamShape =
    scene.webcam.shape === 'rounded' || scene.webcam.shape === 'square'
      ? scene.webcam.shape
      : 'circle';

  const borderStyle: WebcamBorderStyle =
    scene.webcam.borderStyle === 'none' ||
    scene.webcam.borderStyle === 'bright' ||
    scene.webcam.borderStyle === 'accent'
      ? scene.webcam.borderStyle
      : 'subtle';

  return {
    name: (scene.name ?? '').trim().slice(0, 32) || 'Custom Scene',
    isBuiltIn: Boolean(scene.isBuiltIn),
    layout,
    backdropId: sanitizeFirestoreId(scene.backdropId, 'obsidian-studio').slice(0, 64),
    slidePadding: Math.round(clampNumber(scene.slidePadding, 0, 80, 0)),
    slideRadius: Math.round(clampNumber(scene.slideRadius, 0, 36, 0)),
    lowerThirdEnabled: Boolean(scene.lowerThirdEnabled),
    webcam: {
      enabled: Boolean(scene.webcam.enabled),
      shape,
      scale: Number(clampNumber(scene.webcam.scale, 0.16, 0.48, 0.28).toFixed(3)),
      x: Number(clampNumber(scene.webcam.x, 0, 1, 0.86).toFixed(4)),
      y: Number(clampNumber(scene.webcam.y, 0, 1, 0.77).toFixed(4)),
      borderStyle,
      shadow: Boolean(scene.webcam.shadow),
      effects: {
        filterPreset: toCloudFilterPreset(fx.filterPreset),
        brightness: Math.round(clampNumber(fx.brightness, 50, 160, 100)),
        contrast: Math.round(clampNumber(fx.contrast, 50, 160, 100)),
        saturation: Math.round(clampNumber(fx.saturation, 0, 200, 100)),
        skinSmooth: Math.round(clampNumber(fx.skinSmooth, 0, 100, 0)),
        lowLightBoost: Boolean(fx.lowLightBoost),
        lowLightStrength: Math.round(clampNumber(fx.lowLightLevel, 0, 100, 45)),
        virtualBg,
        customBgColor: sanitizeHexColor(fx.customBgColor, '#1e293b'),
        bgEdgeFeather: Math.round(clampNumber(fx.bgEdgeFeather, 0, 100, 2)),
      },
    },
    textOverlays: (scene.textOverlays ?? [])
      .slice(0, MAX_CLOUD_TEXT_OVERLAYS)
      .map((ov, i) => sanitizeOverlayForCloud(ov, i)),
  };
}

export function hydrateScenePresetFromCloud(
  docId: string,
  raw: Record<string, unknown>
): StudioScenePreset | null {
  if (typeof raw.name !== 'string' || !raw.name.trim()) return null;
  const wc = (raw.webcam as Record<string, unknown> | undefined) ?? {};
  const fx = (wc.effects as Record<string, unknown> | undefined) ?? {};

  const layout: LayoutMode =
    raw.layout === 'side-by-side' ||
    raw.layout === 'screen-only' ||
    raw.layout === 'camera-only'
      ? raw.layout
      : 'pip';

  const shape: WebcamShape =
    wc.shape === 'rounded' || wc.shape === 'square' ? wc.shape : 'circle';

  const borderStyle: WebcamBorderStyle =
    wc.borderStyle === 'none' || wc.borderStyle === 'bright' || wc.borderStyle === 'accent'
      ? wc.borderStyle
      : 'subtle';

  const rawOverlays = Array.isArray(raw.textOverlays) ? raw.textOverlays : [];
  const textOverlays: StageTextOverlay[] = rawOverlays
    .slice(0, MAX_CLOUD_TEXT_OVERLAYS)
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((ov, idx) =>
      sanitizeOverlayForCloud(
        {
          id: typeof ov.id === 'string' ? ov.id : `ov-${idx + 1}`,
          text: typeof ov.text === 'string' ? ov.text : '',
          style:
            ov.style === 'headline' || ov.style === 'callout' || ov.style === 'badge'
              ? ov.style
              : 'callout',
          x: typeof ov.x === 'number' ? ov.x : 0.5,
          y: typeof ov.y === 'number' ? ov.y : 0.2,
          textColor: typeof ov.textColor === 'string' ? ov.textColor : '#ffffff',
          bgColor: typeof ov.bgColor === 'string' ? ov.bgColor : '#0f172a',
          fontSize: typeof ov.fontSize === 'number' ? ov.fontSize : 24,
        },
        idx
      )
    );

  const virtualBg: VirtualBgMode =
    typeof fx.virtualBg === 'string' && VALID_VIRTUAL_BGS.has(fx.virtualBg as VirtualBgMode)
      ? (fx.virtualBg as VirtualBgMode)
      : 'none';

  return {
    id: sanitizeFirestoreId(docId, `scene-${Date.now()}`),
    name: raw.name.trim().slice(0, 32),
    isBuiltIn: Boolean(raw.isBuiltIn),
    layout,
    backdropId:
      typeof raw.backdropId === 'string' && raw.backdropId.trim()
        ? raw.backdropId.trim().slice(0, 64)
        : 'obsidian-studio',
    slidePadding: Math.round(clampNumber(raw.slidePadding, 0, 80, 0)),
    slideRadius: Math.round(clampNumber(raw.slideRadius, 0, 36, 0)),
    lowerThirdEnabled: Boolean(raw.lowerThirdEnabled),
    webcam: {
      enabled: typeof wc.enabled === 'boolean' ? wc.enabled : true,
      shape,
      scale: clampNumber(wc.scale, 0.16, 0.48, 0.28),
      x: clampNumber(wc.x, 0, 1, 0.86),
      y: clampNumber(wc.y, 0, 1, 0.77),
      borderStyle,
      shadow: typeof wc.shadow === 'boolean' ? wc.shadow : true,
      effects: {
        ...DEFAULT_WEBCAM_EFFECTS,
        filterPreset: fromCloudFilterPreset(fx.filterPreset),
        brightness: clampNumber(fx.brightness, 70, 180, 100),
        contrast: clampNumber(fx.contrast, 70, 140, 100),
        saturation: clampNumber(fx.saturation, 50, 160, 100),
        skinSmooth: clampNumber(fx.skinSmooth, 0, 100, 0),
        lowLightBoost: Boolean(fx.lowLightBoost),
        lowLightLevel: clampNumber(fx.lowLightStrength, 0, 100, 45),
        virtualBg,
        customBgUrl: null,
        customBgColor: sanitizeHexColor(fx.customBgColor, '#1e293b'),
        bgEdgeFeather: clampNumber(fx.bgEdgeFeather, 0, 8, 2),
      },
    },
    textOverlays,
  };
}

export function buildSlideDeckMutableFields(input: {
  title: string;
  slideCount: number;
  activeSlideIndex: number;
  autoAdvanceLoop: boolean;
}): CloudSlideDeckMutable {
  const safeCount = Math.round(clampNumber(input.slideCount, 0, MAX_CLOUD_SLIDES, 0));
  const maxIndex = Math.max(0, Math.min(99, safeCount > 0 ? safeCount - 1 : 0));
  return {
    title: (input.title ?? '').trim().slice(0, 100) || DEFAULT_CLOUD_DECK_TITLE,
    slideCount: safeCount,
    activeSlideIndex: Math.round(clampNumber(input.activeSlideIndex, 0, maxIndex, 0)),
    autoAdvanceLoop: Boolean(input.autoAdvanceLoop),
  };
}

export function buildSlideDocMutableFields(
  slide: SlideItem,
  orderIndex: number,
  compressedDataUrl: string,
  compressedWidth?: number,
  compressedHeight?: number
): CloudSlideDocMutable {
  const transition: SlideTransitionEffect =
    slide.transition === 'fade' ||
    slide.transition === 'slide' ||
    slide.transition === 'push' ||
    slide.transition === 'none'
      ? slide.transition
      : 'fade';

  const adj = slide.adjustments ?? DEFAULT_CLOUD_SLIDE_ADJUSTMENTS;

  return {
    orderIndex: Math.round(clampNumber(orderIndex, 0, 99, 0)),
    title: (slide.title ?? '').trim().slice(0, 120) || `Slide ${orderIndex + 1}`,
    dataUrl: compressedDataUrl,
    width: Math.round(clampNumber(compressedWidth ?? slide.width, 16, 7680, 1280)),
    height: Math.round(clampNumber(compressedHeight ?? slide.height, 16, 4320, 720)),
    sourceType: toCloudSlideSourceType(slide.sourceType),
    notes: (slide.notes ?? '').slice(0, 4000),
    autoAdvanceSec: Math.round(clampNumber(slide.autoAdvanceSec, 0, 600, 0)),
    transition,
    adjustments: {
      brightness: Math.round(clampNumber(adj.brightness, 50, 150, 100)),
      contrast: Math.round(clampNumber(adj.contrast, 50, 150, 100)),
      saturation: Math.round(clampNumber(adj.saturation, 0, 200, 100)),
    },
  };
}

export function hydrateSlideFromCloud(
  docId: string,
  raw: Record<string, unknown>
): { slide: SlideItem; orderIndex: number } | null {
  if (!isValidCloudImageDataUrl(raw.dataUrl)) return null;
  const orderIndex = Math.round(clampNumber(raw.orderIndex, 0, 99, 0));
  const title =
    typeof raw.title === 'string' && raw.title.trim()
      ? raw.title.trim().slice(0, 120)
      : `Slide ${orderIndex + 1}`;
  const sourceType: SlideItem['sourceType'] =
    raw.sourceType === 'image' ||
    raw.sourceType === 'pdf' ||
    raw.sourceType === 'pptx' ||
    raw.sourceType === 'template'
      ? raw.sourceType
      : 'template';

  const transition: SlideTransitionEffect =
    raw.transition === 'fade' ||
    raw.transition === 'slide' ||
    raw.transition === 'push' ||
    raw.transition === 'none'
      ? raw.transition
      : 'fade';

  const rawAdj = (raw.adjustments as Record<string, unknown> | undefined) ?? {};
  const adjustments: SlideAdjustments = {
    brightness: Math.round(clampNumber(rawAdj.brightness, 50, 150, 100)),
    contrast: Math.round(clampNumber(rawAdj.contrast, 50, 150, 100)),
    saturation: Math.round(clampNumber(rawAdj.saturation, 0, 200, 100)),
  };

  return {
    orderIndex,
    slide: {
      id: sanitizeFirestoreId(docId, `slide-${orderIndex + 1}`),
      title,
      dataUrl: raw.dataUrl,
      width: Math.round(clampNumber(raw.width, 16, 7680, 1280)),
      height: Math.round(clampNumber(raw.height, 16, 4320, 720)),
      sourceType,
      notes: typeof raw.notes === 'string' ? raw.notes.slice(0, 4000) : undefined,
      autoAdvanceSec: Math.round(clampNumber(raw.autoAdvanceSec, 0, 600, 0)),
      transition,
      adjustments,
    },
  };
}

/**
 * Deterministic lightweight fingerprint for echo-loop prevention and minimal-diff writes.
 */
export function computeSyncFingerprint(value: unknown): string {
  return JSON.stringify(value);
}

/**
 * Compresses any slide image data URL in the browser so it always satisfies Firestore's
 * 450KB limit and allowed MIME prefixes (png/jpeg/webp) while preserving visual crispness.
 */
export async function compressSlideDataUrlForCloud(
  dataUrl: string,
  fallbackWidth: number,
  fallbackHeight: number,
  maxChars = TARGET_CLOUD_SLIDE_DATA_URL_CHARS
): Promise<{ dataUrl: string; width: number; height: number } | null> {
  if (isValidCloudImageDataUrl(dataUrl) && dataUrl.length <= maxChars) {
    return {
      dataUrl,
      width: Math.round(clampNumber(fallbackWidth, 16, 7680, 1280)),
      height: Math.round(clampNumber(fallbackHeight, 16, 4320, 720)),
    };
  }

  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    return isValidCloudImageDataUrl(dataUrl)
      ? {
          dataUrl,
          width: Math.round(clampNumber(fallbackWidth, 16, 7680, 1280)),
          height: Math.round(clampNumber(fallbackHeight, 16, 4320, 720)),
        }
      : null;
  }

  const img = await new Promise<HTMLImageElement | null>((resolve) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => resolve(null);
    el.src = dataUrl;
  });

  if (!img || img.naturalWidth < 16 || img.naturalHeight < 16) {
    return null;
  }

  const attempts: Array<{ maxW: number; maxH: number; quality: number }> = [
    { maxW: 1280, maxH: 720, quality: 0.82 },
    { maxW: 1280, maxH: 720, quality: 0.66 },
    { maxW: 1024, maxH: 576, quality: 0.56 },
    { maxW: 854, maxH: 480, quality: 0.48 },
    { maxW: 640, maxH: 360, quality: 0.42 },
  ];

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  for (const step of attempts) {
    const scale = Math.min(1, step.maxW / img.naturalWidth, step.maxH / img.naturalHeight);
    const w = Math.max(16, Math.round(img.naturalWidth * scale));
    const h = Math.max(16, Math.round(img.naturalHeight * scale));
    canvas.width = w;
    canvas.height = h;
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);

    const encoded = canvas.toDataURL('image/jpeg', step.quality);
    if (isValidCloudImageDataUrl(encoded) && encoded.length <= MAX_CLOUD_SLIDE_DATA_URL_CHARS) {
      return { dataUrl: encoded, width: w, height: h };
    }
  }

  return null;
}

export type CloudMediaAssetKind = 'watermark-logo' | 'virtual-bg';

export interface CloudMediaAssetMutable {
  kind: CloudMediaAssetKind;
  dataUrl: string;
  width: number;
  height: number;
}

export function buildMediaAssetMutableFields(input: {
  kind: CloudMediaAssetKind;
  dataUrl: string;
  width: number;
  height: number;
}): CloudMediaAssetMutable {
  return {
    kind: input.kind === 'watermark-logo' ? 'watermark-logo' : 'virtual-bg',
    dataUrl: input.dataUrl,
    width: Math.round(clampNumber(input.width, 16, 7680, 512)),
    height: Math.round(clampNumber(input.height, 16, 4320, 512)),
  };
}

export function hydrateMediaAssetFromCloud(
  docId: string,
  raw: Record<string, unknown>
): { kind: CloudMediaAssetKind; dataUrl: string; width: number; height: number } | null {
  const kind: CloudMediaAssetKind | null =
    docId === 'watermark-logo' || raw.kind === 'watermark-logo'
      ? 'watermark-logo'
      : docId === 'virtual-bg' || raw.kind === 'virtual-bg'
        ? 'virtual-bg'
        : null;
  if (!kind || !isValidCloudImageDataUrl(raw.dataUrl)) return null;
  return {
    kind,
    dataUrl: raw.dataUrl,
    width: Math.round(clampNumber(raw.width, 16, 7680, 512)),
    height: Math.round(clampNumber(raw.height, 16, 4320, 512)),
  };
}

/**
 * Compresses custom studio media assets (transparent watermark logos or virtual background photos)
 * to fit within Firestore's 450KB limit while preserving alpha transparency for logos.
 */
export async function compressMediaAssetForCloud(
  dataUrl: string,
  kind: CloudMediaAssetKind
): Promise<{ dataUrl: string; width: number; height: number } | null> {
  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    return isValidCloudImageDataUrl(dataUrl)
      ? { dataUrl, width: 512, height: 512 }
      : null;
  }

  const img = await new Promise<HTMLImageElement | null>((resolve) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => resolve(null);
    el.src = dataUrl;
  });

  if (!img || img.naturalWidth < 16 || img.naturalHeight < 16) {
    return null;
  }

  if (isValidCloudImageDataUrl(dataUrl) && dataUrl.length <= TARGET_CLOUD_SLIDE_DATA_URL_CHARS) {
    return {
      dataUrl,
      width: Math.round(clampNumber(img.naturalWidth, 16, 7680, 512)),
      height: Math.round(clampNumber(img.naturalHeight, 16, 4320, 512)),
    };
  }

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  if (kind === 'watermark-logo') {
    const logoSteps = [512, 384, 256, 192];
    for (const maxDim of logoSteps) {
      const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
      const w = Math.max(16, Math.round(img.naturalWidth * scale));
      const h = Math.max(16, Math.round(img.naturalHeight * scale));
      canvas.width = w;
      canvas.height = h;
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);

      const png = canvas.toDataURL('image/png');
      if (isValidCloudImageDataUrl(png) && png.length <= MAX_CLOUD_SLIDE_DATA_URL_CHARS) {
        return { dataUrl: png, width: w, height: h };
      }
      const webp = canvas.toDataURL('image/webp', 0.85);
      if (isValidCloudImageDataUrl(webp) && webp.length <= MAX_CLOUD_SLIDE_DATA_URL_CHARS) {
        return { dataUrl: webp, width: w, height: h };
      }
    }
    return null;
  }

  return compressSlideDataUrlForCloud(dataUrl, img.naturalWidth, img.naturalHeight);
}
