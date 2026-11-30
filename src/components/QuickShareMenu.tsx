import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, Link2, Share2, X } from 'lucide-react';
import type { AspectRatio, LayoutMode, ThemePreference, VideoResolutionPreset } from '../types/studio';
import {
  buildProjectShareUrl,
  copyTextToClipboard,
  isWebShareSupported,
  shareStudioProject,
} from '../utils/quickShare';

interface QuickShareMenuProps {
  projectTitle: string;
  deckId?: string;
  layout: LayoutMode;
  aspectRatio: AspectRatio;
  resolution: VideoResolutionPreset;
  backdropId: string;
  themePreference: ThemePreference;
  slideTitles: string[];
  scriptPreview: string;
}

export function QuickShareMenu({
  projectTitle,
  deckId,
  layout,
  aspectRatio,
  resolution,
  backdropId,
  themePreference,
  slideTitles,
  scriptPreview,
}: QuickShareMenuProps) {
  const [open, setOpen] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const shareUrl = useMemo(() => {
    const base =
      typeof window !== 'undefined'
        ? `${window.location.origin}${window.location.pathname}`
        : 'https://studio.local/';
    return buildProjectShareUrl(base, {
      title: projectTitle,
      deckId,
      layout,
      aspectRatio,
      resolution,
      backdropId,
      theme: themePreference,
      slideCount: slideTitles.length,
      slideTitles,
      scriptPreview,
    });
  }, [
    aspectRatio,
    backdropId,
    deckId,
    layout,
    projectTitle,
    resolution,
    scriptPreview,
    slideTitles,
    themePreference,
  ]);

  const webShareAvailable = isWebShareSupported();

  const handleNativeShare = async () => {
    const result = await shareStudioProject({
      title: `${projectTitle} — NTK Cam Studio`,
      text: `Open my "${projectTitle}" studio setup (${slideTitles.length} slides, ${aspectRatio} ${resolution}).`,
      url: shareUrl,
    });
    setStatusMessage(result.message);
    if (result.method === 'clipboard') {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleCopyLink = async () => {
    const ok = await copyTextToClipboard(shareUrl);
    if (ok) {
      setCopied(true);
      setStatusMessage('Share link copied to clipboard.');
      window.setTimeout(() => setCopied(false), 2000);
    } else {
      setStatusMessage('Select and copy the URL above manually.');
    }
  };

  return (
    <div ref={menuRef} className="relative shrink-0">
      <button
        type="button"
        data-testid="quick-share-btn"
        onClick={() => {
          setStatusMessage(null);
          setOpen((v) => !v);
        }}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label="Quick Share studio project link"
        title="Quick Share studio project link"
        className="h-8 px-2.5 rounded-lg recessed-well studio-btn text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
      >
        <Share2 className="w-3.5 h-3.5 text-[var(--accent-brand)] shrink-0" />
        <span className="hidden 2xl:inline text-[11px] font-semibold">Share</span>
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Quick Share Studio Project"
          data-testid="quick-share-popover"
          className="absolute right-0 mt-2 w-[320px] sm:w-[360px] rounded-2xl elevated-card z-50 overflow-hidden"
        >
          <div className="px-4 py-3 border-b border-[var(--border-hairline)] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Share2 className="w-4 h-4 text-[var(--accent-brand)] shrink-0" />
              <span className="font-display text-sm font-semibold text-[var(--text-primary)] truncate">
                Quick Share Project
              </span>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close Quick Share"
              className="w-7 h-7 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] flex items-center justify-center transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-4 space-y-3.5">
            <p className="text-xs leading-relaxed text-[var(--text-muted)]">
              Share a live link to <span className="font-semibold text-[var(--text-primary)]">{projectTitle}</span>{' '}
              including its layout ({layout}), framing ({aspectRatio} · {resolution}), backdrop, and script preview.
            </p>

            <div className="space-y-1.5">
              <label
                htmlFor="quick-share-url-input"
                className="text-[11px] font-medium text-[var(--text-muted)] flex items-center gap-1.5"
              >
                <Link2 className="w-3 h-3" />
                <span>Shareable Project Link</span>
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  id="quick-share-url-input"
                  data-testid="quick-share-url-input"
                  type="text"
                  readOnly
                  value={shareUrl}
                  onFocus={(e) => e.currentTarget.select()}
                  className="flex-1 min-w-0 h-9 px-2.5 rounded-lg recessed-well text-[11px] font-mono text-[var(--text-primary)] focus:outline-none"
                />
                <button
                  type="button"
                  data-testid="quick-share-copy-btn"
                  onClick={() => void handleCopyLink()}
                  className="h-9 px-3 rounded-lg recessed-well studio-btn text-xs font-medium inline-flex items-center gap-1.5 shrink-0"
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-500" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            <button
              type="button"
              data-testid="quick-share-native-btn"
              onClick={() => void handleNativeShare()}
              className="w-full h-9 px-4 rounded-xl studio-btn-active text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>{webShareAvailable ? 'Share via System Sheet' : 'Copy Share Link'}</span>
            </button>

            {statusMessage && (
              <p
                data-testid="quick-share-status"
                className="text-[11px] text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 rounded-lg px-2.5 py-2"
              >
                {statusMessage}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
