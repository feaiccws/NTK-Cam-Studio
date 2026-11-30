import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildWebRtcIceConfig,
  getPlatformCapabilityProfile,
  PLATFORM_CAPABILITY_MATRIX,
  resolveSfuScalingEndpoint,
} from './platformCapabilities.ts';

test('buildWebRtcIceConfig returns default STUN servers when TURN env is absent', () => {
  const cfg = buildWebRtcIceConfig({});
  assert.ok(Array.isArray(cfg.iceServers));
  assert.equal(cfg.iceServers.length, 2);
  assert.equal(cfg.iceServers[0].urls, 'stun:stun.l.google.com:19302');
});

test('buildWebRtcIceConfig appends authenticated TURN server(s) when configured', () => {
  const cfg = buildWebRtcIceConfig({
    VITE_WEBRTC_TURN_URL: 'turn:turn.example.org:3478, turns:turn.example.org:5349',
    VITE_WEBRTC_TURN_USERNAME: 'studio-user',
    VITE_WEBRTC_TURN_CREDENTIAL: 'studio-pass',
  });
  assert.equal(cfg.iceServers?.length, 3);
  const turn = cfg.iceServers?.[2];
  assert.deepEqual(turn?.urls, ['turn:turn.example.org:3478', 'turns:turn.example.org:5349']);
  assert.equal(turn?.username, 'studio-user');
  assert.equal(turn?.credential, 'studio-pass');
});

test('buildWebRtcIceConfig ignores malformed non-TURN URLs', () => {
  const cfg = buildWebRtcIceConfig({
    VITE_WEBRTC_TURN_URL: 'http://not-a-turn-server.invalid',
  });
  assert.equal(cfg.iceServers?.length, 2);
});

test('resolveSfuScalingEndpoint validates websocket/http endpoints and rejects blank/invalid values', () => {
  assert.equal(resolveSfuScalingEndpoint({}), null);
  assert.equal(resolveSfuScalingEndpoint({ VITE_WEBRTC_SFU_ENDPOINT: 'ftp://bad.host' }), null);
  assert.equal(
    resolveSfuScalingEndpoint({ VITE_WEBRTC_SFU_ENDPOINT: 'wss://sfu.ntkstudio.example/rtc' }),
    'wss://sfu.ntkstudio.example/rtc'
  );
});

test('PLATFORM_CAPABILITY_MATRIX covers Web/PWA, Windows Rust, Linux Wayland/X11, and Android Kotlin with exact capability flags', () => {
  const targets = PLATFORM_CAPABILITY_MATRIX.map((entry) => entry.target);
  assert.deepEqual(targets, [
    'web-pwa',
    'windows-rust',
    'linux-wayland-rust',
    'linux-x11-rust',
    'android-kotlin',
  ]);
  for (const entry of PLATFORM_CAPABILITY_MATRIX) {
    assert.ok(entry.guardrailNote.length > 10);
    assert.ok(entry.fallbackBehavior.length > 10);
    assert.equal(entry.flags.supportsWebRtcTurnSfu, true);
  }
  assert.equal(getPlatformCapabilityProfile('web-pwa').flags.supportsOsVirtualCamera, false);
  assert.equal(getPlatformCapabilityProfile('windows-rust').flags.supportsOsVirtualCamera, true);
  assert.equal(getPlatformCapabilityProfile('linux-wayland-rust').flags.supportsOsVirtualCamera, true);
  assert.equal(getPlatformCapabilityProfile('android-kotlin').flags.requiresConsentGatedForegroundService, true);
  assert.equal(getPlatformCapabilityProfile('android-kotlin').flags.supportsAudioPlaybackCaptureOptIn, true);
});
