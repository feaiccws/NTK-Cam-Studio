import type {
  AutoZoomMode,
  InstantPresetId,
  StageConfig,
  StageDesignConfig,
  WebcamConfig,
} from '../types/studio';

export interface InstantPolishPreset {
  id: InstantPresetId;
  /** Novice-friendly plain-language title */
  name: string;
  /** Short plain-language description */
  summary: string;
  /** Exact pro technical readout shown alongside plain-language copy */
  techReadout: string;
  stagePatch: Partial<StageConfig>;
  webcamPatch: Partial<WebcamConfig>;
  autoZoomMode: AutoZoomMode;
  lowerThirdEnabled: boolean;
}

export const INSTANT_POLISH_PRESETS: ReadonlyArray<InstantPolishPreset> = [
  {
    id: 'solo-explainer',
    name: 'Solo Explainer',
    summary: 'Clean slides with a floating speaker bubble and soft frame.',
    techReadout: '16:9 · PiP · Auto-Zoom Subtle',
    stagePatch: {
      aspectRatio: '16:9',
      layout: 'pip',
      sourceMode: 'slides',
      backdropId: 'obsidian-studio',
      slidePadding: 28,
      slideRadius: 16,
      transition: 'crossfade',
    },
    webcamPatch: {
      enabled: true,
      shape: 'circle',
      scale: 0.27,
      x: 0.86,
      y: 0.77,
      borderStyle: 'subtle',
      shadow: true,
    },
    autoZoomMode: 'subtle',
    lowerThirdEnabled: true,
  },
  {
    id: 'slide-walkthrough',
    name: 'Slide Walkthrough',
    summary: 'Edge-to-edge crisp slides with dynamic click-to-zoom focus.',
    techReadout: '16:9 · Full Slide · Zoom 1.7×',
    stagePatch: {
      aspectRatio: '16:9',
      layout: 'pip',
      sourceMode: 'slides',
      backdropId: 'obsidian-studio',
      slidePadding: 0,
      slideRadius: 0,
      transition: 'crossfade',
    },
    webcamPatch: {
      enabled: true,
      shape: 'rounded',
      scale: 0.22,
      x: 0.88,
      y: 0.81,
      borderStyle: 'subtle',
      shadow: true,
    },
    autoZoomMode: 'dynamic',
    lowerThirdEnabled: false,
  },
  {
    id: 'live-class',
    name: 'Live Class',
    summary: 'Balanced side-by-side tutor & board view for live students.',
    techReadout: '16:9 · Split 2 · Tutor Card',
    stagePatch: {
      aspectRatio: '16:9',
      layout: 'side-by-side',
      sourceMode: 'slides',
      backdropId: 'midnight-indigo',
      slidePadding: 24,
      slideRadius: 14,
      transition: 'crossfade',
    },
    webcamPatch: {
      enabled: true,
      shape: 'rounded',
      scale: 0.3,
      x: 0.82,
      y: 0.72,
      borderStyle: 'accent',
      shadow: true,
    },
    autoZoomMode: 'off',
    lowerThirdEnabled: true,
  },
  {
    id: 'cam-only',
    name: 'Cam Only',
    summary: 'Full-frame presenter intro or coaching check-in.',
    techReadout: '16:9 · Camera 4 · Auto-Center',
    stagePatch: {
      aspectRatio: '16:9',
      layout: 'camera-only',
      backdropId: 'obsidian-studio',
      slidePadding: 20,
      slideRadius: 18,
      transition: 'crossfade',
    },
    webcamPatch: {
      enabled: true,
      autoCenter: true,
      borderStyle: 'subtle',
      shadow: true,
    },
    autoZoomMode: 'off',
    lowerThirdEnabled: true,
  },
];

export function getInstantPresetById(id: InstantPresetId): InstantPolishPreset {
  return INSTANT_POLISH_PRESETS.find((p) => p.id === id) ?? INSTANT_POLISH_PRESETS[0];
}

export function applyInstantPreset(
  presetId: InstantPresetId,
  currentStage: StageConfig,
  currentWebcam: WebcamConfig,
  currentDesign: StageDesignConfig
): {
  preset: InstantPolishPreset;
  stageConfig: StageConfig;
  webcamConfig: WebcamConfig;
  stageDesign: StageDesignConfig;
  autoZoomMode: AutoZoomMode;
} {
  const preset = getInstantPresetById(presetId);
  return {
    preset,
    stageConfig: {
      ...currentStage,
      ...preset.stagePatch,
    },
    webcamConfig: {
      ...currentWebcam,
      ...preset.webcamPatch,
    },
    stageDesign: {
      ...currentDesign,
      lowerThird: {
        ...currentDesign.lowerThird,
        enabled: preset.lowerThirdEnabled,
      },
    },
    autoZoomMode: preset.autoZoomMode,
  };
}
