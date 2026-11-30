import type { AspectRatio, VideoResolutionPreset } from '../types/studio';
import { getCanvasDimensions } from './compositorMath';

export type VirtualOutputState = 'standby' | 'streaming' | 'pip-monitor';

export interface VirtualOutputDescriptor {
  state: VirtualOutputState;
  width: number;
  height: number;
  fps: number;
  protocolNote: string;
}

export function buildVirtualOutputDescriptor(params: {
  aspectRatio: AspectRatio;
  resolution: VideoResolutionPreset;
  fps?: number;
  state: VirtualOutputState;
}): VirtualOutputDescriptor {
  const dims = getCanvasDimensions(params.aspectRatio, params.resolution);
  const fps = Math.max(15, Math.min(60, Math.round(params.fps ?? 30)));
  return {
    state: params.state,
    width: dims.width,
    height: dims.height,
    fps,
    protocolNote:
      params.state === 'pip-monitor'
        ? 'Clean Program Feed open in Picture-in-Picture (OBS / Window Capture ready)'
        : params.state === 'streaming'
          ? 'Clean Program MediaStream active for Virtual Camera / WebRTC sink'
          : 'Standby · Ready to feed clean stage output without HUD chrome',
  };
}

export function formatVirtualOutputReadout(desc: VirtualOutputDescriptor): string {
  const statusTag =
    desc.state === 'pip-monitor'
      ? 'CLEAN MONITOR'
      : desc.state === 'streaming'
        ? 'STREAM ACTIVE'
        : 'READY';
  return `${desc.width}×${desc.height} · ${desc.fps}fps · ${statusTag}`;
}
