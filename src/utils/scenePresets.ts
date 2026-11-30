import type {
  LayoutMode,
  StageConfig,
  StageDesignConfig,
  StageTextOverlay,
  StudioScenePreset,
  WebcamConfig,
} from '../types/studio';
import { DEFAULT_WEBCAM_EFFECTS } from './studioEffects';

export const SCENES_STORAGE_KEY = 'ntk-cam-studio-scenes-v1';

const VALID_LAYOUTS = new Set<LayoutMode>(['pip', 'side-by-side', 'screen-only', 'camera-only']);

function cloneOverlays(overlays: StageTextOverlay[]): StageTextOverlay[] {
  return overlays.map((ov) => ({ ...ov }));
}

function cloneScene(scene: StudioScenePreset): StudioScenePreset {
  return {
    ...scene,
    webcam: {
      ...scene.webcam,
      effects: { ...DEFAULT_WEBCAM_EFFECTS, ...scene.webcam.effects },
    },
    textOverlays: cloneOverlays(scene.textOverlays),
  };
}

/**
 * Built-in broadcast-ready starter scenes matching common recording formats:
 * Solo Talk, Interview, and Demo.
 */
export function createDefaultScenePresets(): StudioScenePreset[] {
  return [
    {
      id: 'scene-solo-talk',
      name: 'Solo Talk',
      isBuiltIn: true,
      layout: 'camera-only',
      backdropId: 'obsidian-studio',
      slidePadding: 0,
      slideRadius: 0,
      webcam: {
        enabled: true,
        shape: 'rounded',
        scale: 0.34,
        x: 0.5,
        y: 0.5,
        borderStyle: 'none',
        shadow: true,
        effects: {
          ...DEFAULT_WEBCAM_EFFECTS,
          filterPreset: 'studio-warm',
          skinSmooth: 24,
          virtualBg: 'studio-dark',
        },
      },
      lowerThirdEnabled: true,
      textOverlays: [
        {
          id: 'solo-talk-badge',
          text: 'SOLO TALK',
          style: 'badge',
          x: 0.14,
          y: 0.12,
          textColor: '#ffffff',
          bgColor: '#2563eb',
          fontSize: 18,
        },
      ],
    },
    {
      id: 'scene-interview',
      name: 'Interview',
      isBuiltIn: true,
      layout: 'side-by-side',
      backdropId: 'slate-depth',
      slidePadding: 28,
      slideRadius: 16,
      webcam: {
        enabled: true,
        shape: 'rounded',
        scale: 0.32,
        x: 0.84,
        y: 0.74,
        borderStyle: 'subtle',
        shadow: true,
        effects: {
          ...DEFAULT_WEBCAM_EFFECTS,
          filterPreset: 'cool-crisp',
          skinSmooth: 16,
          virtualBg: 'modern-office',
        },
      },
      lowerThirdEnabled: true,
      textOverlays: [
        {
          id: 'interview-callout',
          text: 'LIVE INTERVIEW',
          style: 'callout',
          x: 0.5,
          y: 0.1,
          textColor: '#ffffff',
          bgColor: '#0f172a',
          fontSize: 22,
        },
      ],
    },
    {
      id: 'scene-demo',
      name: 'Demo',
      isBuiltIn: true,
      layout: 'pip',
      backdropId: 'obsidian-studio',
      slidePadding: 0,
      slideRadius: 0,
      webcam: {
        enabled: true,
        shape: 'circle',
        scale: 0.26,
        x: 0.87,
        y: 0.78,
        borderStyle: 'accent',
        shadow: true,
        effects: {
          ...DEFAULT_WEBCAM_EFFECTS,
          filterPreset: 'none',
          virtualBg: 'blur-light',
        },
      },
      lowerThirdEnabled: false,
      textOverlays: [
        {
          id: 'demo-badge',
          text: 'LIVE DEMO',
          style: 'badge',
          x: 0.13,
          y: 0.11,
          textColor: '#ffffff',
          bgColor: '#059669',
          fontSize: 18,
        },
      ],
    },
  ];
}

/**
 * Captures the current layout, webcam effects/framing, lower-third toggle, and text overlays
 * into a new immutable named StudioScenePreset.
 */
export function createSceneFromStudioState(
  name: string,
  stage: StageConfig,
  webcam: WebcamConfig,
  design: StageDesignConfig,
  id?: string
): StudioScenePreset {
  const cleanName = name.trim().slice(0, 32) || 'Custom Scene';
  return {
    id: id ?? `scene-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: cleanName,
    isBuiltIn: false,
    layout: stage.layout,
    backdropId: stage.backdropId,
    slidePadding: stage.slidePadding,
    slideRadius: stage.slideRadius,
    webcam: {
      enabled: webcam.enabled,
      shape: webcam.shape,
      scale: webcam.scale,
      x: webcam.x,
      y: webcam.y,
      borderStyle: webcam.borderStyle,
      shadow: webcam.shadow,
      effects: { ...webcam.effects },
    },
    lowerThirdEnabled: design.lowerThird.enabled,
    textOverlays: cloneOverlays(design.textOverlays),
  };
}

/**
 * Updates an existing scene preset in-place with the current studio configuration.
 */
export function updateSceneFromStudioState(
  existing: StudioScenePreset,
  stage: StageConfig,
  webcam: WebcamConfig,
  design: StageDesignConfig
): StudioScenePreset {
  return {
    ...createSceneFromStudioState(existing.name, stage, webcam, design, existing.id),
    isBuiltIn: existing.isBuiltIn,
  };
}

/**
 * Deletes a custom scene preset by ID. Built-in presets are retained unless explicitly forced.
 */
export function deleteScenePreset(
  scenes: StudioScenePreset[],
  sceneId: string
): StudioScenePreset[] {
  return scenes.filter((s) => !(s.id === sceneId && !s.isBuiltIn));
}

/**
 * Produces a short, scannable summary of a scene's layout, webcam effects, and text overlays.
 */
export function describeSceneSummary(scene: StudioScenePreset): string {
  const layoutLabel =
    scene.layout === 'camera-only'
      ? 'Camera'
      : scene.layout === 'side-by-side'
        ? 'Split'
        : scene.layout === 'screen-only'
          ? 'Stage'
          : 'PiP';

  const bgLabel =
    scene.webcam.effects.virtualBg === 'none'
      ? scene.webcam.effects.filterPreset !== 'none'
        ? scene.webcam.effects.filterPreset
        : 'Natural Cam'
      : scene.webcam.effects.virtualBg === 'remove'
        ? 'Cutout BG'
        : scene.webcam.effects.virtualBg === 'blur-light' ||
            scene.webcam.effects.virtualBg === 'blur-strong'
          ? 'Blur BG'
          : scene.webcam.effects.virtualBg === 'modern-office'
            ? 'Office BG'
            : scene.webcam.effects.virtualBg === 'studio-dark'
              ? 'Studio BG'
              : scene.webcam.effects.virtualBg === 'bokeh'
                ? 'Bokeh BG'
                : 'Custom BG';

  const overlayCount = scene.textOverlays.length;
  const overlayLabel =
    overlayCount === 0 ? 'No text' : `${overlayCount} text${overlayCount === 1 ? '' : 's'}`;

  return `${layoutLabel} · ${bgLabel} · ${overlayLabel}`;
}

/**
 * Defensively parses saved Scene presets from JSON, falling back to default starter scenes.
 */
export function parseScenePresets(raw: string | null | undefined): StudioScenePreset[] {
  if (!raw) return createDefaultScenePresets();
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return createDefaultScenePresets();
    }
    const valid: StudioScenePreset[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      const obj = item as Record<string, unknown>;
      if (typeof obj.id !== 'string' || typeof obj.name !== 'string' || !obj.name.trim()) continue;
      if (typeof obj.layout !== 'string' || !VALID_LAYOUTS.has(obj.layout as LayoutMode)) continue;
      const wc = obj.webcam as Record<string, unknown> | undefined;
      if (!wc || typeof wc !== 'object') continue;
      const fx = (wc.effects as Record<string, unknown> | undefined) ?? {};
      const overlays = Array.isArray(obj.textOverlays)
        ? (obj.textOverlays as StageTextOverlay[]).filter(
            (ov) => ov && typeof ov.id === 'string' && typeof ov.text === 'string'
          )
        : [];

      valid.push(
        cloneScene({
          id: obj.id,
          name: obj.name.trim().slice(0, 32),
          isBuiltIn: Boolean(obj.isBuiltIn),
          layout: obj.layout as LayoutMode,
          backdropId: typeof obj.backdropId === 'string' ? obj.backdropId : 'obsidian-studio',
          slidePadding:
            typeof obj.slidePadding === 'number' && Number.isFinite(obj.slidePadding)
              ? Math.max(0, Math.min(80, obj.slidePadding))
              : 0,
          slideRadius:
            typeof obj.slideRadius === 'number' && Number.isFinite(obj.slideRadius)
              ? Math.max(0, Math.min(36, obj.slideRadius))
              : 0,
          webcam: {
            enabled: typeof wc.enabled === 'boolean' ? wc.enabled : true,
            shape:
              wc.shape === 'circle' || wc.shape === 'rounded' || wc.shape === 'square'
                ? wc.shape
                : 'circle',
            scale:
              typeof wc.scale === 'number' && Number.isFinite(wc.scale)
                ? Math.max(0.16, Math.min(0.48, wc.scale))
                : 0.28,
            x: typeof wc.x === 'number' && Number.isFinite(wc.x) ? wc.x : 0.86,
            y: typeof wc.y === 'number' && Number.isFinite(wc.y) ? wc.y : 0.77,
            borderStyle:
              wc.borderStyle === 'none' ||
              wc.borderStyle === 'subtle' ||
              wc.borderStyle === 'bright' ||
              wc.borderStyle === 'accent'
                ? wc.borderStyle
                : 'subtle',
            shadow: typeof wc.shadow === 'boolean' ? wc.shadow : true,
            effects: {
              ...DEFAULT_WEBCAM_EFFECTS,
              ...(fx as Partial<WebcamConfig['effects']>),
            },
          },
          lowerThirdEnabled: Boolean(obj.lowerThirdEnabled),
          textOverlays: overlays,
        })
      );
    }
    return valid.length > 0 ? valid : createDefaultScenePresets();
  } catch {
    return createDefaultScenePresets();
  }
}

export function loadScenePresets(): StudioScenePreset[] {
  if (typeof window === 'undefined') return createDefaultScenePresets();
  try {
    return parseScenePresets(window.localStorage.getItem(SCENES_STORAGE_KEY));
  } catch {
    return createDefaultScenePresets();
  }
}

export function saveScenePresets(scenes: StudioScenePreset[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SCENES_STORAGE_KEY, JSON.stringify(scenes));
  } catch {
    // Ignore storage quota or private-mode errors
  }
}
