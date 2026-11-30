import type {
  AudioMixerConfig,
  AutoZoomConfig,
  SlideItem,
  StageConfig,
  StageDesignConfig,
  StudioScenePreset,
  ThemePreference,
  WebcamConfig,
} from '../types/studio';
import type { TeleprompterSettings } from '../components/Teleprompter';
import { DEFAULT_STAGE_DESIGN, DEFAULT_WEBCAM_EFFECTS } from './studioEffects';
import { DEFAULT_AUDIO_MIXER } from './audioMixer';
import { DEFAULT_AUTO_ZOOM_CONFIG } from './autoZoom';

export interface StudioProjectBundle {
  format: 'ntk-cam-studio-project';
  version: 1;
  exportedAt: string;
  deckTitle: string;
  activeSlideIndex: number;
  autoAdvanceLoop: boolean;
  slides: SlideItem[];
  scenes: StudioScenePreset[];
  activeSceneId: string | null;
  stageConfig: StageConfig;
  webcamConfig: WebcamConfig;
  stageDesign: StageDesignConfig;
  teleprompter: Pick<TeleprompterSettings, 'script' | 'fontSize' | 'scrollSpeed' | 'opacity' | 'mirror'>;
  audioNormalizationEnabled: boolean;
  audioTargetPeakDbfs: number;
  audioMixer: AudioMixerConfig;
  themePreference: ThemePreference;
  autoZoomConfig?: AutoZoomConfig;
}

export function buildProjectBackupFilename(deckTitle: string, date = new Date()): string {
  const slug =
    deckTitle
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'studio-project';
  const stamp = date.toISOString().slice(0, 10);
  return `${slug}-${stamp}.ntkstudio.json`;
}

export function serializeStudioProjectBundle(input: Omit<StudioProjectBundle, 'format' | 'version' | 'exportedAt'>): string {
  const bundle: StudioProjectBundle = {
    format: 'ntk-cam-studio-project',
    version: 1,
    exportedAt: new Date().toISOString(),
    ...input,
  };
  return JSON.stringify(bundle, null, 2);
}

export function parseStudioProjectBundle(rawJson: string): StudioProjectBundle {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error('Invalid project file: could not parse JSON.');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Invalid project file format.');
  }

  const obj = parsed as Record<string, unknown>;
  if (obj.format !== 'ntk-cam-studio-project' || obj.version !== 1) {
    throw new Error('Unsupported project bundle format. Please choose a .ntkstudio.json backup.');
  }

  if (!Array.isArray(obj.slides) || obj.slides.length === 0) {
    throw new Error('Project backup contains no valid slides.');
  }

  const slides: SlideItem[] = obj.slides
    .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === 'object'))
    .filter((s) => typeof s.dataUrl === 'string' && s.dataUrl.startsWith('data:image/'))
    .slice(0, 100)
    .map((s, idx) => ({
      id: typeof s.id === 'string' && s.id.trim() ? s.id.trim() : `imported-slide-${idx + 1}`,
      title: typeof s.title === 'string' && s.title.trim() ? s.title.trim().slice(0, 120) : `Slide ${idx + 1}`,
      dataUrl: s.dataUrl as string,
      width: typeof s.width === 'number' && s.width >= 16 ? Math.round(s.width) : 1280,
      height: typeof s.height === 'number' && s.height >= 16 ? Math.round(s.height) : 720,
      sourceType:
        s.sourceType === 'image' ||
        s.sourceType === 'pdf' ||
        s.sourceType === 'pptx' ||
        s.sourceType === 'template' ||
        s.sourceType === 'starter'
          ? s.sourceType
          : 'image',
      notes: typeof s.notes === 'string' ? s.notes.slice(0, 4000) : undefined,
      autoAdvanceSec:
        typeof s.autoAdvanceSec === 'number' && Number.isFinite(s.autoAdvanceSec)
          ? Math.max(0, Math.min(600, Math.round(s.autoAdvanceSec)))
          : 0,
      transition:
        s.transition === 'fade' ||
        s.transition === 'slide' ||
        s.transition === 'push' ||
        s.transition === 'none'
          ? s.transition
          : 'fade',
      adjustments:
        s.adjustments && typeof s.adjustments === 'object'
          ? {
              brightness: Number((s.adjustments as Record<string, unknown>).brightness) || 100,
              contrast: Number((s.adjustments as Record<string, unknown>).contrast) || 100,
              saturation: Number((s.adjustments as Record<string, unknown>).saturation) || 100,
            }
          : undefined,
    }));

  if (slides.length === 0) {
    throw new Error('No valid slide images were found inside this project backup.');
  }

  const rawStage = (obj.stageConfig as Record<string, unknown> | undefined) ?? {};
  const stageConfig: StageConfig = {
    aspectRatio:
      rawStage.aspectRatio === '9:16' || rawStage.aspectRatio === '1:1'
        ? rawStage.aspectRatio
        : '16:9',
    resolution:
      rawStage.resolution === '2160p' ||
      rawStage.resolution === '1440p' ||
      rawStage.resolution === '1080p' ||
      rawStage.resolution === '720p' ||
      rawStage.resolution === '480p' ||
      rawStage.resolution === '360p'
        ? rawStage.resolution
        : '1080p',
    layout:
      rawStage.layout === 'side-by-side' ||
      rawStage.layout === 'screen-only' ||
      rawStage.layout === 'camera-only'
        ? rawStage.layout
        : 'pip',
    sourceMode: rawStage.sourceMode === 'screen' ? 'screen' : 'slides',
    backdropId:
      typeof rawStage.backdropId === 'string' && rawStage.backdropId.trim()
        ? rawStage.backdropId.trim()
        : 'obsidian-studio',
    slidePadding:
      typeof rawStage.slidePadding === 'number'
        ? Math.max(0, Math.min(80, Math.round(rawStage.slidePadding)))
        : 0,
    slideRadius:
      typeof rawStage.slideRadius === 'number'
        ? Math.max(0, Math.min(36, Math.round(rawStage.slideRadius)))
        : 0,
    transition:
      rawStage.transition === 'fade-black' || rawStage.transition === 'none'
        ? rawStage.transition
        : 'crossfade',
  };

  const rawDesign = (obj.stageDesign as Record<string, unknown> | undefined) ?? {};
  const rawLt = (rawDesign.lowerThird as Record<string, unknown> | undefined) ?? {};
  const rawWm = (rawDesign.watermark as Record<string, unknown> | undefined) ?? {};
  const stageDesign: StageDesignConfig = {
    lowerThird: {
      ...DEFAULT_STAGE_DESIGN.lowerThird,
      enabled: Boolean(rawLt.enabled),
      name: typeof rawLt.name === 'string' ? rawLt.name.slice(0, 80) : DEFAULT_STAGE_DESIGN.lowerThird.name,
      title: typeof rawLt.title === 'string' ? rawLt.title.slice(0, 120) : DEFAULT_STAGE_DESIGN.lowerThird.title,
      accentColor: typeof rawLt.accentColor === 'string' ? rawLt.accentColor : DEFAULT_STAGE_DESIGN.lowerThird.accentColor,
      style:
        rawLt.style === 'broadcast' || rawLt.style === 'glass' || rawLt.style === 'minimal'
          ? rawLt.style
          : DEFAULT_STAGE_DESIGN.lowerThird.style,
      x: typeof rawLt.x === 'number' ? Math.max(0, Math.min(1, rawLt.x)) : DEFAULT_STAGE_DESIGN.lowerThird.x,
      y: typeof rawLt.y === 'number' ? Math.max(0, Math.min(1, rawLt.y)) : DEFAULT_STAGE_DESIGN.lowerThird.y,
    },
    textOverlays: Array.isArray(rawDesign.textOverlays)
      ? (rawDesign.textOverlays as StageDesignConfig['textOverlays']).slice(0, 12)
      : [],
    watermark: {
      ...DEFAULT_STAGE_DESIGN.watermark,
      enabled: Boolean(rawWm.enabled),
      text: typeof rawWm.text === 'string' ? rawWm.text.slice(0, 60) : DEFAULT_STAGE_DESIGN.watermark.text,
      logoDataUrl:
        typeof rawWm.logoDataUrl === 'string' && rawWm.logoDataUrl.startsWith('data:image/')
          ? rawWm.logoDataUrl
          : null,
      opacity: typeof rawWm.opacity === 'number' ? Math.max(0.2, Math.min(1, rawWm.opacity)) : DEFAULT_STAGE_DESIGN.watermark.opacity,
      size: typeof rawWm.size === 'number' ? Math.max(0.6, Math.min(2, rawWm.size)) : DEFAULT_STAGE_DESIGN.watermark.size,
      x: typeof rawWm.x === 'number' ? Math.max(0, Math.min(1, rawWm.x)) : DEFAULT_STAGE_DESIGN.watermark.x,
      y: typeof rawWm.y === 'number' ? Math.max(0, Math.min(1, rawWm.y)) : DEFAULT_STAGE_DESIGN.watermark.y,
    },
    handRaised: Boolean(rawDesign.handRaised),
  };

  const rawWebcam = (obj.webcamConfig as Record<string, unknown> | undefined) ?? {};
  const rawFx = (rawWebcam.effects as Record<string, unknown> | undefined) ?? {};
  const webcamConfig: WebcamConfig = {
    enabled: typeof rawWebcam.enabled === 'boolean' ? rawWebcam.enabled : true,
    shape:
      rawWebcam.shape === 'rounded' || rawWebcam.shape === 'square' ? rawWebcam.shape : 'circle',
    scale:
      typeof rawWebcam.scale === 'number' ? Math.max(0.16, Math.min(0.48, rawWebcam.scale)) : 0.28,
    x: typeof rawWebcam.x === 'number' ? Math.max(0, Math.min(1, rawWebcam.x)) : 0.86,
    y: typeof rawWebcam.y === 'number' ? Math.max(0, Math.min(1, rawWebcam.y)) : 0.77,
    mirror: typeof rawWebcam.mirror === 'boolean' ? rawWebcam.mirror : true,
    autoCenter: Boolean(rawWebcam.autoCenter),
    backgroundBlur: Boolean(rawWebcam.backgroundBlur),
    borderStyle:
      rawWebcam.borderStyle === 'none' ||
      rawWebcam.borderStyle === 'bright' ||
      rawWebcam.borderStyle === 'accent'
        ? rawWebcam.borderStyle
        : 'subtle',
    shadow: typeof rawWebcam.shadow === 'boolean' ? rawWebcam.shadow : true,
    effects: {
      ...DEFAULT_WEBCAM_EFFECTS,
      ...(rawFx as Partial<WebcamConfig['effects']>),
      customBgUrl:
        typeof rawFx.customBgUrl === 'string' && rawFx.customBgUrl.startsWith('data:image/')
          ? rawFx.customBgUrl
          : null,
    },
  };

  const rawTele = (obj.teleprompter as Record<string, unknown> | undefined) ?? {};
  const rawMixer = (obj.audioMixer as Record<string, unknown> | undefined) ?? {};

  return {
    format: 'ntk-cam-studio-project',
    version: 1,
    exportedAt: typeof obj.exportedAt === 'string' ? obj.exportedAt : new Date().toISOString(),
    deckTitle:
      typeof obj.deckTitle === 'string' && obj.deckTitle.trim()
        ? obj.deckTitle.trim().slice(0, 100)
        : 'Imported Presentation',
    activeSlideIndex:
      typeof obj.activeSlideIndex === 'number'
        ? Math.max(0, Math.min(slides.length - 1, Math.round(obj.activeSlideIndex)))
        : 0,
    autoAdvanceLoop: Boolean(obj.autoAdvanceLoop),
    slides,
    scenes: Array.isArray(obj.scenes) ? (obj.scenes as StudioScenePreset[]).slice(0, 24) : [],
    activeSceneId: typeof obj.activeSceneId === 'string' ? obj.activeSceneId : null,
    stageConfig,
    webcamConfig,
    stageDesign,
    teleprompter: {
      script: typeof rawTele.script === 'string' ? rawTele.script.slice(0, 20000) : '',
      fontSize:
        typeof rawTele.fontSize === 'number'
          ? Math.max(14, Math.min(42, Math.round(rawTele.fontSize)))
          : 22,
      scrollSpeed:
        typeof rawTele.scrollSpeed === 'number'
          ? Math.max(10, Math.min(120, Math.round(rawTele.scrollSpeed)))
          : 32,
      opacity:
        typeof rawTele.opacity === 'number' ? Math.max(0.4, Math.min(1, rawTele.opacity)) : 0.9,
      mirror: Boolean(rawTele.mirror),
    },
    audioNormalizationEnabled:
      typeof obj.audioNormalizationEnabled === 'boolean' ? obj.audioNormalizationEnabled : true,
    audioTargetPeakDbfs:
      typeof obj.audioTargetPeakDbfs === 'number'
        ? Math.max(-12, Math.min(-0.5, obj.audioTargetPeakDbfs))
        : -1.5,
    audioMixer: {
      micVolume:
        typeof rawMixer.micVolume === 'number'
          ? Math.max(0, Math.min(1.5, rawMixer.micVolume))
          : DEFAULT_AUDIO_MIXER.micVolume,
      micMuted: Boolean(rawMixer.micMuted),
      micNoiseSuppressionEnabled:
        typeof rawMixer.micNoiseSuppressionEnabled === 'boolean'
          ? rawMixer.micNoiseSuppressionEnabled
          : DEFAULT_AUDIO_MIXER.micNoiseSuppressionEnabled,
      micNoiseGateEnabled:
        typeof rawMixer.micNoiseGateEnabled === 'boolean'
          ? rawMixer.micNoiseGateEnabled
          : DEFAULT_AUDIO_MIXER.micNoiseGateEnabled,
      micNoiseGateThresholdDb:
        typeof rawMixer.micNoiseGateThresholdDb === 'number'
          ? Math.max(-60, Math.min(-20, rawMixer.micNoiseGateThresholdDb))
          : DEFAULT_AUDIO_MIXER.micNoiseGateThresholdDb,
      screenAudioVolume:
        typeof rawMixer.screenAudioVolume === 'number'
          ? Math.max(0, Math.min(1.5, rawMixer.screenAudioVolume))
          : DEFAULT_AUDIO_MIXER.screenAudioVolume,
      screenAudioMuted: Boolean(rawMixer.screenAudioMuted),
      bgmPreset:
        rawMixer.bgmPreset === 'warm-studio' ||
        rawMixer.bgmPreset === 'focus-pulse' ||
        rawMixer.bgmPreset === 'minimal-chord' ||
        rawMixer.bgmPreset === 'custom'
          ? rawMixer.bgmPreset
          : DEFAULT_AUDIO_MIXER.bgmPreset,
      bgmVolume:
        typeof rawMixer.bgmVolume === 'number'
          ? Math.max(0, Math.min(1, rawMixer.bgmVolume))
          : DEFAULT_AUDIO_MIXER.bgmVolume,
      bgmMuted: Boolean(rawMixer.bgmMuted),
      bgmAutoDuckEnabled:
        typeof rawMixer.bgmAutoDuckEnabled === 'boolean'
          ? rawMixer.bgmAutoDuckEnabled
          : DEFAULT_AUDIO_MIXER.bgmAutoDuckEnabled,
      bgmDuckingDb:
        typeof rawMixer.bgmDuckingDb === 'number'
          ? Math.max(-24, Math.min(-4, rawMixer.bgmDuckingDb))
          : DEFAULT_AUDIO_MIXER.bgmDuckingDb,
    },
    themePreference:
      obj.themePreference === 'light' ||
      obj.themePreference === 'dark' ||
      obj.themePreference === 'system'
        ? obj.themePreference
        : 'system',
    autoZoomConfig:
      obj.autoZoomConfig && typeof obj.autoZoomConfig === 'object'
        ? {
            mode:
              (obj.autoZoomConfig as Record<string, unknown>).mode === 'subtle' ||
              (obj.autoZoomConfig as Record<string, unknown>).mode === 'dynamic'
                ? ((obj.autoZoomConfig as Record<string, unknown>).mode as AutoZoomConfig['mode'])
                : 'off',
            easingMs:
              typeof (obj.autoZoomConfig as Record<string, unknown>).easingMs === 'number'
                ? Math.max(
                    250,
                    Math.min(
                      1200,
                      Math.round((obj.autoZoomConfig as Record<string, unknown>).easingMs as number)
                    )
                  )
                : DEFAULT_AUTO_ZOOM_CONFIG.easingMs,
            holdSec:
              typeof (obj.autoZoomConfig as Record<string, unknown>).holdSec === 'number'
                ? Math.max(
                    0,
                    Math.min(15, (obj.autoZoomConfig as Record<string, unknown>).holdSec as number)
                  )
                : DEFAULT_AUTO_ZOOM_CONFIG.holdSec,
          }
        : undefined,
  };
}
