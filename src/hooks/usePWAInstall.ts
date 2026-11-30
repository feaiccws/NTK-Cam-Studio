import { useCallback, useEffect, useState } from 'react';
import {
  detectRuntimePlatform,
  isIOSUserAgent,
  readBrowserRuntimeEnv,
  resolveInstallAction,
  type PWAInstallAction,
  type RuntimePlatform,
} from '../utils/pwa';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export interface UsePWAInstallResult {
  platform: RuntimePlatform;
  action: PWAInstallAction;
  isInstallable: boolean;
  isInstalled: boolean;
  isIOS: boolean;
  install: () => Promise<boolean>;
}

export function usePWAInstall(): UsePWAInstallResult {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [platform, setPlatform] = useState<RuntimePlatform>(() =>
    detectRuntimePlatform(readBrowserRuntimeEnv())
  );
  const [isIOS, setIsIOS] = useState<boolean>(() => {
    const env = readBrowserRuntimeEnv();
    return isIOSUserAgent(env.userAgent, env.maxTouchPoints);
  });

  useEffect(() => {
    const env = readBrowserRuntimeEnv();
    setPlatform(detectRuntimePlatform(env));
    setIsIOS(isIOSUserAgent(env.userAgent, env.maxTouchPoints));

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setPlatform('pwa-standalone');
      setDeferredPrompt(null);
    };

    const displayModeQuery =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(display-mode: standalone)')
        : null;

    const handleDisplayModeChange = (e: MediaQueryListEvent) => {
      if (e.matches) {
        setPlatform('pwa-standalone');
        setDeferredPrompt(null);
      }
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);
    displayModeQuery?.addEventListener?.('change', handleDisplayModeChange);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
      displayModeQuery?.removeEventListener?.('change', handleDisplayModeChange);
    };
  }, []);

  const install = useCallback(async (): Promise<boolean> => {
    if (!deferredPrompt) return false;
    try {
      await deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === 'accepted') {
        setPlatform('pwa-standalone');
        setDeferredPrompt(null);
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }, [deferredPrompt]);

  const isInstalled = platform !== 'web';
  const action = resolveInstallAction({
    platform,
    hasDeferredPrompt: Boolean(deferredPrompt),
    isIOS,
  });

  return {
    platform,
    action,
    isInstallable: Boolean(deferredPrompt) && platform === 'web',
    isInstalled,
    isIOS,
    install,
  };
}
