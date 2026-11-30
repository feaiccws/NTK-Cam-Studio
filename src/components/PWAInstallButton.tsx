import React, { useEffect, useState } from 'react';
import { Download, PlusSquare, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { action, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const [installing, setInstalling] = useState(false);

  useEffect(() => {
    if (!showIOSGuide) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowIOSGuide(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showIOSGuide]);

  // Automatically suppress inside standalone PWA, Capacitor mobile app, Electron desktop app, or unsupported browsers
  if (action === 'hidden') {
    return null;
  }

  if (action === 'prompt') {
    const handleInstall = async () => {
      setInstalling(true);
      try {
        await install();
      } finally {
        setInstalling(false);
      }
    };

    return (
      <button
        type="button"
        data-testid="pwa-install-btn"
        disabled={installing}
        onClick={() => void handleInstall()}
        aria-label="Install NTK Cam Studio app"
        title="Install NTK Cam Studio on this device"
        className="h-8 px-2.5 rounded-lg studio-pill-active text-xs font-semibold inline-flex items-center gap-1.5 transition-all whitespace-nowrap shrink-0 disabled:opacity-60"
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span className="hidden sm:inline">{installing ? 'Installing…' : 'Install App'}</span>
        <span className="sm:hidden">Install</span>
      </button>
    );
  }

  // iOS Safari guided installation flow (WebKit does not support beforeinstallprompt)
  return (
    <>
      <button
        type="button"
        data-testid="pwa-ios-install-btn"
        onClick={() => setShowIOSGuide(true)}
        aria-label="Install NTK Cam Studio on iOS"
        title="Add NTK Cam Studio to your iPhone or iPad Home Screen"
        className="h-8 px-2.5 rounded-lg studio-pill-active text-xs font-semibold inline-flex items-center gap-1.5 transition-all whitespace-nowrap shrink-0"
      >
        <Smartphone className="w-3.5 h-3.5 shrink-0" />
        <span>Install</span>
      </button>

      {showIOSGuide && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Install NTK Cam Studio on iPhone or iPad"
          data-testid="pwa-ios-guide-modal"
          onClick={() => setShowIOSGuide(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl elevated-card p-5 space-y-4 text-[var(--text-primary)]"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl studio-pill-active flex items-center justify-center shrink-0">
                  <Smartphone className="w-4.5 h-4.5" />
                </div>
                <div>
                  <h3 className="font-display text-sm font-bold leading-tight">
                    Install NTK Studio
                  </h3>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Add to your iPhone or iPad Home Screen
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                aria-label="Close install instructions"
                className="w-7 h-7 rounded-lg studio-btn text-[var(--text-muted)] flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <ol className="space-y-2.5 text-xs">
              <li className="flex items-start gap-2.5 p-2.5 rounded-xl recessed-well">
                <span className="w-5 h-5 rounded-md studio-pill-active font-mono text-[10px] font-bold flex items-center justify-center shrink-0">
                  1
                </span>
                <span className="leading-relaxed">
                  Tap the <strong className="inline-flex items-center gap-1"><Share className="w-3.5 h-3.5 inline text-[var(--accent-brand)]" /> Share</strong> button in Safari&apos;s toolbar.
                </span>
              </li>
              <li className="flex items-start gap-2.5 p-2.5 rounded-xl recessed-well">
                <span className="w-5 h-5 rounded-md studio-pill-active font-mono text-[10px] font-bold flex items-center justify-center shrink-0">
                  2
                </span>
                <span className="leading-relaxed">
                  Scroll down and tap <strong className="inline-flex items-center gap-1"><PlusSquare className="w-3.5 h-3.5 inline text-[var(--accent-brand)]" /> Add to Home Screen</strong>, then tap <strong>Add</strong>.
                </span>
              </li>
            </ol>

            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="w-full h-9 rounded-xl studio-btn-active text-xs font-semibold transition-colors"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
};
