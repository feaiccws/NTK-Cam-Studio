import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  BarChart3,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  EyeOff,
  FileText,
  Hand,
  HelpCircle,
  Lock,
  Maximize,
  MessageSquare,
  PictureInPicture2,
  Radio,
  RefreshCw,
  Send,
  Sparkles,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useLiveClassroomStudent } from '../hooks/useLiveClassroomStudent';
import type { ResolvedTheme, ThemePreference } from '../types/studio';
import {
  ALLOWED_CLASSROOM_REACTIONS,
  formatStudentHandoutText,
  getPollOptionPercent,
  normalizeClassroomCode,
} from '../utils/liveClassroom';
import { PWAInstallButton } from './PWAInstallButton';
import { ThemeSwitcher } from './ThemeSwitcher';

interface StudentClassroomViewProps {
  initialCode: string;
  onExitToStudio: () => void;
  themePreference: ThemePreference;
  resolvedTheme: ResolvedTheme;
  systemPrefersDark: boolean;
  onChangeThemePreference: (next: ThemePreference) => void;
}

export const StudentClassroomView: React.FC<StudentClassroomViewProps> = ({
  initialCode,
  onExitToStudio,
  themePreference,
  resolvedTheme,
  systemPrefersDark,
  onChangeThemePreference,
}) => {
  const student = useLiveClassroomStudent(initialCode);
  const [codeInput, setCodeInput] = useState(
    normalizeClassroomCode(initialCode) ?? initialCode.toUpperCase()
  );
  const [nameInput, setNameInput] = useState(() => {
    try {
      return window.localStorage.getItem('ntk_student_name') || '';
    } catch {
      return '';
    }
  });
  const [chatText, setChatText] = useState('');
  const [askAsQuestion, setAskAsQuestion] = useState(false);
  const [sideTab, setSideTab] = useState<'chat' | 'notes'>('chat');
  const [muted, setMuted] = useState(false);
  const [needsTapToUnmute, setNeedsTapToUnmute] = useState(false);
  const [hasDecodedVideoFrame, setHasDecodedVideoFrame] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const stageContainerRef = useRef<HTMLDivElement | null>(null);

  // Attach incoming WebRTC remote stream to <video> and only hide slide sync once live pixels decode
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (!student.remoteStream) {
      video.srcObject = null;
      setHasDecodedVideoFrame(false);
      return;
    }
    video.srcObject = student.remoteStream;
    video.muted = muted;
    void video
      .play()
      .then(() => {
        setNeedsTapToUnmute(false);
        if (video.videoWidth > 0 && video.readyState >= 2) {
          setHasDecodedVideoFrame(true);
        }
      })
      .catch(() => {
        // Mobile / Chrome autoplay policy: start muted and show 1-tap unmute pill
        video.muted = true;
        setMuted(true);
        setNeedsTapToUnmute(true);
        void video.play().catch(() => {});
      });
  }, [student.remoteStream, muted]);

  useEffect(() => {
    if (!student.webrtcConnected) {
      setHasDecodedVideoFrame(false);
    }
  }, [student.webrtcConnected]);

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (nameInput.trim()) {
        window.localStorage.setItem('ntk_student_name', nameInput.trim());
      }
    } catch {
      // ignore storage failure
    }
    student.joinRoom(codeInput, nameInput || 'Student');
  };

  const handleSendChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatText.trim()) return;
    student.sendChat(chatText, askAsQuestion);
    setChatText('');
    setAskAsQuestion(false);
  };

  const handleToggleFullscreen = () => {
    const el = stageContainerRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {});
    } else if (el.requestFullscreen) {
      void el.requestFullscreen().catch(() => {});
    }
  };

  const handleTogglePiP = async () => {
    const video = videoRef.current;
    if (!video || !document.pictureInPictureEnabled) return;
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else {
        await video.requestPictureInPicture();
      }
    } catch {
      // ignore unsupported PiP state
    }
  };

  const handleDownloadHandout = () => {
    const room = student.roomState;
    if (!room) return;
    const text = formatStudentHandoutText({
      classTitle: room.settings.title,
      hostName: room.settings.hostName,
      code: room.code,
      stage: room.stage,
      messages: room.messages,
    });
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ntk-class-notes-${room.code.toLowerCase()}.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const room = student.roomState;
  const activePoll = room?.activePoll ?? null;
  const showLiveVideoElement = Boolean(
    student.remoteStream &&
      student.remoteStream.getVideoTracks().length > 0 &&
      student.webrtcConnected &&
      hasDecodedVideoFrame
  );

  return (
    <div
      data-testid="student-classroom-view"
      data-student-status={student.status}
      className="h-[100dvh] w-screen flex flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)] overflow-hidden"
    >
      {/* Compact Top Bar */}
      <div className="shrink-0 px-3 sm:px-4 pt-2.5 pb-1.5 pt-safe z-30">
        <header className="min-h-[48px] max-w-[1440px] mx-auto rounded-2xl glass-bar px-3 py-1.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => {
                student.leaveRoom();
                onExitToStudio();
              }}
              aria-label="Back to NTK Cam Studio"
              className="h-8 px-2.5 rounded-lg recessed-well studio-btn text-xs font-medium inline-flex items-center gap-1.5 shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Studio</span>
            </button>

            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="font-display text-xs sm:text-sm font-bold truncate">
                  {room?.settings.title || student.roomSummary?.title || 'NTK Live Classroom'}
                </h1>
                {student.status === 'live' && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FF3B30]/18 border border-[#FF3B30]/45 text-[var(--signal-rec)] font-mono text-[10px] font-bold uppercase shrink-0">
                    <span className="w-1.5 h-1.5 rounded-full bg-[var(--signal-rec)] pulse-led" />
                    LIVE
                  </span>
                )}
              </div>
              {room && (
                <p className="text-[11px] text-[var(--text-muted)] truncate">
                  {room.settings.hostName} · Room{' '}
                  <span className="font-mono font-semibold text-[var(--text-primary)]">
                    {room.code}
                  </span>
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {room && (
              <span className="h-8 px-2.5 rounded-lg recessed-well font-mono text-[11px] font-semibold tabular-nums inline-flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-[var(--signal-emerald)]" />
                <span>{room.viewerCount}</span>
              </span>
            )}
            <PWAInstallButton />
            <ThemeSwitcher
              preference={themePreference}
              resolvedTheme={resolvedTheme}
              systemPrefersDark={systemPrefersDark}
              onChangePreference={onChangeThemePreference}
            />
          </div>
        </header>
      </div>

      {/* STATE 1: ZERO-LOGIN PRE-JOIN SCREEN */}
      {(student.status === 'idle' ||
        student.status === 'connecting' ||
        student.status === 'error') && (
        <main className="flex-1 overflow-y-auto flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl elevated-card p-6 space-y-5">
            <div className="space-y-1.5 text-center">
              <div className="w-11 h-11 rounded-2xl mx-auto bg-[var(--accent-brand-soft)] border border-[var(--accent-brand-border)] text-[var(--accent-brand)] flex items-center justify-center">
                <Radio className="w-5 h-5" />
              </div>
              <h2 className="font-display text-lg font-bold tracking-tight">
                Join Live Tutoring Class
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                No account or sign-in required. Enter your name and join instantly.
              </p>
            </div>

            {/* Live Room Preview Card */}
            {student.roomSummary && (
              <div
                data-testid="student-room-preview"
                className={`p-3 rounded-xl border text-xs ${
                  student.roomSummary.exists && student.roomSummary.isLive
                    ? 'bg-[var(--signal-emerald-soft)] border-emerald-500/35'
                    : 'recessed-well border-[var(--border-hairline)]'
                }`}
              >
                {student.roomSummary.exists && student.roomSummary.isLive ? (
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold text-[var(--text-primary)] truncate">
                        {student.roomSummary.title}
                      </p>
                      <p className="text-[11px] text-[var(--text-muted)]">
                        Instructor: {student.roomSummary.hostName} · {student.roomSummary.viewerCount}{' '}
                        watching
                      </p>
                    </div>
                    {student.roomSummary.locked ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--signal-amber-soft)] text-[var(--signal-amber)] text-[10px] font-semibold shrink-0">
                        <Lock className="w-3 h-3" />
                        Locked
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--signal-emerald-soft)] text-[var(--signal-emerald)] text-[10px] font-semibold shrink-0">
                        <span className="w-1.5 h-1.5 rounded-full led-emerald" />
                        Live Now
                      </span>
                    )}
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[var(--text-muted)]">
                      Waiting for instructor to start room{' '}
                      <span className="font-mono font-semibold text-[var(--text-primary)]">
                        {student.roomSummary.code}
                      </span>
                      …
                    </span>
                    <button
                      type="button"
                      onClick={() => void student.fetchRoomSummary(codeInput)}
                      className="text-[var(--accent-brand)] font-semibold inline-flex items-center gap-1 shrink-0"
                    >
                      <RefreshCw className="w-3 h-3" />
                      Check
                    </button>
                  </div>
                )}
              </div>
            )}

            {student.error && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-[var(--signal-amber-soft)] border border-amber-500/40 text-xs text-[var(--text-primary)]"
              >
                {student.error}
              </div>
            )}

            <form onSubmit={handleJoinSubmit} className="space-y-3.5">
              <label className="block space-y-1">
                <span className="text-[11px] font-semibold text-[var(--text-muted)]">
                  Room Code
                </span>
                <input
                  type="text"
                  data-testid="student-code-input"
                  value={codeInput}
                  onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
                  placeholder="ABC-123"
                  required
                  className="w-full h-10 px-3 rounded-xl recessed-well font-mono text-sm font-semibold tracking-wider text-[var(--text-primary)] uppercase focus:outline-none focus:ring-1 focus:ring-[var(--accent-brand)]"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-[11px] font-semibold text-[var(--text-muted)]">
                  Your Display Name
                </span>
                <input
                  type="text"
                  data-testid="student-name-input"
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  placeholder="e.g., Maya"
                  maxLength={36}
                  className="w-full h-10 px-3 rounded-xl recessed-well text-sm text-[var(--text-primary)] focus:outline-none focus:ring-1 focus:ring-[var(--accent-brand)]"
                />
              </label>

              <button
                type="submit"
                data-testid="student-join-submit-btn"
                disabled={student.status === 'connecting' || !codeInput.trim()}
                className="w-full h-11 rounded-xl studio-btn-active font-semibold text-sm inline-flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <Radio className="w-4 h-4" />
                <span>
                  {student.status === 'connecting' ? 'Joining Live Class…' : 'Join Live Class'}
                </span>
              </button>
            </form>
          </div>
        </main>
      )}

      {/* STATE 2: CLASS ENDED */}
      {student.status === 'ended' && (
        <main className="flex-1 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl elevated-card p-6 text-center space-y-4">
            <h2 className="font-display text-lg font-bold">Live Class Ended</h2>
            <p className="text-xs text-[var(--text-muted)]">
              {student.endReason || 'Thank you for attending!'}
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-2 pt-2">
              {room && (
                <button
                  type="button"
                  onClick={handleDownloadHandout}
                  className="w-full sm:w-auto h-10 px-4 rounded-xl recessed-well studio-btn text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download Notes &amp; Q&amp;A</span>
                </button>
              )}
              <button
                type="button"
                onClick={onExitToStudio}
                className="w-full sm:w-auto h-10 px-4 rounded-xl studio-btn-active text-xs font-semibold"
              >
                Open NTK Cam Studio
              </button>
            </div>
          </div>
        </main>
      )}

      {/* STATE 3: LIVE CLASSROOM VIEW */}
      {(student.status === 'live' || student.status === 'reconnecting') && room && (
        <main className="flex-1 min-h-0 max-w-[1440px] w-full mx-auto px-3 sm:px-4 pb-3 pt-1 flex flex-col lg:flex-row gap-3 overflow-y-auto lg:overflow-hidden">
          {/* LEFT / TOP: LIVE STAGE PLAYER + CONTROLS + LIVE POLL */}
          <section className="lg:flex-1 min-w-0 lg:min-h-0 flex flex-col gap-2.5 shrink-0 lg:shrink lg:overflow-hidden">
            {/* Video / Synced Slide Stage Frame */}
            <div
              ref={stageContainerRef}
              className="relative aspect-video lg:aspect-auto lg:flex-1 lg:min-h-[240px] rounded-[20px] bg-[#090A0E] border border-[var(--border-hairline)] overflow-hidden flex items-center justify-center shadow-xl"
            >
              {/* WebRTC Live Video Track (stays invisible until first frame decodes so synced slides never flicker black) */}
              <video
                ref={videoRef}
                data-testid="student-live-video"
                autoPlay
                playsInline
                muted={muted}
                onLoadedData={(e) => {
                  if (e.currentTarget.videoWidth > 0) setHasDecodedVideoFrame(true);
                }}
                onPlaying={(e) => {
                  if (e.currentTarget.videoWidth > 0) setHasDecodedVideoFrame(true);
                }}
                className={`w-full h-full object-contain ${showLiveVideoElement ? 'block' : 'hidden'}`}
              />

              {/* Synced Live Slide Preview Fallback (shown seamlessly while WebRTC connects or if blocked) */}
              {!showLiveVideoElement && (
                <div
                  data-testid="student-slide-fallback"
                  className="w-full h-full flex flex-col items-center justify-center p-2 sm:p-4 text-center relative"
                >
                  {room.stage.previewDataUrl ? (
                    <img
                      src={room.stage.previewDataUrl}
                      alt={room.stage.slideTitle}
                      className="max-w-full max-h-full object-contain rounded-xl"
                    />
                  ) : (
                    <div className="space-y-2 max-w-sm">
                      <Radio className="w-8 h-8 text-[var(--accent-brand)] mx-auto animate-pulse" />
                      <p className="font-display text-base font-bold text-white">
                        {room.stage.slideTitle}
                      </p>
                      <p className="text-xs text-zinc-400">
                        Connecting live video feed from {room.settings.hostName}…
                      </p>
                    </div>
                  )}
                  <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-black/75 backdrop-blur-md text-[10px] font-mono text-zinc-200 border border-white/10 inline-flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full led-emerald" />
                    <span>Live Slide Sync</span>
                  </span>
                </div>
              )}

              {/* Floating Live Reactions */}
              {student.recentReactions.length > 0 && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute bottom-14 right-4 flex flex-col items-end gap-1 z-20"
                >
                  {student.recentReactions.slice(-4).map((rx) => (
                    <span
                      key={rx.id}
                      className="px-2.5 py-1 rounded-full bg-black/65 backdrop-blur-md text-xs text-white inline-flex items-center gap-1.5 border border-white/10"
                    >
                      <span className="text-base leading-none">{rx.emoji}</span>
                      <span className="text-[10px] text-zinc-300">{rx.senderName}</span>
                    </span>
                  ))}
                </div>
              )}

              {/* Tap-to-Unmute Recovery Pill */}
              {needsTapToUnmute && showLiveVideoElement && (
                <button
                  type="button"
                  onClick={() => {
                    setMuted(false);
                    setNeedsTapToUnmute(false);
                    if (videoRef.current) {
                      videoRef.current.muted = false;
                      void videoRef.current.play().catch(() => {});
                    }
                  }}
                  className="absolute top-3 left-1/2 -translate-x-1/2 z-20 h-9 px-4 rounded-full bg-[var(--accent-brand)] text-white text-xs font-semibold inline-flex items-center gap-2 shadow-lg"
                >
                  <Volume2 className="w-4 h-4" />
                  <span>Tap to Unmute Audio</span>
                </button>
              )}

              {/* Reconnecting Banner */}
              {student.status === 'reconnecting' && (
                <div className="absolute top-3 left-1/2 -translate-x-1/2 z-20 px-3 py-1.5 rounded-full bg-[var(--signal-amber)] text-zinc-950 text-xs font-semibold">
                  Reconnecting to live class…
                </div>
              )}

              {/* Bottom Stage Overlay Bar */}
              <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between gap-2 z-20">
                <div className="px-3 py-1.5 rounded-xl bg-black/75 backdrop-blur-md border border-white/10 text-white text-xs flex items-center gap-2 min-w-0">
                  <span className="font-mono text-[11px] text-zinc-300 shrink-0">
                    {room.stage.sourceMode === 'screen'
                      ? 'Screen'
                      : `Slide ${room.stage.slideIndex + 1}/${Math.max(1, room.stage.slideCount)}`}
                  </span>
                  <span className="opacity-40">·</span>
                  <span className="truncate font-medium" data-testid="student-slide-title">
                    {room.stage.slideTitle}
                  </span>
                  {!room.stage.faceVisible && (
                    <span className="hidden sm:inline-flex items-center gap-1 px-1.5 py-0.2 rounded bg-white/10 text-[10px] text-zinc-300 shrink-0">
                      <EyeOff className="w-3 h-3" />
                      Slides Only
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      const next = !muted;
                      setMuted(next);
                      setNeedsTapToUnmute(false);
                      if (videoRef.current) videoRef.current.muted = next;
                    }}
                    aria-label={muted ? 'Unmute audio' : 'Mute audio'}
                    className="w-8 h-8 rounded-xl bg-black/75 hover:bg-black/90 backdrop-blur-md border border-white/10 text-white flex items-center justify-center"
                  >
                    {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                  </button>
                  {!student.webrtcConnected && (
                    <button
                      type="button"
                      onClick={student.requestFreshStream}
                      aria-label="Reconnect live video"
                      title="Reconnect live video"
                      className="w-8 h-8 rounded-xl bg-black/75 hover:bg-black/90 backdrop-blur-md border border-white/10 text-white flex items-center justify-center"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleTogglePiP()}
                    aria-label="Picture in Picture"
                    className="hidden sm:flex w-8 h-8 rounded-xl bg-black/75 hover:bg-black/90 backdrop-blur-md border border-white/10 text-white items-center justify-center"
                  >
                    <PictureInPicture2 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={handleToggleFullscreen}
                    aria-label="Toggle fullscreen"
                    className="w-8 h-8 rounded-xl bg-black/75 hover:bg-black/90 backdrop-blur-md border border-white/10 text-white flex items-center justify-center"
                  >
                    <Maximize className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            {/* Active Live Poll Card (when Tutor launches a Poll) */}
            {activePoll && (
              <div
                data-testid="student-active-poll"
                className="rounded-2xl elevated-card p-3.5 space-y-2.5 shrink-0"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <BarChart3 className="w-4 h-4 text-[var(--accent-brand)] shrink-0" />
                    <span className="text-xs font-bold text-[var(--text-primary)] truncate">
                      {activePoll.question}
                    </span>
                  </div>
                  <span className="font-mono text-[10px] text-[var(--text-muted)] shrink-0">
                    {activePoll.isOpen ? 'Tap to vote' : 'Poll closed'} · {activePoll.totalVotes}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {activePoll.options.map((opt) => {
                    const pct = getPollOptionPercent(opt.votes, activePoll.totalVotes);
                    const selected = student.myPollChoice === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={!activePoll.isOpen}
                        data-testid={`student-poll-option-${opt.id}`}
                        onClick={() => student.votePoll(opt.id)}
                        className={`relative overflow-hidden rounded-xl border px-3 py-2 text-left transition-all ${
                          selected
                            ? 'border-[var(--accent-brand)] bg-[var(--accent-brand-soft)]'
                            : 'border-[var(--border-hairline)] recessed-well hover:border-[var(--border-strong)]'
                        }`}
                      >
                        <div
                          className="absolute inset-y-0 left-0 bg-[var(--accent-brand)]/15 transition-all duration-300"
                          style={{ width: `${pct}%` }}
                        />
                        <div className="relative flex items-center justify-between gap-2 text-xs">
                          <span className="font-medium text-[var(--text-primary)] truncate">
                            {opt.label}
                          </span>
                          <span className="font-mono text-[11px] tabular-nums text-[var(--text-muted)] shrink-0">
                            {pct}% ({opt.votes})
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Co-Pilot Live Slide & Stage Controls (visible only when authorized by Tutor) */}
            {student.isCoPilot && (
              <div
                data-testid="student-copilot-bar"
                className="rounded-2xl elevated-card border border-[var(--accent-brand-border)] px-3 py-2 flex flex-wrap items-center justify-between gap-2 shrink-0"
              >
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--accent-brand)]">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Co-Pilot Stage Control</span>
                  <span className="font-mono text-[10px] text-[var(--text-muted)]">
                    Slide {room.stage.slideIndex + 1}/{Math.max(1, room.stage.slideCount)}
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    data-testid="copilot-prev-slide-btn"
                    disabled={room.stage.slideIndex <= 0}
                    onClick={() => student.sendCoPilotAction('prev-slide')}
                    className="h-8 px-2.5 rounded-xl recessed-well studio-btn text-xs font-semibold inline-flex items-center gap-1 disabled:opacity-40"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    <span>Prev</span>
                  </button>
                  <button
                    type="button"
                    data-testid="copilot-next-slide-btn"
                    disabled={room.stage.slideIndex >= Math.max(1, room.stage.slideCount) - 1}
                    onClick={() => student.sendCoPilotAction('next-slide')}
                    className="h-8 px-2.5 rounded-xl studio-btn-active text-xs font-semibold inline-flex items-center gap-1 disabled:opacity-40"
                  >
                    <span>Next Slide</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    data-testid="copilot-toggle-face-btn"
                    onClick={() => student.sendCoPilotAction('toggle-face')}
                    className="h-8 px-2.5 rounded-xl recessed-well studio-btn text-xs font-semibold inline-flex items-center gap-1"
                  >
                    {room.stage.faceVisible ? (
                      <EyeOff className="w-3.5 h-3.5" />
                    ) : (
                      <Eye className="w-3.5 h-3.5" />
                    )}
                    <span className="hidden sm:inline">
                      {room.stage.faceVisible ? 'Slides Only' : 'Show Tutor'}
                    </span>
                  </button>
                </div>
              </div>
            )}

            {/* Student Action Strip: Raise Hand + Live Emoji Reactions */}
            <div className="rounded-2xl glass-bar px-3 py-2 flex flex-wrap items-center justify-between gap-2 shrink-0">
              <button
                type="button"
                data-testid="student-raise-hand-btn"
                onClick={student.toggleRaiseHand}
                className={`h-9 px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-2 transition-all ${
                  student.myHandRaised
                    ? 'bg-[var(--signal-amber)] text-zinc-950 shadow-sm'
                    : 'recessed-well studio-btn text-[var(--text-primary)]'
                }`}
              >
                <Hand className="w-4 h-4" />
                <span>{student.myHandRaised ? 'Hand Raised (Tap to Lower)' : 'Raise Hand'}</span>
              </button>

              <div className="flex items-center gap-1" role="group" aria-label="Send live reaction">
                {ALLOWED_CLASSROOM_REACTIONS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => student.sendReaction(emoji)}
                    aria-label={`React with ${emoji}`}
                    className="w-8 h-8 rounded-lg recessed-well studio-btn text-base flex items-center justify-center hover:scale-110 transition-transform"
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            </div>
          </section>

          {/* RIGHT / BOTTOM: INTERACTIVE CHAT, Q&A & SHARED SLIDE NOTES */}
          <aside className="w-full lg:w-[340px] min-h-[290px] lg:min-h-0 lg:h-auto rounded-2xl elevated-card flex flex-col overflow-hidden shrink-0">
            <div className="p-2 border-b border-[var(--border-hairline)] shrink-0">
              <div className="grid grid-cols-2 p-1 rounded-xl recessed-well gap-1">
                <button
                  type="button"
                  onClick={() => setSideTab('chat')}
                  className={`h-7 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 ${
                    sideTab === 'chat'
                      ? 'studio-btn-active'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>Chat &amp; Q&amp;A</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSideTab('notes')}
                  className={`h-7 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 ${
                    sideTab === 'notes'
                      ? 'studio-btn-active'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Slide Notes</span>
                </button>
              </div>
            </div>

            {sideTab === 'chat' ? (
              <div className="flex-1 min-h-0 flex flex-col p-3 gap-2">
                <div
                  data-testid="student-chat-list"
                  className="flex-1 min-h-0 overflow-y-auto space-y-2 pr-1"
                >
                  {room.messages.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center text-center text-[var(--text-muted)] px-4">
                      <MessageSquare className="w-5 h-5 opacity-40 mb-1.5" />
                      <p className="text-xs">Say hello or ask the instructor a question.</p>
                    </div>
                  ) : (
                    room.messages.map((msg) => (
                      <div
                        key={msg.id}
                        className={`p-2.5 rounded-xl border text-xs space-y-1 ${
                          msg.isQuestion
                            ? msg.answered
                              ? 'bg-[var(--signal-emerald-soft)] border-emerald-500/35'
                              : 'bg-[var(--signal-amber-soft)] border-amber-500/40'
                            : 'recessed-well border-[var(--border-hairline)]'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-semibold text-[var(--text-primary)]">
                            {msg.senderName}
                          </span>
                          {msg.senderRole === 'host' && (
                            <span className="px-1.5 rounded bg-[var(--accent-brand-soft)] text-[var(--accent-brand)] text-[9px] font-bold uppercase">
                              Tutor
                            </span>
                          )}
                          {msg.isQuestion && (
                            <span
                              className={`px-1.5 rounded text-[9px] font-bold uppercase inline-flex items-center gap-0.5 ${
                                msg.answered
                                  ? 'bg-[var(--signal-emerald-soft)] text-[var(--signal-emerald)]'
                                  : 'bg-[var(--signal-amber-soft)] text-[var(--signal-amber)]'
                              }`}
                            >
                              {msg.answered && <CheckCircle2 className="w-2.5 h-2.5" />}
                              {msg.answered ? 'Answered' : 'Question'}
                            </span>
                          )}
                        </div>
                        <p className="text-[var(--text-primary)] leading-snug break-words">
                          {msg.text}
                        </p>
                      </div>
                    ))
                  )}
                </div>

                {room.settings.chatEnabled ? (
                  <form onSubmit={handleSendChat} className="space-y-1.5 shrink-0">
                    <div className="flex items-center justify-between">
                      <button
                        type="button"
                        data-testid="student-question-toggle-btn"
                        onClick={() => setAskAsQuestion((v) => !v)}
                        className={`h-6 px-2 rounded-md text-[10px] font-semibold inline-flex items-center gap-1 transition-colors ${
                          askAsQuestion
                            ? 'bg-[var(--signal-amber)] text-zinc-950'
                            : 'recessed-well text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        <HelpCircle className="w-3 h-3" />
                        <span>{askAsQuestion ? 'Asking as Question' : 'Mark as Question'}</span>
                      </button>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        data-testid="student-chat-input"
                        value={chatText}
                        onChange={(e) => setChatText(e.target.value)}
                        placeholder={askAsQuestion ? 'Type your question…' : 'Message class…'}
                        className="flex-1 h-9 px-3 rounded-xl recessed-well text-xs text-[var(--text-primary)] focus:outline-none focus:ring-1 focus:ring-[var(--accent-brand)]"
                      />
                      <button
                        type="submit"
                        data-testid="student-chat-send-btn"
                        disabled={!chatText.trim()}
                        aria-label="Send message"
                        className="h-9 w-9 rounded-xl studio-btn-active flex items-center justify-center shrink-0 disabled:opacity-40"
                      >
                        <Send className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="p-2.5 rounded-xl recessed-well text-center text-[11px] text-[var(--text-muted)]">
                    Chat is paused by the instructor.
                  </div>
                )}
              </div>
            ) : (
              /* SHARED SLIDE NOTES TAB */
              <div className="flex-1 min-h-0 flex flex-col p-3 gap-3">
                <div className="flex-1 min-h-0 overflow-y-auto space-y-2">
                  <div className="text-[11px] font-semibold text-[var(--text-muted)]">
                    Slide {room.stage.slideIndex + 1}: {room.stage.slideTitle}
                  </div>
                  {room.settings.shareNotes ? (
                    <div className="p-3 rounded-xl recessed-well text-xs leading-relaxed text-[var(--text-primary)] whitespace-pre-wrap">
                      {room.stage.slideNotes.trim() ||
                        'No notes written for this slide yet.'}
                    </div>
                  ) : (
                    <div className="p-4 rounded-xl recessed-well text-center text-xs text-[var(--text-muted)]">
                      The instructor hasn’t shared speaker notes for this session yet.
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={handleDownloadHandout}
                  className="h-9 px-3 rounded-xl studio-btn-active text-xs font-semibold inline-flex items-center justify-center gap-1.5 shrink-0"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download Class Notes (.txt)</span>
                </button>
              </div>
            )}
          </aside>
        </main>
      )}
    </div>
  );
};
