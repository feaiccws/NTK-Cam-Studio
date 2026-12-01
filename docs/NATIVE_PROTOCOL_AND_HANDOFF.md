# NTK Cam Studio — Native Protocol & Antigravity Handoff Specification

This specification locks down the shared wire protocol, portable project file schemas, and platform readiness checklist so true-native **Windows (Rust)**, **Linux (Rust)**, and **Android (Kotlin/Jetpack Compose or Flutter + Rust Core)** builds in Antigravity stay 100% interoperable with the Web + PWA reference build.

---

## 1. Live Classroom WebSocket Protocol (`/ws/classroom`, `protocolVersion: 1`)

### Endpoints
- **WebSocket:** `ws://<host>/ws/classroom` (or `wss://<host>/ws/classroom`)
- **Health:** `GET /api/health` -> `{ "ok": true, "protocolVersion": 1, "activeClassrooms": number }`
- **Pre-Join Summary:** `GET /api/classroom/:code` ->
  ```json
  {
    "protocolVersion": 1,
    "exists": true,
    "code": "ABC-123",
    "isLive": true,
    "title": "Algebra 101",
    "hostName": "Instructor",
    "viewerCount": 3,
    "locked": false
  }
  ```

### Envelope & Versioning Rules
- Every JSON frame (both client -> server and server -> client) includes `"protocolVersion": 1`.
- If a client sends an unsupported `protocolVersion` (anything other than `1`, `null`, or omitted), the server replies with:
  ```json
  {
    "protocolVersion": 1,
    "type": "classroom:error",
    "code": "UNSUPPORTED_PROTOCOL_VERSION",
    "supportedVersion": 1,
    "message": "Client protocol v2 is not supported by this server (expects v1)."
  }
  ```
- Room codes use 6 unambiguous uppercase alphanumeric characters formatted as `XXX-XXX` (alphabet excludes `0/O/1/I/L`).

### Reconnect, Heartbeat & State-Sync Semantics
1. **Heartbeat:** Server sends WebSocket `ping` frames every 25s and terminates dead sockets that fail to `pong`. Clients may also send `{ "protocolVersion": 1, "type": "ping" }` and receive `{ "protocolVersion": 1, "type": "pong", "ts": number }`.
2. **Host Reconnect Grace Period (45 seconds):**
   - On `host:create`, the server returns `{ code, hostToken, clientId, state }`.
   - If the host socket drops unexpectedly, the room stays alive for **45 seconds**.
   - Reconnecting with `{ "protocolVersion": 1, "type": "host:reconnect", "code": "ABC-123", "hostToken": "<token>" }` reclaims the room, cancels termination, and prompts the server to re-emit `student:joined` for every connected student so the host re-establishes WebRTC offers seamlessly.
   - If 45 seconds elapse without host reconnect, the server broadcasts `room:ended` to all students and removes the room.
3. **Student Reconnect & WebRTC Recovery:**
   - Students reconnect by sending `student:join` again (zero login required) and receive a full authoritative `room:state` snapshot in `student:joined_ack`.
   - If a student's WebRTC connection stalls or drops, sending `{ "protocolVersion": 1, "type": "webrtc:request_offer" }` asks the host to send a fresh SDP offer.
   - **Live Slide Sync Fallback:** `host:stage_sync` pushes lightweight slide metadata + optional compressed JPEG preview (`<= 220 KB`) on slide/layout change and every 3s, so students always see synced slides even before WebRTC decodes pixels or on restrictive networks.
4. **Idempotency:**
   - `chat:send` accepts a client-generated `messageId`; duplicate retries upsert the same message without duplicating it.
   - `poll:vote` stores one choice per `clientId` on the server (re-voting updates the student's choice rather than double-counting).

### Message Catalog (v1)

#### Host -> Server
| `type` | Payload Fields | Behavior |
|---|---|---|
| `host:create` | `title`, `hostName`, `shareNotes`, `preferredCode?`, `stage` | Creates live room; server replies `host:created`. |
| `host:reconnect` | `code`, `hostToken` | Reclaims room during 45s grace window; re-emits `student:joined` per viewer. |
| `host:stage_sync` | `stage: { slideIndex, slideCount, slideTitle, slideNotes, layout, faceVisible, sourceMode, previewDataUrl, updatedAt }` | Broadcasts `stage:sync` to students (strips `slideNotes` when `shareNotes` is `false`). |
| `host:update_settings` | `title?`, `hostName?`, `locked?`, `chatEnabled?`, `shareNotes?` | Updates settings and broadcasts full `room:state`. |
| `host:end` | *(none)* | Ends broadcast, sends `room:ended` to all participants, deletes room. |
| `webrtc:offer` | `targetId`, `sdp` | Relays SDP offer to target student `clientId`. |
| `webrtc:ice` | `targetId`, `candidate` | Relays ICE candidate to target student `clientId`. |
| `chat:send` | `messageId`, `text` | Broadcasts tutor message via `chat:message`. |
| `chat:mark_answered` | `messageId`, `answered` | Marks student question answered/reopened; broadcasts `chat:updated`. |
| `hand:lower_student` | `clientId` | Lowers a specific student's hand; broadcasts `room:state`. |
| `hand:clear_all` | *(none)* | Lowers all raised hands; broadcasts `room:state`. |
| `host:set_copilot` | `clientId`, `isCoPilot: boolean` | Grants or revokes student Co-Pilot stage permissions (`participant.isCoPilot`); broadcasts `room:state`. |
| `poll:create` | `question`, `options: string[]` (2–5) | Launches live poll; broadcasts `room:state`. |
| `poll:close` / `poll:clear` | *(none)* | Closes voting or dismisses active poll; broadcasts `room:state`. |
| `reaction:send` | `emoji` (`👏`, `🔥`, `💡`, `❤️`, `👍`, `❓`) | Broadcasts `reaction:event`. |

#### Student -> Server
| `type` | Payload Fields | Behavior |
|---|---|---|
| `student:join` | `code`, `name` | Zero-login join; checks room exists & unlocked; replies `student:joined_ack` + notifies host `student:joined` + broadcasts `room:state`. |
| `webrtc:answer` | `sdp` | Relays SDP answer to host. |
| `webrtc:ice` | `candidate` | Relays ICE candidate to host. |
| `webrtc:request_offer` | *(none)* | Requests a fresh WebRTC offer from host. |
| `chat:send` | `messageId`, `text`, `isQuestion` | Allowed while `settings.chatEnabled === true`; broadcasts `chat:message`. |
| `hand:toggle` | `raised?` | Toggles student's raised hand (FIFO ordered by `handRaisedAt`); broadcasts `room:state`. |
| `copilot:action` | `action: 'prev-slide' \| 'next-slide' \| 'goto-slide' \| 'toggle-face'`, `slideIndex?` | Strictly server-verified (`participant.isCoPilot === true`) before relaying to `hostSocket`. |
| `poll:vote` | `optionId` | Records/updates student's single vote on open poll; broadcasts `room:state`. |
| `reaction:send` | `emoji` | Broadcasts `reaction:event` to host + all students. |

#### Error Codes (`classroom:error`)
- `UNSUPPORTED_PROTOCOL_VERSION`
- `RECONNECT_FAILED`
- `ROOM_NOT_FOUND`
- `ROOM_LOCKED`

---

## 2. Shared Project & Media Schemas (Web <-> Rust Desktop <-> Android)

### `.ntkstudio.json` Project Bundle (`format: "ntk-cam-studio-project"`, `version: 1`)
Defined in `src/utils/projectBundle.ts`:
- `format`: `"ntk-cam-studio-project"`
- `version`: `1`
- `exportedAt`: ISO-8601 timestamp
- `deckTitle`, `activeSlideIndex`, `autoAdvanceLoop`
- `slides`: `SlideItem[]` (`id`, `title`, `dataUrl`, `width`, `height`, `sourceType`, `notes?`, `adjustments?`, `autoAdvanceSec?`, `transition?`, `editorDraft?`)
- `scenes`: `StudioScenePreset[]` (`id`, `name`, `layout`, `backdropId`, `slidePadding`, `slideRadius`, `webcam`, `lowerThirdEnabled`, `textOverlays`)
- `stageConfig`: `{ aspectRatio, resolution, layout, sourceMode, backdropId, slidePadding, slideRadius, transition }`
- `webcamConfig`: `{ enabled, shape, scale, x, y, mirror, autoCenter, backgroundBlur, borderStyle, shadow, effects }`
- `stageDesign`: `{ lowerThird, textOverlays, watermark, handRaised }`
- `teleprompter`: `{ script, fontSize, scrollSpeed, opacity, mirror? }` (optional `mirror: boolean` defaults to `false` for backward compatibility)
- `audioNormalizationEnabled`, `audioTargetPeakDbfs`
- `audioMixer`: `{ micVolume, micMuted, micNoiseSuppressionEnabled, micNoiseGateEnabled, micNoiseGateThresholdDb, screenAudioVolume, screenAudioMuted, bgmPreset, bgmVolume, bgmMuted, bgmAutoDuckEnabled, bgmDuckingDb }`
- `autoZoomConfig?`: `{ mode: 'off' | 'subtle' | 'dynamic', holdSec, easingMs }` (optional backward-compatible extension)
- `themePreference`: `'system' | 'light' | 'dark'`

### Non-Destructive Take Metadata (`src/utils/takeMetadata.ts` & `src/utils/takesStorage.ts`)
Persisted alongside each recorded take in IndexedDB (Web), local JSON/SQLite (Rust Desktop `ntk-core`), and Room/DataStore (Kotlin Android):
- `chapters`: `TakeChapter[]` (`{ id, title, timeSec, slideIndex? }`)
- `zoomKeyframes`: `ZoomKeyframe[]` (`{ id, startSec, endSec, x, y, scale, label? }`)
- `reframeBubble`: `TakeBubbleReframe` (`{ shape, x, y, scale }`)
- `savedCuts`: `TimelineCut[]` (non-destructive silence, retake, filler, and manual cut ranges)
- `transcriptNotes`: `string`

### Captions & Subtitles (`src/utils/captions.ts`)
- Internal cue model: `CaptionCue { id, startSec, endSec, text }`
- Standard portable exports: SubRip (`.srt`) and WebVTT (`.vtt`) with millisecond timestamps.

### Repository Target Map (Zero Electron / Zero Capacitor)
- **Web + Installable PWA:** `src/` + `server.ts` (React 19, TypeScript, Tailwind CSS v4, Express + `/ws/classroom`).
- **True-Native PC Desktop (Windows & Linux):** `native/desktop-rust/` (`ntk-core` shared Rust crate + `ntk-desktop` `eframe`/`wgpu` native app).
- **True-Native Android (Kotlin + Jetpack Compose):** `android/` (single-activity Material 3 Compose app, `StudioViewModel`, `StudioCaptureForegroundService`, CameraX, `MediaProjection` + `AudioPlaybackCapture`, and `PowerManager` thermal guardrails).

---

## 3. Native Readiness Checklist for Antigravity (Windows, All Linux Platforms & Android)

### A. Windows (True Native Rust — `egui`/`eframe` or `Slint` + `wgpu`)
- [ ] Screen & window capture via `windows-capture` (Windows Graphics Capture API / DXGI Desktop Duplication) + WASAPI loopback for system audio.
- [ ] Webcam capture via `nokhwa` (Media Foundation backend) + low-latency mic via `cpal` (WASAPI).
- [ ] Virtual camera output via **Windows Media Foundation Virtual Camera (MFVCam)** with **OBS virtual camera shared-memory queue** fallback (and clean borderless program window fallback when no driver is registered).
- [ ] Hardware video encoding via Media Foundation / NVENC / QuickSync / AMF (`ffmpeg-next` or native MFT) + live WebRTC broadcasting via **`webrtc-rs`**.
- [ ] Direct `wgpu` compositing pipeline matching Web layouts (`pip`, `side-by-side`, `screen-only`, `camera-only`), circular/rounded/square camera masks, backdrops, lower-thirds, and ink strokes.
- [ ] Signed native installer (`.msi` / `.exe`) with camera/mic permission prompts and clean auto-updater.

### B. All Linux Platforms (X11 + Wayland / PipeWire + PulseAudio)
- [ ] **Display & Screen Capture Matrix:**
  - Wayland: `xdg-desktop-portal` (`org.freedesktop.portal.ScreenCast` via `ashpd`) feeding PipeWire video streams.
  - X11 fallback: XShm / MIT-SHM / XComposite window & display capture.
  - Test across **GNOME (Mutter)**, **KDE Plasma (KWin)**, and **wlroots** compositors (Sway, Hyprland).
- [ ] **Audio Capture Matrix:**
  - PipeWire native node capture for system/application audio + `cpal` (ALSA/PulseAudio/PipeWire-Pulse) for microphone input.
  - Preserve DSP parity: 85 Hz high-pass noise suppression, configurable noise gate (`-60` to `-20 dBFS`), auto-ducking, and peak normalization.
- [ ] **Virtual Camera & Live WebRTC:**
  - Virtual camera output via **`v4l2loopback` `mmap`** (`/dev/video*`), falling back cleanly to a borderless Program Output window if the `v4l2loopback` kernel module is not loaded.
  - Live WebRTC streaming via **`webrtc-rs`** sharing `/ws/classroom` v1 signaling.
- [ ] **GPU & Hardware Encoding:**
  - Verify `wgpu` Vulkan/OpenGL ES fallback behavior across Intel, AMD, and NVIDIA drivers.
  - Support VA-API (Intel/AMD) and NVENC (NVIDIA) hardware encoding with clean `libx264`/software fallback.
- [ ] **Linux Packaging & Sandbox Permissions:**
  - **Flatpak:** Declare `xdg-desktop-portal` ScreenCast, PipeWire (`--filesystem=xdg-run/pipewire-0`), camera (`--device=all`), PulseAudio/PipeWire audio, and network sockets in Flatpak manifest.
  - **AppImage / `.deb` / `.rpm`:** Bundle required shared libraries cleanly without conflicting with host graphics/Mesa/glibc versions.

### C. Android (True Native Kotlin + Jetpack Compose)
- [ ] **Foreground Services & Consent-Gated Manifest Types (Android 14+):**
  - Declare explicit Android 14+ foreground service types (`mediaProjection`, `camera`, `microphone`) with persistent user-visible notification and quick Stop action.
  - **Critical Rule:** Attach `ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION` to `startForeground(...)` **strictly only after explicit `MediaProjection` user consent** (`resultCode == Activity.RESULT_OK && resultData != null`); run `camera | microphone` types alone when screen capture is not consented.
- [ ] **Runtime Permissions & `MediaProjection` Lifecycle:**
  - Handle staged runtime permissions (`CAMERA`, `RECORD_AUDIO`, `POST_NOTIFICATIONS`) with graceful denial/recovery UI.
  - Properly manage single-use `MediaProjection` consent tokens (re-request token cleanly on Android 14+ instead of reusing expired `Intent` data; register `MediaProjection.Callback.onStop()` to halt screen sharing safely when revoked by the OS).
- [ ] **System Audio (`AudioPlaybackCapture`, Android 10+):**
  - Respect Android's app opt-in `allowAudioPlaybackCapture` rules and gracefully inform the tutor (`AudioPlaybackCaptureStatus.APP_OPTED_OUT_FALLBACK` / `UNSUPPORTED_OS`) when a target app blocks internal audio capture while continuing microphone mixing cleanly.
- [ ] **Thermal & Battery Guardrails:**
  - Monitor `PowerManager.OnThermalStatusChangedListener` during live MediaPipe/TFLite person segmentation and 1080p/30fps encoding; automatically step down segmentation resolution or FPS (`30 -> 20 -> 15`) and disable blur/cutout if thermal status reaches `THERMAL_STATUS_SEVERE` to prevent frame drops or OS termination.

### D. Platform Capability Flags, Guardrails & Production TURN/SFU Scaling
Defined as machine-readable `PlatformCapabilityFlags` in `src/utils/platformCapabilities.ts` and mirrored across `native/desktop-rust/` and `android/`:

| Platform (`target`) | `supportsOsVirtualCamera` | `supportsHardwareEncoding` | `requiresConsentGatedForegroundService` | `supportsAudioPlaybackCaptureOptIn` | Screen / Audio / VCam & Fallback Guardrail |
|---|---|---|---|---|---|
| **Web & PWA (`web-pwa`)** | `false` | `false` | `false` | `false` | `getDisplayMedia()` + Clean Program `MediaStream` (`captureStream(30)` + PiP). No OS kernel VCam in browsers; uses Clean Program Output & window capture. |
| **Windows Rust (`windows-rust`)** | `true` | `true` | `false` | `false` | WGC / DXGI + WASAPI loopback + `cpal` mic + Media Foundation VCam (`MFVCam`) / OBS queue. Falls back to OBS queue or borderless clean program window. |
| **Linux Wayland (`linux-wayland-rust`)** | `true` | `true` | `false` | `false` | `xdg-desktop-portal` ScreenCast (`ashpd`) + PipeWire + `v4l2loopback` `mmap` (`/dev/video*`). Falls back to borderless program window & `libx264` if modules/VA-API absent. |
| **Linux X11 (`linux-x11-rust`)** | `true` | `true` | `false` | `false` | XShm / XComposite + PulseAudio / PipeWire-Pulse / ALSA + `v4l2loopback` `mmap`. Falls back cleanly to software H.264 & borderless program window. |
| **Android Kotlin (`android-kotlin`)** | `false` | `true` | `true` | `true` | `MediaProjection` (Android 14+ single-use consent token) + `AudioPlaybackCapture` (Android 10+ opt-in). Degrades gracefully to mic-only when apps opt out; steps down FPS on `THERMAL_STATUS_SEVERE`. |

- **Shared Rust Core (`ntk-core`):** Shares `/ws/classroom` v1 protocol structs, room code normalization, `ZoomKeyframe` easing, `TakeMetadata`, `VirtualCameraBackend`, and `build_ice_servers` across desktop builds.
- **TURN Relay & SFU Scaling Configuration:**
  - Web/PWA reads `VITE_WEBRTC_TURN_URL` (single or comma-separated `turn:`/`turns:` URLs), `VITE_WEBRTC_TURN_USERNAME`, `VITE_WEBRTC_TURN_CREDENTIAL`, and optional `VITE_WEBRTC_SFU_ENDPOINT` via `src/utils/platformCapabilities.ts` (wired into both `useLiveClassroomHost` and `useLiveClassroomStudent`).
  - Native Rust (`ntk-core::build_ice_servers`) and Android clients consume the same STUN + optional TURN/SFU configuration for classes behind strict institutional NATs or >15 concurrent viewers.

---

## 4. Antigravity Module Status Matrix (Implemented Contracts vs. OS Backend Stubs)

Use this matrix in Antigravity to implement each OS-specific backend systematically without guesswork:

### A. True-Native PC Workspace (`native/desktop-rust/`)

| File / Module | Status | What Is Locked In Now | Next Implementation Step in Antigravity |
|---|---|---|---|
| `crates/ntk-core/src/lib.rs` | **Complete Contract + Unit Tests** | `/ws/classroom` v1 constants, `LayoutMode`, `AutoZoomConfig`, `ZoomKeyframe` cubic easing, `TakeMetadata`, `CoPilotActionEnvelope`, `ProjectBundleHeader`, `VirtualCameraBackend`, `build_ice_servers`, `normalize_room_code` (aligned with `server.ts` alphabet), plus 3 unit tests. | Add full `.ntkstudio.json` slide/mixer serde structs and local SQLite/JSON take persistence. |
| `crates/ntk-desktop/src/main.rs` | **Shell Implemented (`eframe` + `wgpu`)** | Studio Noir (`#0B0C10`) & Daylight Atelier (`#F5F4F0`) theme toggle, Layouts 1–4, Smart Auto-Zoom selector, Preview/Program staging toggle + Push Live cut, live backend capability readout. | Connect live `wgpu` textured stage viewport, slide deck strip, annotation overlay, and recording controls. |
| `crates/ntk-desktop/src/capture.rs` | **OS Detection Implemented / Capture Stubbed** | Runtime OS/display/audio/VCam capability detection (`WindowsGraphicsCaptureDxgi`, `LinuxWaylandPortalPipeWire`, `LinuxX11Fallback`, `/sys/module/v4l2loopback` probe). | Implement Windows Graphics Capture (`windows-capture`) / DXGI, Linux Wayland `xdg-desktop-portal` (`ashpd`) + PipeWire stream, X11 XShm fallback, and webcam (`nokhwa`) frame producers. |
| `crates/ntk-desktop/src/compositor.rs` | **Geometry Contract Implemented / Shaders Stubbed** | `ProgramStageState`, `StageRect`, `push_staged_live()`, and layout rect geometry matching Web `CanvasCompositor`. | Implement `wgpu` render pipeline: slide texture + webcam mask shader (circle/rounded/square), backdrops, lower-thirds, ink strokes, and readback/zero-copy encoder surface. |
| `crates/ntk-desktop/src/audio.rs` | **DSP Config & Gate Contract / Stream Stubbed** | `AudioDspConfig` parity (`85 Hz` HPF, `-60..-20 dBFS` noise gate `OPEN`/`GATED`/`BYPASS`, `-3 dB` auto-norm, `-12 dB` BGM auto-duck) and `AudioCaptureEngine` trait. | Implement `cpal` mic capture, WASAPI loopback (Windows), PipeWire/PulseAudio loopback (Linux), and real-time biquad/gate/ducker DSP ring buffer. |
| `crates/ntk-desktop/src/vcam.rs` | **Output Contract / Driver Sink Stubbed** | `VirtualOutputFormat` and `VirtualCameraSink` trait mapped to `VirtualCameraBackend`. | Implement Windows MFVCam / OBS shared-memory queue sink and Linux `v4l2loopback` `mmap` (`/dev/video*`) frame writer with borderless clean window fallback. |
| `crates/ntk-desktop/src/signaling.rs` | **Config Contract / Peer Loop Stubbed** | `ClassroomEndpointConfig::from_env` loading `VITE_WEBRTC_TURN_*` & `VITE_WEBRTC_SFU_ENDPOINT` into `ntk-core::build_ice_servers`. | Implement `tokio-tungstenite` `/ws/classroom` v1 reconnect loop (45s host grace token) + `webrtc-rs` video/audio track publishing. |

### B. True-Native Android App (`android/`)

| File / Module | Status | What Is Locked In Now | Next Implementation Step in Antigravity |
|---|---|---|---|
| `AndroidManifest.xml` | **Complete (Android 14+ Compliant)** | `CAMERA`, `RECORD_AUDIO`, `POST_NOTIFICATIONS`, `FOREGROUND_SERVICE_MEDIA_PROJECTION`, `FOREGROUND_SERVICE_CAMERA`, `FOREGROUND_SERVICE_MICROPHONE`, `allowAudioPlaybackCapture="true"`, and typed `<service>`. | Keep permissions synced when adding Bluetooth SCO audio or storage pickers. |
| `protocol/ClassroomProtocol.kt` | **Complete Contract + JUnit Tests** | Versioned v1 constants, `LayoutMode`, `AutoZoomMode`, `TakeMetadata`, `ClassroomStageSync`, `CoPilotActionFrame`, and `RoomCodeFormatter` (aligned with `server.ts`). | Add OkHttp WebSocket client + WebRTC (`org.webrtc` / Stream WebRTC) signaling adapter. |
| `capture/StudioCaptureForegroundService.kt` | **Lifecycle & Guardrails Implemented / Encoder Stubbed** | Consent-gated `FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION`, single-use `MediaProjection.Callback.onStop()` teardown, Android 10+ `AudioPlaybackCapture` opt-in & `APP_OPTED_OUT_FALLBACK` status broadcast, `PowerManager` `THERMAL_STATUS_SEVERE` guardrail broadcast. | Attach `VirtualDisplay` + `MediaCodec` (`H.264/AAC`) + `MediaMuxer` local MP4 recorder and `AudioRecord` mixer loop inside the service. |
| `MainActivity.kt` & `viewmodel/StudioViewModel.kt` | **UI State & Consent Flow Implemented** | Runtime permission launcher, `MediaProjectionManager` consent launcher, `RECEIVER_NOT_EXPORTED` thermal receiver, 3-mode workspace state, presets, Preview/Program staging, take metadata. | Wire `AudioPlaybackCaptureStatus` receiver, CameraX lifecycle binding, and Room/DataStore persistence for decks & takes. |
| `ui/StudioApp.kt` & `ui/theme/Theme.kt` | **Material 3 Dual-Theme UI Implemented** | Studio Noir & Daylight Atelier palettes, Stage / Slide Studio / Takes navigation, Instant Presets, Auto-Zoom chips, Preview Staging bar, Thermal Guardrail banner. | Replace Stage placeholder box with live CameraX `PreviewView` + OpenGL/Vulkan composite surface and slide deck importer. |
| `test/.../ClassroomProtocolTest.kt` | **Unit Tests Ready** | Tests room code normalization, v1 Co-Pilot frame envelope, Instant Presets, Preview Staging, and Take metadata creation. | Add Robolectric/instrumented tests for foreground service consent gating and thermal throttle transitions. |

---

## 5. Recommended First Milestones & External Prerequisites After Export

### Recommended Milestone 1 in Antigravity
- **Rust PC (`native/desktop-rust/`):** Run `cargo test --manifest-path native/desktop-rust/Cargo.toml` to verify `ntk-core`, then implement **Milestone 1: End-to-End Capture -> `wgpu` Stage -> Local MP4 Recording** (implement `capture.rs` WGC on Windows + Wayland `xdg-desktop-portal`/PipeWire on Linux, wire textures into `compositor.rs` `wgpu` shader, mix mic/system audio in `audio.rs` via `cpal`, and encode via hardware VA-API/NVENC/Media Foundation). Follow with Milestone 2 (`vcam.rs` + `signaling.rs` `webrtc-rs`).
- **Android (`android/`):** Run `./gradlew :app:testDebugUnitTest` (or `gradle -p android testDebugUnitTest`) to verify `ClassroomProtocolTest`, then implement **Milestone 1: Live CameraX + `MediaProjection` + `MediaCodec` Recording** (bind CameraX preview into `StudioApp.kt`, wire `VirtualDisplay` + `AudioRecord` + `MediaMuxer` inside `StudioCaptureForegroundService.kt`, and persist takes in Room/MediaStore). Follow with Milestone 2 (OkHttp `/ws/classroom` v1 + WebRTC streaming + MediaPipe segmentation under the thermal guardrail).

### Environment Variables, Secrets & External Services
| Service / Tool | Required Variables / Packages | Notes |
|---|---|---|
| **Web + Signaling Server (`server.ts`)** | `PORT` (default `3000`), `NODE_ENV=production` | Runs Express + `/ws/classroom` v1 WebSocket signaling and serves built `dist/`. |
| **Firebase Auth & Firestore Sync** | `firebase-applet-config.json`, `firestore.rules`, `firebase-blueprint.json` | Google Sign-In + Firestore cloud deck/scene/asset sync. Deploy updated rules with Firebase CLI (`firebase deploy --only firestore:rules`) when moving outside AI Studio. |
| **WebRTC Scaling (Optional TURN / SFU)** | `VITE_WEBRTC_TURN_URL`, `VITE_WEBRTC_TURN_USERNAME`, `VITE_WEBRTC_TURN_CREDENTIAL`, `VITE_WEBRTC_SFU_ENDPOINT` | Optional; defaults to public Google STUN servers. Add TURN (e.g., coturn/Metered/Cloudflare) or SFU (e.g., LiveKit) for strict institutional firewalls or >15 live students. |
| **Rust PC Build Toolchain** | Rust (`rustup`, stable 2021 edition), C/C++ build tools, `pkg-config`, Linux dev headers (`libasound2-dev`, `libpipewire-0.3-dev`, `libvulkan-dev`), optional `v4l2loopback-dkms` | On Linux, load virtual camera via `sudo modprobe v4l2loopback exclusive_caps=1 card_label="NTK Cam Studio"`. On Windows, install MSVC Build Tools + Windows 10/11 SDK. |
| **Android Build Toolchain** | JDK 17+, Android Studio / Android SDK (`compileSdk 35`, `minSdk 26`), Gradle 8+ | Test `MediaProjection` consent & `AudioPlaybackCapture` on a physical Android 14+ device (emulators lack full thermal & hardware encoder behavior). |

