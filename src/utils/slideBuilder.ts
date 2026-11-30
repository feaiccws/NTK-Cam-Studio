import type { SlideEditorDraft, SlideEditorLayout } from '../types/studio';

export const SLIDE_EDITOR_LAYOUT_OPTIONS: Array<{
  id: SlideEditorLayout;
  label: string;
  description: string;
}> = [
  { id: 'hero-title', label: 'Hero Title', description: 'Bold headline, badge & summary' },
  { id: 'two-column', label: 'Two-Column', description: 'Headline left, bullet points right' },
  { id: 'metric-spotlight', label: 'Metric Spotlight', description: 'KPI callout with supporting context' },
  { id: 'split-quote', label: 'Editorial Quote', description: 'Large statement & attribution' },
];

export const SLIDE_ACCENT_SWATCHES = [
  '#38BDF8',
  '#818CF8',
  '#34D399',
  '#F59E0B',
  '#F43F5E',
  '#A855F7',
];

export const DEFAULT_SLIDE_EDITOR_DRAFT: SlideEditorDraft = {
  layout: 'two-column',
  theme: 'dark',
  badge: 'KEY TAKEAWAY',
  heading: 'Deliver crystal-clear demos without post-production friction',
  subtitle: 'Structure your narrative with visual cues, crisp pacing, and live framing.',
  bullets: [
    'Lead with one concrete customer outcome',
    'Show the live workflow before explaining architecture',
    'Close with a clear next step and timeline',
  ],
  metricValue: '3.4×',
  metricLabel: 'Faster publish turnaround',
  accentColor: '#38BDF8',
};

export function normalizeSlideEditorDraft(
  draft: Partial<SlideEditorDraft> | undefined
): SlideEditorDraft {
  const layout: SlideEditorLayout =
    draft?.layout === 'hero-title' ||
    draft?.layout === 'two-column' ||
    draft?.layout === 'metric-spotlight' ||
    draft?.layout === 'split-quote'
      ? draft.layout
      : DEFAULT_SLIDE_EDITOR_DRAFT.layout;

  const theme: 'dark' | 'light' = draft?.theme === 'light' ? 'light' : 'dark';
  const accentColor =
    typeof draft?.accentColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(draft.accentColor.trim())
      ? draft.accentColor.trim()
      : DEFAULT_SLIDE_EDITOR_DRAFT.accentColor;

  const bullets = Array.isArray(draft?.bullets)
    ? draft.bullets
        .map((b) => (typeof b === 'string' ? b.trim().slice(0, 140) : ''))
        .filter(Boolean)
        .slice(0, 6)
    : DEFAULT_SLIDE_EDITOR_DRAFT.bullets;

  return {
    layout,
    theme,
    badge:
      typeof draft?.badge === 'string'
        ? draft.badge.trim().slice(0, 48)
        : DEFAULT_SLIDE_EDITOR_DRAFT.badge,
    heading:
      typeof draft?.heading === 'string' && draft.heading.trim()
        ? draft.heading.trim().slice(0, 140)
        : DEFAULT_SLIDE_EDITOR_DRAFT.heading,
    subtitle:
      typeof draft?.subtitle === 'string'
        ? draft.subtitle.trim().slice(0, 260)
        : DEFAULT_SLIDE_EDITOR_DRAFT.subtitle,
    bullets: bullets.length > 0 ? bullets : DEFAULT_SLIDE_EDITOR_DRAFT.bullets,
    metricValue:
      typeof draft?.metricValue === 'string' && draft.metricValue.trim()
        ? draft.metricValue.trim().slice(0, 24)
        : DEFAULT_SLIDE_EDITOR_DRAFT.metricValue,
    metricLabel:
      typeof draft?.metricLabel === 'string'
        ? draft.metricLabel.trim().slice(0, 80)
        : DEFAULT_SLIDE_EDITOR_DRAFT.metricLabel,
    accentColor,
  };
}

export function deriveSlideTitleFromDraft(draft: SlideEditorDraft): string {
  const clean = draft.heading.trim();
  if (!clean) return 'Custom Slide';
  return clean.length > 48 ? `${clean.slice(0, 45).trim()}…` : clean;
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length >= maxLines) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  return lines;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

export function renderSlideDraftToCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  rawDraft: SlideEditorDraft
): void {
  const draft = normalizeSlideEditorDraft(rawDraft);
  const isDark = draft.theme === 'dark';
  const bgStart = isDark ? '#090B10' : '#F8FAFC';
  const bgEnd = isDark ? '#111827' : '#E2E8F0';
  const fgPrimary = isDark ? '#F8FAFC' : '#0F172A';
  const fgMuted = isDark ? '#94A3B8' : '#475569';
  const cardBg = isDark ? 'rgba(255, 255, 255, 0.04)' : 'rgba(255, 255, 255, 0.82)';
  const cardBorder = isDark ? 'rgba(255, 255, 255, 0.10)' : 'rgba(15, 23, 42, 0.10)';

  const scale = width / 1920;

  // Base gradient background
  const grad = ctx.createLinearGradient(0, 0, width, height);
  grad.addColorStop(0, bgStart);
  grad.addColorStop(1, bgEnd);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Subtle ambient studio glow using accent color
  const glow = ctx.createRadialGradient(
    width * 0.82,
    height * 0.18,
    0,
    width * 0.82,
    height * 0.18,
    width * 0.52
  );
  glow.addColorStop(0, `${draft.accentColor}${isDark ? '26' : '22'}`);
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);

  // Subtle geometric architectural grid
  ctx.save();
  ctx.strokeStyle = isDark ? 'rgba(255,255,255,0.03)' : 'rgba(15,23,42,0.035)';
  ctx.lineWidth = Math.max(1, scale);
  const gridStep = 120 * scale;
  for (let x = gridStep; x < width; x += gridStep) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }
  for (let y = gridStep; y < height; y += gridStep) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }
  ctx.restore();

  const padX = 140 * scale;
  const padY = 120 * scale;

  // Top accent rule + badge label
  if (draft.badge) {
    ctx.save();
    ctx.fillStyle = draft.accentColor;
    ctx.fillRect(padX, padY, 44 * scale, 5 * scale);
    ctx.font = `700 ${Math.round(24 * scale)}px Inter, system-ui, sans-serif`;
    ctx.fillStyle = draft.accentColor;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillText(draft.badge.toUpperCase(), padX + 62 * scale, padY + 3 * scale);
    ctx.restore();
  }

  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';

  if (draft.layout === 'hero-title') {
    const headingFont = Math.round(92 * scale);
    ctx.font = `800 ${headingFont}px Inter, system-ui, sans-serif`;
    ctx.fillStyle = fgPrimary;
    const hLines = wrapTextLines(ctx, draft.heading, width - padX * 2, 3);
    let y = padY + 120 * scale;
    for (const line of hLines) {
      ctx.fillText(line, padX, y);
      y += headingFont * 1.15;
    }

    if (draft.subtitle) {
      const subFont = Math.round(38 * scale);
      ctx.font = `400 ${subFont}px Inter, system-ui, sans-serif`;
      ctx.fillStyle = fgMuted;
      const sLines = wrapTextLines(ctx, draft.subtitle, width - padX * 2.4, 3);
      y += 32 * scale;
      for (const line of sLines) {
        ctx.fillText(line, padX, y);
        y += subFont * 1.4;
      }
    }

    // Bottom horizontal accent bar
    ctx.fillStyle = draft.accentColor;
    ctx.fillRect(padX, height - padY - 12 * scale, 180 * scale, 8 * scale);
  } else if (draft.layout === 'two-column') {
    const leftW = (width - padX * 2) * 0.46;
    const rightX = padX + leftW + 84 * scale;
    const rightW = width - rightX - padX;

    const headingFont = Math.round(68 * scale);
    ctx.font = `800 ${headingFont}px Inter, system-ui, sans-serif`;
    ctx.fillStyle = fgPrimary;
    const hLines = wrapTextLines(ctx, draft.heading, leftW, 4);
    let y = padY + 96 * scale;
    for (const line of hLines) {
      ctx.fillText(line, padX, y);
      y += headingFont * 1.18;
    }

    if (draft.subtitle) {
      const subFont = Math.round(32 * scale);
      ctx.font = `400 ${subFont}px Inter, system-ui, sans-serif`;
      ctx.fillStyle = fgMuted;
      const sLines = wrapTextLines(ctx, draft.subtitle, leftW, 4);
      y += 30 * scale;
      for (const line of sLines) {
        ctx.fillText(line, padX, y);
        y += subFont * 1.45;
      }
    }

    // Right bullet card
    const cardY = padY + 80 * scale;
    const cardH = height - cardY - padY;
    drawRoundedRect(ctx, rightX, cardY, rightW, cardH, 28 * scale);
    ctx.fillStyle = cardBg;
    ctx.fill();
    ctx.strokeStyle = cardBorder;
    ctx.lineWidth = Math.max(1, 2 * scale);
    ctx.stroke();

    let by = cardY + 58 * scale;
    const bulletFont = Math.round(33 * scale);
    for (let i = 0; i < draft.bullets.length; i++) {
      const item = draft.bullets[i];
      if (by > cardY + cardH - 90 * scale) break;
      ctx.fillStyle = draft.accentColor;
      ctx.beginPath();
      ctx.arc(rightX + 54 * scale, by + 20 * scale, 10 * scale, 0, Math.PI * 2);
      ctx.fill();

      ctx.font = `500 ${bulletFont}px Inter, system-ui, sans-serif`;
      ctx.fillStyle = fgPrimary;
      const bLines = wrapTextLines(ctx, item, rightW - 120 * scale, 2);
      for (const bl of bLines) {
        ctx.fillText(bl, rightX + 86 * scale, by);
        by += bulletFont * 1.32;
      }
      by += 28 * scale;
    }
  } else if (draft.layout === 'metric-spotlight') {
    // Left KPI card
    const kpiW = 660 * scale;
    const kpiH = 540 * scale;
    const kpiY = padY + 110 * scale;

    drawRoundedRect(ctx, padX, kpiY, kpiW, kpiH, 32 * scale);
    ctx.fillStyle = cardBg;
    ctx.fill();
    ctx.strokeStyle = `${draft.accentColor}66`;
    ctx.lineWidth = Math.max(1.5, 3 * scale);
    ctx.stroke();

    const metricMaxW = kpiW - 112 * scale;
    let metricSizePx = Math.round(164 * scale);
    const minMetricSizePx = Math.max(18, Math.round(54 * scale));
    ctx.font = `800 ${metricSizePx}px Inter, system-ui, sans-serif`;
    while (metricSizePx > minMetricSizePx && ctx.measureText(draft.metricValue).width > metricMaxW) {
      metricSizePx = Math.max(minMetricSizePx, Math.round(metricSizePx * 0.88));
      ctx.font = `800 ${metricSizePx}px Inter, system-ui, sans-serif`;
    }
    ctx.fillStyle = draft.accentColor;
    const metricY = kpiY + 96 * scale + Math.round((164 * scale - metricSizePx) * 0.45);
    ctx.fillText(draft.metricValue, padX + 56 * scale, metricY, metricMaxW);

    ctx.font = `600 ${Math.round(36 * scale)}px Inter, system-ui, sans-serif`;
    ctx.fillStyle = fgPrimary;
    const labelLines = wrapTextLines(ctx, draft.metricLabel, kpiW - 112 * scale, 2);
    let ly = kpiY + 320 * scale;
    for (const line of labelLines) {
      ctx.fillText(line, padX + 56 * scale, ly);
      ly += 48 * scale;
    }

    // Right context
    const rightX = padX + kpiW + 96 * scale;
    const rightW = width - rightX - padX;
    const headingFont = Math.round(62 * scale);
    ctx.font = `800 ${headingFont}px Inter, system-ui, sans-serif`;
    ctx.fillStyle = fgPrimary;
    const hLines = wrapTextLines(ctx, draft.heading, rightW, 3);
    let y = kpiY + 24 * scale;
    for (const line of hLines) {
      ctx.fillText(line, rightX, y);
      y += headingFont * 1.2;
    }

    if (draft.subtitle) {
      const subFont = Math.round(34 * scale);
      ctx.font = `400 ${subFont}px Inter, system-ui, sans-serif`;
      ctx.fillStyle = fgMuted;
      const sLines = wrapTextLines(ctx, draft.subtitle, rightW, 4);
      y += 28 * scale;
      for (const line of sLines) {
        ctx.fillText(line, rightX, y);
        y += subFont * 1.45;
      }
    }
  } else {
    // split-quote
    const quoteFont = Math.round(78 * scale);
    ctx.fillStyle = draft.accentColor;
    ctx.font = `800 ${Math.round(180 * scale)}px Georgia, serif`;
    ctx.fillText('“', padX - 10 * scale, padY + 46 * scale);

    ctx.font = `700 ${quoteFont}px Inter, system-ui, sans-serif`;
    ctx.fillStyle = fgPrimary;
    const qLines = wrapTextLines(ctx, draft.heading, width - padX * 2.2, 4);
    let y = padY + 190 * scale;
    for (const line of qLines) {
      ctx.fillText(line, padX, y);
      y += quoteFont * 1.22;
    }

    if (draft.subtitle) {
      ctx.fillStyle = draft.accentColor;
      ctx.fillRect(padX, y + 34 * scale, 72 * scale, 5 * scale);
      ctx.font = `600 ${Math.round(34 * scale)}px Inter, system-ui, sans-serif`;
      ctx.fillStyle = fgMuted;
      ctx.fillText(draft.subtitle, padX + 94 * scale, y + 18 * scale, width - padX * 2 - 94 * scale);
    }
  }
}

export function renderSlideDraftToDataUrl(
  draft: SlideEditorDraft,
  width = 1920,
  height = 1080
): string {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  renderSlideDraftToCanvas(ctx, width, height, draft);
  return canvas.toDataURL('image/png');
}
