import assert from 'node:assert/strict';
import test from 'node:test';
import {
  detectRuntimePlatform,
  isIOSUserAgent,
  isNativeShellRuntime,
  resolveInstallAction,
  shouldRegisterServiceWorker,
  type RuntimeEnvSnapshot,
} from './pwa.ts';

function makeEnv(overrides: Partial<RuntimeEnvSnapshot> = {}): RuntimeEnvSnapshot {
  return {
    protocol: 'https:',
    userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/126.0.0.0 Mobile',
    maxTouchPoints: 5,
    displayModeStandalone: false,
    navigatorStandalone: false,
    hasCapacitorNative: false,
    hasElectronBridge: false,
    hasServiceWorker: true,
    ...overrides,
  };
}

test('detectRuntimePlatform identifies Electron, Capacitor, Standalone PWA, and Web accurately', () => {
  assert.equal(
    detectRuntimePlatform(makeEnv({ protocol: 'file:', userAgent: 'Mozilla/5.0 Electron/34.0' })),
    'electron'
  );
  assert.equal(
    detectRuntimePlatform(makeEnv({ hasElectronBridge: true })),
    'electron'
  );
  assert.equal(
    detectRuntimePlatform(makeEnv({ hasCapacitorNative: true })),
    'capacitor'
  );
  assert.equal(
    detectRuntimePlatform(makeEnv({ protocol: 'capacitor:' })),
    'capacitor'
  );
  assert.equal(
    detectRuntimePlatform(makeEnv({ displayModeStandalone: true })),
    'pwa-standalone'
  );
  assert.equal(
    detectRuntimePlatform(makeEnv({ navigatorStandalone: true })),
    'pwa-standalone'
  );
  assert.equal(detectRuntimePlatform(makeEnv()), 'web');
});

test('isIOSUserAgent detects iPhone, iPad, and modern iPadOS desktop-class UA', () => {
  assert.equal(
    isIOSUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15'),
    true
  );
  assert.equal(
    isIOSUserAgent('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15', 5),
    true
  );
  assert.equal(
    isIOSUserAgent('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15', 0),
    false
  );
  assert.equal(
    isIOSUserAgent('Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/126.0.0.0 Mobile', 5),
    false
  );
});

test('shouldRegisterServiceWorker enables SW on web/PWA and skips native Electron/Capacitor shells', () => {
  assert.equal(shouldRegisterServiceWorker(makeEnv({ protocol: 'https:' })), true);
  assert.equal(shouldRegisterServiceWorker(makeEnv({ protocol: 'http:' })), true);
  assert.equal(shouldRegisterServiceWorker(makeEnv({ hasServiceWorker: false })), false);
  assert.equal(shouldRegisterServiceWorker(makeEnv({ protocol: 'file:' })), false);
  assert.equal(shouldRegisterServiceWorker(makeEnv({ hasCapacitorNative: true })), false);
  assert.equal(shouldRegisterServiceWorker(makeEnv({ hasElectronBridge: true })), false);
  assert.equal(isNativeShellRuntime(makeEnv({ hasCapacitorNative: true })), true);
  assert.equal(isNativeShellRuntime(makeEnv()), false);
});

test('resolveInstallAction suppresses install UI in native/standalone shells and routes web/iOS cleanly', () => {
  assert.equal(
    resolveInstallAction({ platform: 'pwa-standalone', hasDeferredPrompt: true, isIOS: false }),
    'hidden'
  );
  assert.equal(
    resolveInstallAction({ platform: 'capacitor', hasDeferredPrompt: true, isIOS: true }),
    'hidden'
  );
  assert.equal(
    resolveInstallAction({ platform: 'electron', hasDeferredPrompt: true, isIOS: false }),
    'hidden'
  );
  assert.equal(
    resolveInstallAction({ platform: 'web', hasDeferredPrompt: true, isIOS: false }),
    'prompt'
  );
  assert.equal(
    resolveInstallAction({ platform: 'web', hasDeferredPrompt: false, isIOS: true }),
    'ios-guide'
  );
  assert.equal(
    resolveInstallAction({ platform: 'web', hasDeferredPrompt: false, isIOS: false }),
    'hidden'
  );
});
