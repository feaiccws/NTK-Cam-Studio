export interface WebRtcScalingEnv {
  VITE_WEBRTC_TURN_URL?: string;
  VITE_WEBRTC_TURN_USERNAME?: string;
  VITE_WEBRTC_TURN_CREDENTIAL?: string;
  VITE_WEBRTC_SFU_ENDPOINT?: string;
}

export interface PlatformCapabilityFlags {
  supportsScreenCapture: boolean;
  supportsSystemAudio: boolean;
  supportsOsVirtualCamera: boolean;
  supportsHardwareEncoding: boolean;
  requiresConsentGatedForegroundService: boolean;
  supportsAudioPlaybackCaptureOptIn: boolean;
  supportsWebRtcTurnSfu: boolean;
}

export interface PlatformCapabilityProfile {
  target: 'web-pwa' | 'windows-rust' | 'linux-wayland-rust' | 'linux-x11-rust' | 'android-kotlin';
  label: string;
  flags: PlatformCapabilityFlags;
  screenCapture: string;
  systemAudio: string;
  virtualCamera: string;
  guardrailNote: string;
  fallbackBehavior: string;
}

export const DEFAULT_STUN_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
];

/**
 * Builds deterministic WebRTC ICE configuration for Live Classroom host & student peers.
 * Always keeps public STUN servers enabled and layers optional TURN relays configured via
 * VITE_WEBRTC_TURN_URL (single URL or comma-separated URLs) for restrictive NAT/campus networks.
 */
export function buildWebRtcIceConfig(env?: WebRtcScalingEnv | null): RTCConfiguration {
  const iceServers: RTCIceServer[] = DEFAULT_STUN_SERVERS.map((server) => ({ ...server }));

  const rawUrls = (env?.VITE_WEBRTC_TURN_URL ?? '')
    .split(',')
    .map((u) => u.trim())
    .filter((u) => /^(turns?:)/i.test(u));

  if (rawUrls.length > 0) {
    const turnServer: RTCIceServer = {
      urls: rawUrls.length === 1 ? rawUrls[0] : rawUrls,
    };
    const username = (env?.VITE_WEBRTC_TURN_USERNAME ?? '').trim();
    const credential = (env?.VITE_WEBRTC_TURN_CREDENTIAL ?? '').trim();
    if (username) turnServer.username = username;
    if (credential) turnServer.credential = credential;
    iceServers.push(turnServer);
  }

  return { iceServers };
}

/**
 * Returns an optional normalized SFU endpoint (e.g. LiveKit / Cloudflare Calls) when configured
 * for large-classroom scaling beyond direct peer-to-peer mesh broadcast.
 */
export function resolveSfuScalingEndpoint(env?: WebRtcScalingEnv | null): string | null {
  const raw = (env?.VITE_WEBRTC_SFU_ENDPOINT ?? '').trim();
  if (!raw) return null;
  return /^(https?|wss?):\/\//i.test(raw) ? raw : null;
}

/**
 * Explicit cross-platform capability flags & fallback matrix shared between Web/PWA, Rust Desktop,
 * and Native Android (Kotlin + Jetpack Compose) builds.
 */
export const PLATFORM_CAPABILITY_MATRIX: readonly PlatformCapabilityProfile[] = [
  {
    target: 'web-pwa',
    label: 'Web & Installable PWA',
    flags: {
      supportsScreenCapture: true,
      supportsSystemAudio: true,
      supportsOsVirtualCamera: false,
      supportsHardwareEncoding: false,
      requiresConsentGatedForegroundService: false,
      supportsAudioPlaybackCaptureOptIn: false,
      supportsWebRtcTurnSfu: true,
    },
    screenCapture: 'getDisplayMedia() tab/window/display capture',
    systemAudio: 'Tab/desktop audio via getDisplayMedia audio track (browser-dependent)',
    virtualCamera: 'Clean Program Output MediaStream (captureStream + PiP preview)',
    guardrailNote: 'Browsers cannot register OS-level kernel/driver virtual webcams directly.',
    fallbackBehavior: 'Uses clean program stream + Picture-in-Picture / window-capture output.',
  },
  {
    target: 'windows-rust',
    label: 'Windows Native (Rust + wgpu)',
    flags: {
      supportsScreenCapture: true,
      supportsSystemAudio: true,
      supportsOsVirtualCamera: true,
      supportsHardwareEncoding: true,
      requiresConsentGatedForegroundService: false,
      supportsAudioPlaybackCaptureOptIn: false,
      supportsWebRtcTurnSfu: true,
    },
    screenCapture: 'Windows Graphics Capture (WGC) / DXGI Desktop Duplication',
    systemAudio: 'WASAPI loopback system audio + low-latency cpal microphone',
    virtualCamera: 'Windows Media Foundation Virtual Camera (MFVCam) / OBS virtual camera queue',
    guardrailNote: 'Requires Windows 10 1903+ for WGC and Windows 11 / registered COM source for MFVCam.',
    fallbackBehavior: 'Falls back to OBS virtual camera shared-memory queue or clean borderless program window.',
  },
  {
    target: 'linux-wayland-rust',
    label: 'Linux Wayland Native (Rust + wgpu)',
    flags: {
      supportsScreenCapture: true,
      supportsSystemAudio: true,
      supportsOsVirtualCamera: true,
      supportsHardwareEncoding: true,
      requiresConsentGatedForegroundService: false,
      supportsAudioPlaybackCaptureOptIn: false,
      supportsWebRtcTurnSfu: true,
    },
    screenCapture: 'xdg-desktop-portal ScreenCast (ashpd) -> PipeWire DMA-BUF/video node',
    systemAudio: 'PipeWire native application/sink loopback + cpal mic',
    virtualCamera: 'Linux v4l2loopback mmap device (/dev/video*)',
    guardrailNote: 'Requires xdg-desktop-portal (GNOME/KDE/wlroots) and v4l2loopback kernel module for VCam.',
    fallbackBehavior: 'Falls back to clean borderless program window when /dev/video* loopback is absent.',
  },
  {
    target: 'linux-x11-rust',
    label: 'Linux X11 Native (Rust + wgpu)',
    flags: {
      supportsScreenCapture: true,
      supportsSystemAudio: true,
      supportsOsVirtualCamera: true,
      supportsHardwareEncoding: true,
      requiresConsentGatedForegroundService: false,
      supportsAudioPlaybackCaptureOptIn: false,
      supportsWebRtcTurnSfu: true,
    },
    screenCapture: 'XShm / XComposite display & window capture',
    systemAudio: 'PulseAudio / PipeWire-Pulse / ALSA via cpal',
    virtualCamera: 'Linux v4l2loopback mmap device (/dev/video*)',
    guardrailNote: 'Uses X11 capture when WAYLAND_DISPLAY is unset; VA-API/NVENC with libx264 fallback.',
    fallbackBehavior: 'Falls back to software H.264 encoding and clean program window if VCam module unavailable.',
  },
  {
    target: 'android-kotlin',
    label: 'Android Native (Kotlin + Jetpack Compose)',
    flags: {
      supportsScreenCapture: true,
      supportsSystemAudio: true,
      supportsOsVirtualCamera: false,
      supportsHardwareEncoding: true,
      requiresConsentGatedForegroundService: true,
      supportsAudioPlaybackCaptureOptIn: true,
      supportsWebRtcTurnSfu: true,
    },
    screenCapture: 'MediaProjection with Android 14+ single-use consent token',
    systemAudio: 'Android 10+ AudioPlaybackCapture (respects app allowAudioPlaybackCapture opt-in)',
    virtualCamera: 'Direct WebRTC / local MP4 program output (no OS virtual webcam driver)',
    guardrailNote: 'FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION starts strictly after explicit consent; PowerManager thermal throttling.',
    fallbackBehavior: 'If a target app opts out of AudioPlaybackCapture or OS < 10, continues mic-only capture cleanly.',
  },
] as const;

export function getPlatformCapabilityProfile(
  target: PlatformCapabilityProfile['target']
): PlatformCapabilityProfile {
  return (
    PLATFORM_CAPABILITY_MATRIX.find((entry) => entry.target === target) ??
    PLATFORM_CAPABILITY_MATRIX[0]
  );
}
