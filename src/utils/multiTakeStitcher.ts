import type {
  BumperCardConfig,
  CaptionCue,
  RecordedClip,
} from '../types/studio';

export const DEFAULT_INTRO_BUMPER: BumperCardConfig = {
  enabled: true,
  durationSec: 2.5,
  title: 'NTK Cam Studio',
  subtitle: 'Recorded Presentation',
  accentColor: '#38BDF8',
};

export const DEFAULT_OUTRO_BUMPER: BumperCardConfig = {
  enabled: true,
  durationSec: 2.5,
  title: 'Thanks for Watching',
  subtitle: 'Questions or follow-up? Reach out anytime.',
  accentColor: '#38BDF8',
};

export interface StitchedSegmentPlan {
  kind: 'intro' | 'take' | 'outro';
  id: string;
  label: string;
  startSec: number;
  endSec: number;
  durationSec: number;
  takeIndex?: number;
}

export interface StitchedTimelinePlan {
  segments: StitchedSegmentPlan[];
  totalDurationSec: number;
  width: number;
  height: number;
  mergedCaptions: CaptionCue[];
}

export function clampBumperDuration(sec: number): number {
  if (!Number.isFinite(sec)) return 2.5;
  return Math.max(1, Math.min(8, Math.round(sec * 2) / 2));
}

export function planStitchedTimeline(
  takes: ReadonlyArray<Pick<RecordedClip, 'id' | 'label' | 'durationSec' | 'width' | 'height' | 'captions'>>,
  intro: BumperCardConfig,
  outro: BumperCardConfig
): StitchedTimelinePlan {
  const segments: StitchedSegmentPlan[] = [];
  const mergedCaptions: CaptionCue[] = [];
  let cursor = 0;

  if (intro.enabled) {
    const dur = clampBumperDuration(intro.durationSec);
    segments.push({
      kind: 'intro',
      id: 'bumper-intro',
      label: intro.title.trim() || 'Intro Bumper',
      startSec: cursor,
      endSec: cursor + dur,
      durationSec: dur,
    });
    cursor += dur;
  }

  takes.forEach((take, idx) => {
    const dur = Math.max(0.2, Number.isFinite(take.durationSec) ? take.durationSec : 0.2);
    const startSec = cursor;
    const endSec = cursor + dur;
    segments.push({
      kind: 'take',
      id: take.id,
      label: take.label || `Take ${idx + 1}`,
      startSec,
      endSec,
      durationSec: dur,
      takeIndex: idx,
    });

    if (Array.isArray(take.captions)) {
      take.captions.forEach((cue, cueIdx) => {
        const text = cue.text.trim();
        if (!text) return;
        const shiftedStart = startSec + Math.max(0, Math.min(dur, cue.startSec));
        const shiftedEnd = startSec + Math.max(0, Math.min(dur, cue.endSec));
        if (shiftedEnd > shiftedStart + 0.05) {
          mergedCaptions.push({
            id: `stitched-cue-${idx}-${cueIdx}-${Math.round(shiftedStart * 100)}`,
            startSec: Number(shiftedStart.toFixed(3)),
            endSec: Number(shiftedEnd.toFixed(3)),
            text,
          });
        }
      });
    }

    cursor = endSec;
  });

  if (outro.enabled) {
    const dur = clampBumperDuration(outro.durationSec);
    segments.push({
      kind: 'outro',
      id: 'bumper-outro',
      label: outro.title.trim() || 'Outro Bumper',
      startSec: cursor,
      endSec: cursor + dur,
      durationSec: dur,
    });
    cursor += dur;
  }

  const firstTake = takes[0];
  return {
    segments,
    totalDurationSec: Number(cursor.toFixed(3)),
    width: firstTake?.width && firstTake.width > 0 ? firstTake.width : 1920,
    height: firstTake?.height && firstTake.height > 0 ? firstTake.height : 1080,
    mergedCaptions,
  };
}

export function drawBumperCardFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  bumper: BumperCardConfig,
  progress: number,
  kind: 'intro' | 'outro'
): void {
  const p = Math.max(0, Math.min(1, progress));
  const fadeIn = Math.min(1, p / 0.18);
  const fadeOut = Math.min(1, (1 - p) / 0.18);
  const alpha = Math.min(fadeIn, fadeOut);
  const scale = width / 1920;

  // Deep studio slate gradient
  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, '#07090F');
  bg.addColorStop(1, '#111827');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Radial accent halo
  const glow = ctx.createRadialGradient(
    width * 0.5,
    height * 0.48,
    0,
    width * 0.5,
    height * 0.48,
    width * 0.42
  );
  glow.addColorStop(0, `${bumper.accentColor}33`);
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);

  ctx.save();
  ctx.globalAlpha = alpha;
  const slideOffset = (1 - fadeIn) * 28 * scale;

  // Accent bar
  ctx.fillStyle = bumper.accentColor;
  const barW = 96 * scale;
  ctx.fillRect((width - barW) / 2, height * 0.37 + slideOffset, barW, 6 * scale);

  // Title
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#F8FAFC';
  ctx.font = `800 ${Math.round(84 * scale)}px Inter, system-ui, sans-serif`;
  ctx.fillText(
    bumper.title.trim() || (kind === 'intro' ? 'Presentation' : 'Thank You'),
    width / 2,
    height * 0.48 + slideOffset,
    width * 0.84
  );

  // Subtitle
  if (bumper.subtitle.trim()) {
    ctx.fillStyle = '#94A3B8';
    ctx.font = `400 ${Math.round(36 * scale)}px Inter, system-ui, sans-serif`;
    ctx.fillText(
      bumper.subtitle.trim(),
      width / 2,
      height * 0.58 + slideOffset,
      width * 0.78
    );
  }
  ctx.restore();
}

function pickStitchMimeType(): { mimeType: string; extension: 'webm' | 'mp4' } {
  const candidates: Array<{ mimeType: string; extension: 'webm' | 'mp4' }> = [
    { mimeType: 'video/webm;codecs=vp9,opus', extension: 'webm' },
    { mimeType: 'video/webm;codecs=vp8,opus', extension: 'webm' },
    { mimeType: 'video/webm', extension: 'webm' },
    { mimeType: 'video/mp4', extension: 'mp4' },
  ];
  for (const c of candidates) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(c.mimeType)) {
      return c;
    }
  }
  return { mimeType: 'video/webm', extension: 'webm' };
}

export async function stitchTakesToClip(
  takes: RecordedClip[],
  intro: BumperCardConfig,
  outro: BumperCardConfig,
  onProgress?: (pct: number, stageLabel: string) => void
): Promise<RecordedClip> {
  if (takes.length === 0) {
    throw new Error('Select at least one take to stitch.');
  }

  const plan = planStitchedTimeline(takes, intro, outro);
  const canvas = document.createElement('canvas');
  // Cap stitched render resolution at 1280x720 or match aspect cleanly for fast reliable real-time stitching
  const aspect = plan.width / Math.max(1, plan.height);
  const outWidth = Math.min(plan.width, 1280);
  const outHeight = Math.max(2, Math.round(outWidth / aspect) & ~1);
  canvas.width = outWidth;
  canvas.height = outHeight;

  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Unable to initialize canvas for stitching.');

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const audioCtx = AudioCtx ? new AudioCtx() : null;
  const audioDest = audioCtx ? audioCtx.createMediaStreamDestination() : null;
  if (audioCtx && audioCtx.state === 'suspended') {
    await audioCtx.resume().catch(() => {});
  }

  const canvasStream = canvas.captureStream(30);
  const combinedTracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];
  if (audioDest) {
    combinedTracks.push(...audioDest.stream.getAudioTracks());
  }
  const combinedStream = new MediaStream(combinedTracks);
  const { mimeType, extension } = pickStitchMimeType();

  const chunks: Blob[] = [];
  const recorder = new MediaRecorder(combinedStream, {
    mimeType,
    videoBitsPerSecond: 4_500_000,
  });
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  const stoppedPromise = new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }));
    recorder.onerror = () => reject(new Error('Recording error while stitching takes.'));
  });

  recorder.start(200);

  let elapsedTotal = 0;

  const renderBumper = async (bumper: BumperCardConfig, kind: 'intro' | 'outro') => {
    const durMs = clampBumperDuration(bumper.durationSec) * 1000;
    const start = performance.now();
    await new Promise<void>((resolve) => {
      const tick = () => {
        const now = performance.now();
        const dt = now - start;
        const progress = Math.min(1, dt / durMs);
        drawBumperCardFrame(ctx, outWidth, outHeight, bumper, progress, kind);
        onProgress?.(
          Math.min(99, Math.round(((elapsedTotal + dt / 1000) / Math.max(0.1, plan.totalDurationSec)) * 100)),
          kind === 'intro' ? 'Rendering intro bumper…' : 'Rendering outro bumper…'
        );
        if (dt >= durMs) {
          elapsedTotal += durMs / 1000;
          resolve();
        } else {
          requestAnimationFrame(tick);
        }
      };
      requestAnimationFrame(tick);
    });
  };

  const renderTake = async (take: RecordedClip, index: number) => {
    const video = document.createElement('video');
    video.src = take.url;
    video.playsInline = true;
    video.crossOrigin = 'anonymous';
    video.muted = false;
    video.volume = 1;

    await new Promise<void>((resolve, reject) => {
      video.onloadedmetadata = () => resolve();
      video.onerror = () => reject(new Error(`Could not load take ${index + 1}`));
    });

    let mediaNode: MediaElementAudioSourceNode | null = null;
    if (audioCtx && audioDest) {
      try {
        mediaNode = audioCtx.createMediaElementSource(video);
        mediaNode.connect(audioDest);
      } catch {
        mediaNode = null;
      }
    }

    await video.play().catch(() => {
      video.muted = true;
      return video.play();
    });

    await new Promise<void>((resolve) => {
      let finished = false;
      const finish = () => {
        if (finished) return;
        finished = true;
        elapsedTotal += take.durationSec;
        video.pause();
        mediaNode?.disconnect();
        video.removeAttribute('src');
        video.load();
        resolve();
      };

      video.onended = finish;
      const fallbackTimer = window.setTimeout(finish, Math.max(1500, (take.durationSec + 1.5) * 1000));

      const drawFrame = () => {
        if (finished) {
          window.clearTimeout(fallbackTimer);
          return;
        }
        ctx.fillStyle = '#090B10';
        ctx.fillRect(0, 0, outWidth, outHeight);
        if (video.readyState >= 2) {
          const vw = video.videoWidth || outWidth;
          const vh = video.videoHeight || outHeight;
          const scaleFactor = Math.min(outWidth / vw, outHeight / vh);
          const dw = vw * scaleFactor;
          const dh = vh * scaleFactor;
          ctx.drawImage(video, (outWidth - dw) / 2, (outHeight - dh) / 2, dw, dh);
        }
        onProgress?.(
          Math.min(
            99,
            Math.round(((elapsedTotal + video.currentTime) / Math.max(0.1, plan.totalDurationSec)) * 100)
          ),
          `Stitching ${take.label || `Take ${index + 1}`}…`
        );
        if (video.ended) {
          window.clearTimeout(fallbackTimer);
          finish();
          return;
        }
        requestAnimationFrame(drawFrame);
      };
      requestAnimationFrame(drawFrame);
    });
  };

  try {
    if (intro.enabled) {
      await renderBumper(intro, 'intro');
    }
    for (let i = 0; i < takes.length; i++) {
      await renderTake(takes[i], i);
    }
    if (outro.enabled) {
      await renderBumper(outro, 'outro');
    }
  } finally {
    if (recorder.state !== 'inactive') {
      recorder.stop();
    }
    combinedTracks.forEach((t) => t.stop());
    if (audioCtx) {
      await audioCtx.close().catch(() => {});
    }
  }

  const blob = await stoppedPromise;
  onProgress?.(100, 'Stitched take ready');

  const first = takes[0];
  return {
    id: `stitched-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    label: `Stitched Cut (${takes.length} takes)`,
    blob,
    url: URL.createObjectURL(blob),
    mimeType,
    extension,
    durationSec: plan.totalDurationSec,
    width: outWidth,
    height: outHeight,
    aspectRatio: first.aspectRatio,
    resolution: first.resolution,
    createdAt: Date.now(),
    captions: plan.mergedCaptions.length > 0 ? plan.mergedCaptions : undefined,
  };
}
