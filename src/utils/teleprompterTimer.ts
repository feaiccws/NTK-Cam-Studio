export interface TeleprompterScrollMetrics {
  scrollTop: number;
  maxScroll: number;
  clientHeight: number;
  scrollHeight: number;
}

export interface TeleprompterReadProgress {
  /** 0..1 fraction of script read */
  progressRatio: number;
  /** 0..100 rounded integer percentage read */
  progressPct: number;
  /** Total estimated seconds to scroll the full script at current scrollSpeed */
  totalDurationSec: number;
  /** Seconds read so far based on current scroll position & speed */
  readDurationSec: number;
  /** Seconds remaining based on current scroll position & speed */
  remainingDurationSec: number;
  /** True when computed from live floating teleprompter DOM scroll metrics */
  isLiveMeasured: boolean;
}

const DEFAULT_PROMPTER_WIDTH_PX = 420;
const DEFAULT_PROMPTER_BODY_HEIGHT_PX = 160;
const PROMPTER_HORIZONTAL_PADDING_PX = 32;
const PROMPTER_BOTTOM_SPACER_PX = 80;

export function clampTeleprompterScrollSpeed(speedPxPerSec: number): number {
  if (!Number.isFinite(speedPxPerSec)) return 32;
  return Math.max(10, Math.min(110, speedPxPerSec));
}

/**
 * Estimates total scrollable pixel travel for a teleprompter script when the floating
 * teleprompter DOM is closed, matching the floating window's typography and line-height.
 */
export function estimateTeleprompterScrollDistancePx(
  script: string,
  fontSizePx: number,
  windowWidthPx = DEFAULT_PROMPTER_WIDTH_PX,
  viewportHeightPx = DEFAULT_PROMPTER_BODY_HEIGHT_PX
): number {
  const trimmed = script.trim();
  if (!trimmed) return 0;

  const safeFontSize = Math.max(14, Math.min(42, Number.isFinite(fontSizePx) ? fontSizePx : 22));
  const contentWidth = Math.max(180, windowWidthPx - PROMPTER_HORIZONTAL_PADDING_PX);
  const avgCharWidth = safeFontSize * 0.54;
  const charsPerLine = Math.max(12, Math.floor(contentWidth / avgCharWidth));
  const lineHeightPx = safeFontSize * 1.625; // matches Tailwind leading-relaxed

  const rawLines = trimmed.split(/\r?\n/);
  let visualLines = 0;
  for (const line of rawLines) {
    const len = line.trim().length;
    visualLines += len === 0 ? 1 : Math.max(1, Math.ceil(len / charsPerLine));
  }

  const estimatedScrollHeight = visualLines * lineHeightPx + 32 + PROMPTER_BOTTOM_SPACER_PX;
  // Even for short scripts, guarantee a small non-zero travel estimate proportional to text height
  return Math.max(
    Math.round(visualLines * lineHeightPx * 0.65),
    Math.round(estimatedScrollHeight - viewportHeightPx)
  );
}

/**
 * Calculates how much of the script has been read (time & percentage) based on
 * scroll position and the current teleprompter scroll speed (px/s).
 */
export function computeTeleprompterReadProgress(input: {
  script: string;
  fontSize: number;
  scrollSpeed: number;
  liveMetrics?: TeleprompterScrollMetrics | null;
}): TeleprompterReadProgress {
  const trimmed = input.script.trim();
  if (!trimmed) {
    return {
      progressRatio: 0,
      progressPct: 0,
      totalDurationSec: 0,
      readDurationSec: 0,
      remainingDurationSec: 0,
      isLiveMeasured: false,
    };
  }

  const speed = clampTeleprompterScrollSpeed(input.scrollSpeed);
  const metrics = input.liveMetrics;
  const hasLiveScrollableRange = Boolean(
    metrics && Number.isFinite(metrics.maxScroll) && metrics.maxScroll > 0
  );

  const totalDistancePx = hasLiveScrollableRange
    ? metrics!.maxScroll
    : estimateTeleprompterScrollDistancePx(trimmed, input.fontSize);

  const totalDurationSec = totalDistancePx > 0 ? totalDistancePx / speed : 0;

  let progressRatio = 0;
  if (hasLiveScrollableRange) {
    const safeTop = Math.max(0, Number.isFinite(metrics!.scrollTop) ? metrics!.scrollTop : 0);
    progressRatio = Math.max(0, Math.min(1, safeTop / metrics!.maxScroll));
  }

  const readDurationSec = totalDurationSec * progressRatio;
  const remainingDurationSec = Math.max(0, totalDurationSec - readDurationSec);

  return {
    progressRatio,
    progressPct: Math.round(progressRatio * 100),
    totalDurationSec,
    readDurationSec,
    remainingDurationSec,
    isLiveMeasured: hasLiveScrollableRange,
  };
}

/**
 * Formats seconds into compact M:SS studio timer format (e.g., 0:00, 0:42, 2:05).
 */
export function formatTeleprompterTimer(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '0:00';
  const rounded = Math.round(seconds);
  const mins = Math.floor(rounded / 60);
  const secs = rounded % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}
