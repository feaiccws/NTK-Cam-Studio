export type RuntimePlatform = 'electron' | 'capacitor' | 'pwa-standalone' | 'web';

export type PWAInstallAction = 'hidden' | 'prompt' | 'ios-guide';

export interface RuntimeEnvSnapshot {
  protocol: string;
  userAgent: string;
  maxTouchPoints?: number;
  displayModeStandalone: boolean;
  navigatorStandalone?: boolean;
  hasCapacitorNative?: boolean;
  hasElectronBridge?: boolean;
  hasServiceWorker?: boolean;
}

export function isIOSUserAgent(userAgent: string, maxTouchPoints = 0): boolean {
  const ua = userAgent.toLowerCase();
  if (/iphone|ipad|ipod/.test(ua)) {
    return true;
  }
  // iPadOS 13+ reports Macintosh in the user agent with touch points > 1
  if (/macintosh/.test(ua) && maxTouchPoints > 1) {
    return true;
  }
  return false;
}

export function isNativeShellRuntime(env: RuntimeEnvSnapshot): boolean {
  const protocol = env.protocol.toLowerCase();
  const ua = env.userAgent.toLowerCase();
  const isElectron =
    Boolean(env.hasElectronBridge) || protocol === 'file:' || ua.includes('electron/');
  const isCapacitor =
    Boolean(env.hasCapacitorNative) || protocol === 'capacitor:' || protocol === 'ionic:';
  return isElectron || isCapacitor;
}

export function detectRuntimePlatform(env: RuntimeEnvSnapshot): RuntimePlatform {
  const protocol = env.protocol.toLowerCase();
  const ua = env.userAgent.toLowerCase();

  if (Boolean(env.hasElectronBridge) || protocol === 'file:' || ua.includes('electron/')) {
    return 'electron';
  }
  if (Boolean(env.hasCapacitorNative) || protocol === 'capacitor:' || protocol === 'ionic:') {
    return 'capacitor';
  }
  if (env.displayModeStandalone || env.navigatorStandalone === true) {
    return 'pwa-standalone';
  }
  return 'web';
}

export function shouldRegisterServiceWorker(env: RuntimeEnvSnapshot): boolean {
  if (!env.hasServiceWorker) return false;
  if (isNativeShellRuntime(env)) return false;
  const protocol = env.protocol.toLowerCase();
  return protocol === 'https:' || protocol === 'http:';
}

export function resolveInstallAction(params: {
  platform: RuntimePlatform;
  hasDeferredPrompt: boolean;
  isIOS: boolean;
}): PWAInstallAction {
  if (params.platform !== 'web') {
    return 'hidden';
  }
  if (params.hasDeferredPrompt) {
    return 'prompt';
  }
  if (params.isIOS) {
    return 'ios-guide';
  }
  return 'hidden';
}

export function readBrowserRuntimeEnv(): RuntimeEnvSnapshot {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return {
      protocol: 'https:',
      userAgent: '',
      maxTouchPoints: 0,
      displayModeStandalone: false,
      navigatorStandalone: false,
      hasCapacitorNative: false,
      hasElectronBridge: false,
      hasServiceWorker: false,
    };
  }

  const win = window as unknown as {
    Capacitor?: { isNativePlatform?: () => boolean };
    electronAPI?: unknown;
    ntkDesktop?: unknown;
  };
  const nav = navigator as unknown as { standalone?: boolean; maxTouchPoints?: number };

  return {
    protocol: window.location?.protocol ?? 'https:',
    userAgent: navigator.userAgent ?? '',
    maxTouchPoints: nav.maxTouchPoints ?? 0,
    displayModeStandalone:
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(display-mode: standalone)').matches,
    navigatorStandalone: nav.standalone === true,
    hasCapacitorNative: Boolean(win.Capacitor?.isNativePlatform?.()),
    hasElectronBridge: Boolean(win.electronAPI || win.ntkDesktop),
    hasServiceWorker: 'serviceWorker' in navigator,
  };
}
