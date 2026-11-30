import type { AspectRatio, LayoutMode, ThemePreference, VideoResolutionPreset } from '../types/studio';

export interface SharedProjectSnapshot {
  v: 1;
  title: string;
  deckId?: string;
  layout: LayoutMode;
  aspectRatio: AspectRatio;
  resolution: VideoResolutionPreset;
  backdropId: string;
  theme?: ThemePreference;
  slideCount: number;
  slideTitles: string[];
  scriptPreview?: string;
}

export interface ShareActionResult {
  method: 'web-share' | 'clipboard' | 'manual';
  url?: string;
  message: string;
}

function toBase64Url(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  const b64 =
    typeof btoa === 'function' ? btoa(binary) : Buffer.from(bytes).toString('base64');
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(token: string): string | null {
  try {
    const padded = token.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (token.length % 4)) % 4);
    if (typeof atob === 'function') {
      const binary = atob(padded);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i += 1) {
        bytes[i] = binary.charCodeAt(i);
      }
      return new TextDecoder().decode(bytes);
    }
    return Buffer.from(padded, 'base64').toString('utf8');
  } catch {
    return null;
  }
}

export function buildProjectShareUrl(
  baseUrl: string,
  snapshot: Omit<SharedProjectSnapshot, 'v'>
): string {
  const compact: SharedProjectSnapshot = {
    v: 1,
    title: (snapshot.title || 'NTK Cam Studio Presentation').trim().slice(0, 80),
    ...(snapshot.deckId ? { deckId: snapshot.deckId.slice(0, 64) } : {}),
    layout: snapshot.layout,
    aspectRatio: snapshot.aspectRatio,
    resolution: snapshot.resolution,
    backdropId: snapshot.backdropId.slice(0, 48),
    ...(snapshot.theme ? { theme: snapshot.theme } : {}),
    slideCount: Math.max(0, Math.min(100, Math.round(snapshot.slideCount))),
    slideTitles: snapshot.slideTitles.slice(0, 8).map((t) => t.trim().slice(0, 48)),
    ...(snapshot.scriptPreview
      ? { scriptPreview: snapshot.scriptPreview.trim().slice(0, 260) }
      : {}),
  };

  const encoded = toBase64Url(JSON.stringify(compact));
  try {
    const parsed = new URL(baseUrl);
    parsed.searchParams.set('project', encoded);
    return parsed.toString();
  } catch {
    return `?project=${encoded}`;
  }
}

export function parseSharedProjectFromUrl(searchOrUrl: string): SharedProjectSnapshot | null {
  try {
    let token: string | null = null;
    if (searchOrUrl.startsWith('http://') || searchOrUrl.startsWith('https://')) {
      token = new URL(searchOrUrl).searchParams.get('project');
    } else {
      const q = searchOrUrl.startsWith('?') ? searchOrUrl.slice(1) : searchOrUrl;
      token = new URLSearchParams(q).get('project');
    }
    if (!token || token.length > 4096) return null;

    const decoded = fromBase64Url(token);
    if (!decoded) return null;
    const raw = JSON.parse(decoded) as Record<string, unknown>;
    if (!raw || raw.v !== 1 || typeof raw.title !== 'string') return null;

    const layout: LayoutMode =
      raw.layout === 'side-by-side' ||
      raw.layout === 'screen-only' ||
      raw.layout === 'camera-only'
        ? raw.layout
        : 'pip';

    const aspectRatio: AspectRatio =
      raw.aspectRatio === '9:16' || raw.aspectRatio === '1:1' ? raw.aspectRatio : '16:9';

    const resolution: VideoResolutionPreset =
      raw.resolution === '2160p' ||
      raw.resolution === '1440p' ||
      raw.resolution === '1080p' ||
      raw.resolution === '720p' ||
      raw.resolution === '480p' ||
      raw.resolution === '360p'
        ? raw.resolution
        : '1080p';

    const slideTitles = Array.isArray(raw.slideTitles)
      ? raw.slideTitles
          .filter((t): t is string => typeof t === 'string')
          .slice(0, 12)
          .map((t) => t.slice(0, 80))
      : [];

    return {
      v: 1,
      title: raw.title.trim().slice(0, 80) || 'Shared Studio Project',
      deckId: typeof raw.deckId === 'string' ? raw.deckId.slice(0, 64) : undefined,
      layout,
      aspectRatio,
      resolution,
      backdropId:
        typeof raw.backdropId === 'string' && raw.backdropId.trim()
          ? raw.backdropId.trim().slice(0, 64)
          : 'obsidian-studio',
      theme:
        raw.theme === 'light' || raw.theme === 'dark' || raw.theme === 'system'
          ? raw.theme
          : undefined,
      slideCount: typeof raw.slideCount === 'number' ? Math.max(0, Math.round(raw.slideCount)) : slideTitles.length,
      slideTitles,
      scriptPreview:
        typeof raw.scriptPreview === 'string' ? raw.scriptPreview.slice(0, 400) : undefined,
    };
  } catch {
    return null;
  }
}

export function isWebShareSupported(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.share === 'function';
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below
    }
  }
  if (typeof document !== 'undefined') {
    try {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.cssText = 'position:fixed;opacity:0;pointer-events:none;';
      document.body.appendChild(textarea);
      textarea.select();
      const ok = document.execCommand('copy');
      textarea.remove();
      return ok;
    } catch {
      return false;
    }
  }
  return false;
}

export async function shareStudioProject(params: {
  title: string;
  text: string;
  url: string;
}): Promise<ShareActionResult> {
  if (isWebShareSupported()) {
    try {
      await navigator.share({
        title: params.title,
        text: params.text,
        url: params.url,
      });
      return {
        method: 'web-share',
        url: params.url,
        message: 'Shared studio project link.',
      };
    } catch (err) {
      if ((err as { name?: string } | null)?.name === 'AbortError') {
        return {
          method: 'manual',
          url: params.url,
          message: 'Share cancelled.',
        };
      }
      // Fall through to clipboard copy
    }
  }

  const copied = await copyTextToClipboard(params.url);
  if (copied) {
    return {
      method: 'clipboard',
      url: params.url,
      message: 'Project share link copied to clipboard.',
    };
  }

  return {
    method: 'manual',
    url: params.url,
    message: 'Copy the generated link above to share this project.',
  };
}

export async function shareExportedClip(params: {
  blob: Blob;
  filename: string;
  title: string;
  text: string;
  fallbackUrl: string;
}): Promise<ShareActionResult> {
  if (typeof File !== 'undefined' && isWebShareSupported()) {
    try {
      const file = new File([params.blob], params.filename, {
        type: params.blob.type || 'video/mp4',
      });
      const canShareFiles =
        typeof navigator.canShare === 'function' ? navigator.canShare({ files: [file] }) : false;

      if (canShareFiles) {
        await navigator.share({
          files: [file],
          title: params.title,
          text: params.text,
        });
        return {
          method: 'web-share',
          message: `Shared ${params.filename} via system share sheet.`,
        };
      }

      // Browser supports Web Share for URLs/text but not video files directly
      await navigator.share({
        title: params.title,
        text: `${params.text} (${params.filename})`,
        url: params.fallbackUrl,
      });
      return {
        method: 'web-share',
        url: params.fallbackUrl,
        message: 'Shared presentation link via system share sheet.',
      };
    } catch (err) {
      if ((err as { name?: string } | null)?.name === 'AbortError') {
        return {
          method: 'manual',
          url: params.fallbackUrl,
          message: 'Share cancelled.',
        };
      }
      // Fall through to clipboard copy
    }
  }

  const copied = await copyTextToClipboard(params.fallbackUrl);
  return copied
    ? {
        method: 'clipboard',
        url: params.fallbackUrl,
        message: 'Web Share is unavailable in this browser — project link copied to clipboard.',
      }
    : {
        method: 'manual',
        url: params.fallbackUrl,
        message: 'Download the exported clip to share it directly.',
      };
}
