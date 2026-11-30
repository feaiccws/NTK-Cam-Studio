import type {
  CaptionCue,
  CaptionStyleConfig,
  SlideItem,
  SlideVisitSegment,
  TimeRange,
} from '../types/studio';

export const DEFAULT_CAPTION_STYLE: CaptionStyleConfig = {
  fontSize: 'md',
  position: 'bottom',
  textColor: '#ffffff',
  bgOpacity: 0.82,
  karaokeHighlight: true,
  highlightColor: '#60a5fa',
};

export interface ActiveCaptionState {
  cue: CaptionCue;
  text: string;
  words: string[];
  /** 0-based active word index estimated proportionally across the cue duration */
  activeWordIndex: number;
  /** 0..1 progress through the active cue */
  progress: number;
}

function pad2(n: number): string {
  return String(Math.max(0, Math.floor(n))).padStart(2, '0');
}

function pad3(n: number): string {
  return String(Math.max(0, Math.floor(n))).padStart(3, '0');
}

function formatTimestampParts(seconds: number, decimalSep: ',' | '.'): string {
  const safe = Number.isFinite(seconds) ? Math.max(0, seconds) : 0;
  const totalMs = Math.round(safe * 1000);
  const hours = Math.floor(totalMs / 3_600_000);
  const minutes = Math.floor((totalMs % 3_600_000) / 60_000);
  const secs = Math.floor((totalMs % 60_000) / 1000);
  const ms = totalMs % 1000;
  return `${pad2(hours)}:${pad2(minutes)}:${pad2(secs)}${decimalSep}${pad3(ms)}`;
}

export function formatSrtTimestamp(seconds: number): string {
  return formatTimestampParts(seconds, ',');
}

export function formatVttTimestamp(seconds: number): string {
  return formatTimestampParts(seconds, '.');
}

/**
 * Generates a matching sidecar .srt filename from an exported video filename
 * (e.g. "ntk-cam-studio-1080p-2026-11-29.mp4" -> "ntk-cam-studio-1080p-2026-11-29.srt").
 */
export function buildSidecarSrtFilename(videoFilename: string): string {
  const trimmed = videoFilename.trim() || 'ntk-cam-studio-recording.mp4';
  const dotIdx = trimmed.lastIndexOf('.');
  const base = dotIdx > 0 ? trimmed.slice(0, dotIdx) : trimmed;
  return `${base}.srt`;
}

export function normalizeCaptionCues(cues: CaptionCue[]): CaptionCue[] {
  return cues
    .map((cue, idx) => {
      const text = cue.text.replace(/\r\n/g, '\n').trim();
      const startSec = Number.isFinite(cue.startSec) ? Math.max(0, cue.startSec) : 0;
      const rawEnd = Number.isFinite(cue.endSec) ? cue.endSec : startSec + 2;
      const endSec = Math.max(startSec + 0.25, rawEnd);
      return {
        id: cue.id || `cue-${idx + 1}`,
        startSec: Number(startSec.toFixed(2)),
        endSec: Number(endSec.toFixed(2)),
        text,
      };
    })
    .filter((cue) => cue.text.length > 0)
    .sort((a, b) => a.startSec - b.startSec || a.endSec - b.endSec);
}

export function formatSrt(cues: CaptionCue[]): string {
  const normalized = normalizeCaptionCues(cues);
  if (normalized.length === 0) return '';
  return (
    normalized
      .map(
        (cue, idx) =>
          `${idx + 1}\n${formatSrtTimestamp(cue.startSec)} --> ${formatSrtTimestamp(cue.endSec)}\n${cue.text}`
      )
      .join('\n\n') + '\n'
  );
}

export function formatVtt(cues: CaptionCue[]): string {
  const normalized = normalizeCaptionCues(cues);
  if (normalized.length === 0) return 'WEBVTT\n\n';
  const body = normalized
    .map(
      (cue) =>
        `${formatVttTimestamp(cue.startSec)} --> ${formatVttTimestamp(cue.endSec)}\n${cue.text}`
    )
    .join('\n\n');
  return `WEBVTT\n\n${body}\n`;
}

export function findActiveCaptionState(
  cues: CaptionCue[],
  timeSec: number
): ActiveCaptionState | null {
  if (!Number.isFinite(timeSec) || cues.length === 0) return null;
  for (let i = 0; i < cues.length; i += 1) {
    const cue = cues[i];
    const text = cue.text.trim();
    if (timeSec >= cue.startSec && timeSec <= cue.endSec && text.length > 0) {
      const words = text.split(/\s+/).filter(Boolean);
      const span = Math.max(0.1, cue.endSec - cue.startSec);
      const progress = Math.max(0, Math.min(0.9999, (timeSec - cue.startSec) / span));
      const activeWordIndex = Math.min(
        Math.max(0, words.length - 1),
        Math.floor(progress * words.length)
      );
      return {
        cue,
        text,
        words,
        activeWordIndex,
        progress,
      };
    }
  }
  return null;
}

export function findActiveCaptionText(cues: CaptionCue[], timeSec: number): string | null {
  return findActiveCaptionState(cues, timeSec)?.text ?? null;
}

/**
 * Remaps original recording cue timestamps into edited timeline timestamps when silences/cuts are removed.
 */
export function remapCaptionsForKeptSegments(
  cues: CaptionCue[],
  keptSegments: TimeRange[]
): CaptionCue[] {
  const normalized = normalizeCaptionCues(cues);
  if (normalized.length === 0 || keptSegments.length === 0) return normalized;

  const remapped: CaptionCue[] = [];
  let editedOffset = 0;

  for (const seg of keptSegments) {
    const segLen = Math.max(0, seg.end - seg.start);
    if (segLen < 0.05) continue;

    for (const cue of normalized) {
      const overlapStart = Math.max(cue.startSec, seg.start);
      const overlapEnd = Math.min(cue.endSec, seg.end);
      if (overlapEnd - overlapStart >= 0.12) {
        remapped.push({
          id: `${cue.id}-seg-${remapped.length + 1}`,
          startSec: Number((editedOffset + (overlapStart - seg.start)).toFixed(2)),
          endSec: Number((editedOffset + (overlapEnd - seg.start)).toFixed(2)),
          text: cue.text,
        });
      }
    }
    editedOffset += segLen;
  }

  return normalizeCaptionCues(remapped);
}

function splitIntoCaptionLines(rawText: string, maxCharsPerCue = 76): string[] {
  const cleaned = rawText
    .replace(/^\[Slide[^\]]*\]\s*/gim, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return [];

  const sentences = cleaned
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const chunks: string[] = [];
  for (const sentence of sentences) {
    if (sentence.length <= maxCharsPerCue) {
      chunks.push(sentence);
      continue;
    }
    const words = sentence.split(/\s+/);
    let current = '';
    for (const word of words) {
      const next = current ? `${current} ${word}` : word;
      if (next.length > maxCharsPerCue && current) {
        chunks.push(current);
        current = word;
      } else {
        current = next;
      }
    }
    if (current) chunks.push(current);
  }
  return chunks;
}

/**
 * Generates timed subtitle cues automatically from recorded slide visit segments (using slide notes)
 * or falls back cleanly to splitting the teleprompter script evenly across totalDurationSec.
 */
export function generateCaptionsFromScript(params: {
  script: string;
  slides: SlideItem[];
  segments?: SlideVisitSegment[];
  totalDurationSec: number;
}): CaptionCue[] {
  const totalDur = Math.max(0.5, Number.isFinite(params.totalDurationSec) ? params.totalDurationSec : 1);
  const cues: CaptionCue[] = [];

  // 1. Prefer recorded per-slide timing segments if slides have speaker notes
  if (params.segments && params.segments.length > 0 && params.slides.length > 0) {
    const slideById = new Map(params.slides.map((s) => [s.id, s]));
    for (const seg of params.segments) {
      const slide = slideById.get(seg.slideId) ?? params.slides[seg.slideIndex];
      const sourceText = slide?.notes?.trim() || slide?.title?.trim() || seg.slideTitle;
      const lines = splitIntoCaptionLines(sourceText);
      if (lines.length === 0) continue;

      const segDur = Math.max(0.3, seg.endElapsedSec - seg.startElapsedSec);
      const totalChars = lines.reduce((acc, l) => acc + l.length, 0) || 1;
      let cursor = seg.startElapsedSec;

      for (const line of lines) {
        const sliceDur = Math.max(0.4, (line.length / totalChars) * segDur);
        const endSec = Math.min(totalDur, Math.min(seg.endElapsedSec, cursor + sliceDur));
        if (endSec > cursor + 0.15) {
          cues.push({
            id: `cue-slide-${cues.length + 1}`,
            startSec: Number(cursor.toFixed(2)),
            endSec: Number(endSec.toFixed(2)),
            text: line,
          });
          cursor = endSec;
        }
      }
    }

    if (cues.length > 0) {
      return normalizeCaptionCues(cues);
    }
  }

  // 2. Fallback: distribute teleprompter script proportionally across recording duration
  const scriptLines = splitIntoCaptionLines(params.script);
  if (scriptLines.length === 0) return [];

  const totalChars = scriptLines.reduce((acc, l) => acc + l.length, 0) || 1;
  let cursor = 0;
  for (let i = 0; i < scriptLines.length; i += 1) {
    const line = scriptLines[i];
    const share = (line.length / totalChars) * totalDur;
    const endSec = i === scriptLines.length - 1 ? totalDur : Math.min(totalDur, cursor + Math.max(0.4, share));
    cues.push({
      id: `cue-script-${i + 1}`,
      startSec: Number(cursor.toFixed(2)),
      endSec: Number(Math.max(cursor + 0.25, endSec).toFixed(2)),
      text: line,
    });
    cursor = endSec;
    if (cursor >= totalDur) break;
  }

  return normalizeCaptionCues(cues);
}

/**
 * Renders crisp broadcast-grade burned-in subtitles onto a 2D export canvas with optional
 * custom styling (font size, position, opacity, colors) and word-level karaoke highlighting.
 */
export function drawCaptionOverlay(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  text: string,
  style: CaptionStyleConfig = DEFAULT_CAPTION_STYLE,
  activeWordIndex = -1
): void {
  const cleaned = text.trim();
  if (!cleaned || width <= 0 || height <= 0) return;

  ctx.save();
  const sizeScale = style.fontSize === 'sm' ? 0.03 : style.fontSize === 'lg' ? 0.048 : 0.038;
  const fontSize = Math.max(13, Math.min(58, Math.round(height * sizeScale)));
  const lineHeight = Math.round(fontSize * 1.34);
  const padX = Math.round(fontSize * 0.85);
  const padY = Math.round(fontSize * 0.45);
  const maxTextWidth = Math.round(width * 0.84);

  ctx.font = `600 ${fontSize}px Inter, system-ui, -apple-system, sans-serif`;
  ctx.textBaseline = 'middle';

  // Wrap into at most 2 clean lines while keeping word indices for karaoke highlight
  const words = cleaned.split(/\s+/).filter(Boolean);
  const lines: Array<Array<{ word: string; index: number }>> = [];
  let currentLine: Array<{ word: string; index: number }> = [];

  for (let i = 0; i < words.length; i += 1) {
    const word = words[i];
    const testText = [...currentLine.map((w) => w.word), word].join(' ');
    if (ctx.measureText(testText).width > maxTextWidth && currentLine.length > 0) {
      lines.push(currentLine);
      currentLine = [{ word, index: i }];
      if (lines.length >= 2) break;
    } else {
      currentLine.push({ word, index: i });
    }
  }
  if (currentLine.length > 0 && lines.length < 2) {
    lines.push(currentLine);
  }

  if (lines.length === 0) {
    ctx.restore();
    return;
  }

  const lineStrings = lines.map((line) => line.map((w) => w.word).join(' '));
  const widestLine = Math.max(...lineStrings.map((l) => ctx.measureText(l).width));
  const boxWidth = Math.min(width - 24, widestLine + padX * 2);
  const boxHeight = lines.length * lineHeight + padY * 2;
  const boxX = (width - boxWidth) / 2;
  const edgeMargin = Math.max(18, Math.round(height * 0.055));
  const boxY =
    style.position === 'top'
      ? edgeMargin
      : style.position === 'center'
        ? (height - boxHeight) / 2
        : height - edgeMargin - boxHeight;
  const radius = Math.min(16, Math.round(fontSize * 0.42));

  const bgOpacity = Math.max(0, Math.min(1, Number.isFinite(style.bgOpacity) ? style.bgOpacity : 0.82));
  if (bgOpacity > 0.02) {
    ctx.fillStyle = `rgba(10, 12, 18, ${bgOpacity.toFixed(2)})`;
    ctx.beginPath();
    ctx.roundRect(boxX, boxY, boxWidth, boxHeight, radius);
    ctx.fill();

    ctx.strokeStyle = `rgba(255, 255, 255, ${(bgOpacity * 0.2).toFixed(2)})`;
    ctx.lineWidth = Math.max(1, Math.round(height / 720));
    ctx.stroke();
  }

  ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
  ctx.shadowBlur = 4;
  ctx.shadowOffsetY = 1;

  const spaceWidth = ctx.measureText(' ').width;

  lines.forEach((lineWords, lineIdx) => {
    const textY = boxY + padY + lineHeight * (lineIdx + 0.5);
    const fullStr = lineStrings[lineIdx];
    const lineW = Math.min(maxTextWidth, ctx.measureText(fullStr).width);

    if (!style.karaokeHighlight || activeWordIndex < 0) {
      ctx.textAlign = 'center';
      ctx.fillStyle = style.textColor || '#ffffff';
      ctx.fillText(fullStr, width / 2, textY, maxTextWidth);
      return;
    }

    ctx.textAlign = 'left';
    let cursorX = (width - lineW) / 2;
    lineWords.forEach(({ word, index }, wordPos) => {
      const wordW = ctx.measureText(word).width;
      const isCurrentWord = index === activeWordIndex;
      const isSpoken = index < activeWordIndex;

      if (isCurrentWord) {
        ctx.save();
        ctx.shadowBlur = 0;
        ctx.fillStyle = style.highlightColor || '#60a5fa';
        ctx.globalAlpha = 0.28;
        ctx.beginPath();
        ctx.roundRect(
          cursorX - 4,
          textY - fontSize * 0.62,
          wordW + 8,
          fontSize * 1.24,
          Math.max(4, Math.round(fontSize * 0.22))
        );
        ctx.fill();
        ctx.restore();
      }

      ctx.fillStyle = isCurrentWord
        ? style.highlightColor || '#60a5fa'
        : isSpoken
          ? style.textColor || '#ffffff'
          : 'rgba(255, 255, 255, 0.78)';
      ctx.fillText(word, cursorX, textY);
      cursorX += wordW + (wordPos < lineWords.length - 1 ? spaceWidth : 0);
    });
  });

  ctx.restore();
}
