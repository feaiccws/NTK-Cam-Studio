import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  BarChart3,
  Check,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  FileText,
  Hand,
  HelpCircle,
  Lock,
  MessageSquare,
  Plus,
  QrCode,
  Radio,
  Send,
  Share2,
  Sparkles,
  Unlock,
  Users,
  X,
} from 'lucide-react';
import type { UseLiveClassroomHostReturn } from '../hooks/useLiveClassroomHost';
import {
  getPollOptionPercent,
  POLL_PRESETS,
} from '../utils/liveClassroom';

type BroadcastTab = 'chat' | 'people' | 'polls';

interface LiveBroadcastPanelProps {
  open: boolean;
  onClose: () => void;
  classroom: UseLiveClassroomHostReturn;
  projectTitle: string;
  defaultHostName: string;
  faceVisible: boolean;
  onToggleFaceVisible: () => void;
}

function formatDuration(totalSec: number): string {
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const mm = String(mins).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');
  return hrs > 0 ? `${hrs}:${mm}:${ss}` : `${mm}:${ss}`;
}

export const LiveBroadcastPanel: React.FC<LiveBroadcastPanelProps> = ({
  open,
  onClose,
  classroom,
  projectTitle,
  defaultHostName,
  faceVisible,
  onToggleFaceVisible,
}) => {
  const [activeTab, setActiveTab] = useState<BroadcastTab>('chat');
  const [inviteOpen, setInviteOpen] = useState(true);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<'link' | 'code' | null>(null);

  // Pre-live form state
  const [sessionTitle, setSessionTitle] = useState(projectTitle || 'Live Tutoring Session');
  const [hostName, setHostName] = useState(defaultHostName || 'Instructor');
  const [initialShareNotes, setInitialShareNotes] = useState(true);

  // Chat state
  const [chatText, setChatText] = useState('');
  const [questionsOnly, setQuestionsOnly] = useState(false);

  // Custom poll form state
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptions, setPollOptions] = useState<string[]>(['Yes, clear', 'Need an example']);

  useEffect(() => {
    if (!classroom.isLive && projectTitle) {
      setSessionTitle(projectTitle);
    }
  }, [classroom.isLive, projectTitle]);

  useEffect(() => {
    if (!classroom.joinUrl) {
      setQrDataUrl(null);
      return;
    }
    let active = true;
    void QRCode.toDataURL(classroom.joinUrl, {
      width: 220,
      margin: 2,
      color: { dark: '#111318', light: '#FFFFFF' },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl(null);
      });
    return () => {
      active = false;
    };
  }, [classroom.joinUrl]);

  if (!open) return null;

  const room = classroom.roomState;
  const raisedHands = room?.raisedHands ?? [];
  const participants = room?.participants ?? [];
  const messages = room?.messages ?? [];
  const visibleMessages = questionsOnly ? messages.filter((m) => m.isQuestion) : messages;
  const unansweredCount = messages.filter((m) => m.isQuestion && !m.answered).length;
  const activePoll = room?.activePoll ?? null;

  const copyValue = async (text: string, key: 'link' | 'code') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 2000);
    } catch {
      // Fallback ignored in restricted environments
    }
  };

  const handleWebShare = async () => {
    if (!classroom.joinUrl || !classroom.code) return;
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `${room?.settings.title ?? sessionTitle} — Live Class`,
          text: `Join my live tutoring session on NTK Cam Studio (Room ${classroom.code}) — no login required!`,
          url: classroom.joinUrl,
        });
        return;
      } catch {
        // User cancelled or share unsupported; fallback to copy
      }
    }
    void copyValue(classroom.joinUrl, 'link');
  };

  const handleSubmitChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatText.trim()) return;
    classroom.sendChat(chatText);
    setChatText('');
  };

  const handleCreateCustomPoll = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = pollOptions.map((o) => o.trim()).filter(Boolean);
    if (!pollQuestion.trim() || cleaned.length < 2) return;
    classroom.createPoll(pollQuestion.trim(), cleaned);
    setPollQuestion('');
    setPollOptions(['Yes, clear', 'Need an example']);
  };

  return (
    <aside
      role="dialog"
      aria-label="Live Classroom Broadcast Controls"
      data-testid="live-broadcast-panel"
      className="fixed top-[108px] sm:top-[104px] right-3 bottom-[78px] w-[min(368px,calc(100vw-24px))] lg:static lg:top-auto lg:right-auto lg:bottom-auto lg:w-[356px] lg:h-full z-30 lg:z-20 rounded-2xl elevated-card flex flex-col overflow-hidden shrink-0"
    >
      {/* Header */}
      <div className="px-3.5 py-2.5 border-b border-[var(--border-hairline)] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          {classroom.isLive ? (
            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-[#FF3B30]/18 border border-[#FF3B30]/45 text-[var(--signal-rec)] font-mono text-[10px] font-bold tracking-wider uppercase shrink-0">
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--signal-rec)] pulse-led" />
              ON AIR
            </span>
          ) : (
            <span className="w-7 h-7 rounded-lg bg-[var(--accent-brand-soft)] text-[var(--accent-brand)] flex items-center justify-center shrink-0">
              <Radio className="w-4 h-4" />
            </span>
          )}
          <div className="min-w-0">
            <h2 className="font-display text-xs sm:text-sm font-bold text-[var(--text-primary)] truncate">
              Live Classroom
            </h2>
            {classroom.isLive && classroom.code && (
              <div className="flex items-center gap-1.5 text-[11px] font-mono tabular-nums text-[var(--text-muted)]">
                <span data-testid="live-room-code" className="text-[var(--text-primary)] font-semibold">
                  {classroom.code}
                </span>
                <span>·</span>
                <span>{formatDuration(classroom.elapsedSec)}</span>
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {classroom.isLive && (
            <>
              <span
                data-testid="live-viewer-count"
                className="h-7 px-2 rounded-lg recessed-well font-mono text-[11px] font-semibold tabular-nums inline-flex items-center gap-1 text-[var(--text-primary)]"
                title="Connected live students"
              >
                <Users className="w-3 h-3 text-[var(--signal-emerald)]" />
                {room?.viewerCount ?? 0}
              </span>
              <button
                type="button"
                data-testid="end-live-broadcast-btn"
                onClick={classroom.endBroadcast}
                className="h-7 px-2.5 rounded-lg bg-[#FF3B30]/15 hover:bg-[var(--signal-rec)] text-[var(--signal-rec)] hover:text-white border border-[#FF3B30]/35 text-[11px] font-semibold transition-colors"
              >
                End
              </button>
            </>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Live Classroom panel"
            className="w-7 h-7 rounded-lg studio-btn flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Error Banner */}
      {classroom.error && (
        <div className="mx-3 mt-2 px-3 py-2 rounded-xl bg-[var(--signal-amber-soft)] border border-amber-500/35 text-xs text-[var(--text-primary)] flex items-center justify-between gap-2">
          <span>{classroom.error}</span>
          <button
            type="button"
            onClick={classroom.clearError}
            aria-label="Dismiss live error"
            className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* PRE-LIVE SETUP STATE */}
      {!classroom.isLive ? (
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          <div className="rounded-xl recessed-well p-3.5 space-y-1.5">
            <p className="text-xs font-semibold text-[var(--text-primary)]">
              Instant Live Tutoring — Zero Login for Students
            </p>
            <p className="text-[11px] leading-relaxed text-[var(--text-muted)]">
              Stream your live stage (slides, annotations, and optional webcam) directly to students
              on phone or desktop via a single link or QR code.
            </p>
          </div>

          <div className="space-y-3">
            <label className="block space-y-1">
              <span className="text-[11px] font-semibold text-[var(--text-muted)]">
                Class Title
              </span>
              <input
                type="text"
                value={sessionTitle}
                onChange={(e) => setSessionTitle(e.target.value)}
                maxLength={72}
                placeholder="e.g., Algebra 101 — Quadratic Equations"
                className="w-full h-9 px-3 rounded-xl recessed-well text-xs text-[var(--text-primary)] focus:outline-none focus:ring-1 focus:ring-[var(--accent-brand)]"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-[11px] font-semibold text-[var(--text-muted)]">
                Instructor Name
              </span>
              <input
                type="text"
                value={hostName}
                onChange={(e) => setHostName(e.target.value)}
                maxLength={40}
                placeholder="e.g., Prof. Alex"
                className="w-full h-9 px-3 rounded-xl recessed-well text-xs text-[var(--text-primary)] focus:outline-none focus:ring-1 focus:ring-[var(--accent-brand)]"
              />
            </label>

            {/* Quick Face Visibility & Shared Notes toggles */}
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={onToggleFaceVisible}
                className={`p-2.5 rounded-xl border text-left transition-colors ${
                  faceVisible
                    ? 'studio-pill-active'
                    : 'recessed-well studio-btn text-[var(--text-primary)]'
                }`}
              >
                <div className="flex items-center gap-1.5 text-xs font-semibold">
                  {faceVisible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                  <span>{faceVisible ? 'Face Shown' : 'Slides Only'}</span>
                </div>
                <p className="text-[10px] text-[var(--text-muted)] mt-0.5">
                  {faceVisible ? 'Camera + Slides' : 'Camera hidden'}
                </p>
              </button>

              <button
                type="button"
                onClick={() => setInitialShareNotes((v) => !v)}
                className={`p-2.5 rounded-xl border text-left transition-colors ${
                  initialShareNotes
                    ? 'studio-pill-active'
                    : 'recessed-well studio-btn text-[var(--text-primary)]'
                }`}
              >
                <div className="flex items-center gap-1.5 text-xs font-semibold">
                  <FileText className="w-3.5 h-3.5" />
                  <span>{initialShareNotes ? 'Notes Shared' : 'Notes Private'}</span>
                </div>
                <p className="text-[10px] text-[var(--text-muted)] mt-0.5">
                  {initialShareNotes ? 'Students can download' : 'Tutor only'}
                </p>
              </button>
            </div>
          </div>

          <button
            type="button"
            data-testid="start-live-broadcast-btn"
            disabled={classroom.status === 'connecting'}
            onClick={() => {
              setInviteOpen(true);
              classroom.goLive({
                title: sessionTitle,
                hostName,
                shareNotes: initialShareNotes,
              });
            }}
            className="w-full h-11 rounded-xl record-hero font-semibold text-xs inline-flex items-center justify-center gap-2 disabled:opacity-60"
          >
            <Radio className="w-4 h-4" />
            <span>
              {classroom.status === 'connecting' ? 'Starting Live Classroom…' : 'Go Live Now'}
            </span>
          </button>
        </div>
      ) : (
        /* LIVE BROADCAST CONTROLS */
        <div className="flex-1 min-h-0 flex flex-col">
          {/* Quick Hardware Controls Row (Single clean row) */}
          <div className="px-3 py-2 border-b border-[var(--border-hairline)] grid grid-cols-4 gap-1.5 shrink-0">
            <button
              type="button"
              data-testid="toggle-invite-card-btn"
              onClick={() => setInviteOpen((v) => !v)}
              className={`h-7 px-2 rounded-lg text-[10.5px] font-semibold inline-flex items-center justify-center gap-1 transition-colors whitespace-nowrap ${
                inviteOpen ? 'studio-btn-active' : 'recessed-well studio-btn'
              }`}
            >
              <QrCode className="w-3 h-3 shrink-0" />
              <span>QR Link</span>
            </button>

            <button
              type="button"
              data-testid="live-face-toggle-btn"
              onClick={onToggleFaceVisible}
              title="Toggle showing your face vs. slides only"
              className={`h-7 px-2 rounded-lg text-[10.5px] font-semibold inline-flex items-center justify-center gap-1 transition-colors whitespace-nowrap ${
                faceVisible
                  ? 'recessed-well studio-btn text-[var(--text-primary)]'
                  : 'bg-[var(--signal-amber-soft)] text-[var(--signal-amber)] border border-amber-500/40'
              }`}
            >
              {faceVisible ? <Eye className="w-3 h-3 shrink-0" /> : <EyeOff className="w-3 h-3 shrink-0" />}
              <span>{faceVisible ? 'Face On' : 'No Face'}</span>
            </button>

            <button
              type="button"
              data-testid="live-share-notes-btn"
              onClick={() =>
                classroom.updateSettings({ shareNotes: !(room?.settings.shareNotes ?? false) })
              }
              title="Share current slide notes with students"
              className={`h-7 px-2 rounded-lg text-[10.5px] font-semibold inline-flex items-center justify-center gap-1 transition-colors whitespace-nowrap ${
                room?.settings.shareNotes
                  ? 'bg-[var(--signal-emerald-soft)] text-[var(--signal-emerald)] border border-emerald-500/35'
                  : 'recessed-well studio-btn text-[var(--text-muted)]'
              }`}
            >
              <FileText className="w-3 h-3 shrink-0" />
              <span>Notes</span>
            </button>

            <button
              type="button"
              data-testid="live-lock-room-btn"
              onClick={() =>
                classroom.updateSettings({ locked: !(room?.settings.locked ?? false) })
              }
              title={room?.settings.locked ? 'Unlock classroom' : 'Lock classroom to new students'}
              className={`h-7 px-2 rounded-lg text-[10.5px] font-semibold inline-flex items-center justify-center gap-1 transition-colors whitespace-nowrap ${
                room?.settings.locked
                  ? 'bg-[var(--signal-amber-soft)] text-[var(--signal-amber)] border border-amber-500/40'
                  : 'recessed-well studio-btn text-[var(--text-muted)]'
              }`}
            >
              {room?.settings.locked ? (
                <Lock className="w-3 h-3 shrink-0" />
              ) : (
                <Unlock className="w-3 h-3 shrink-0" />
              )}
              <span>{room?.settings.locked ? 'Locked' : 'Open'}</span>
            </button>
          </div>

          {/* Collapsible Invite & QR Card */}
          {inviteOpen && classroom.code && (
            <div
              data-testid="live-invite-card"
              className="mx-3 mt-2.5 p-3 rounded-xl recessed-well border border-[var(--border-hairline)] space-y-2.5 shrink-0"
            >
              <div className="flex items-center gap-3">
                {qrDataUrl ? (
                  <img
                    src={qrDataUrl}
                    alt={`QR code to join room ${classroom.code}`}
                    className="w-20 h-20 rounded-lg bg-white p-1 shrink-0 border border-black/10"
                  />
                ) : (
                  <div className="w-20 h-20 rounded-lg bg-[var(--bg-elevated)] flex items-center justify-center shrink-0">
                    <QrCode className="w-8 h-8 text-[var(--text-muted)]" />
                  </div>
                )}

                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      Student Room Code
                    </span>
                    <span className="text-[10px] text-[var(--signal-emerald)] font-semibold">
                      No login needed
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono text-lg font-bold tracking-wider text-[var(--text-primary)]">
                      {classroom.code}
                    </span>
                    <button
                      type="button"
                      onClick={() => void copyValue(classroom.code ?? '', 'code')}
                      aria-label="Copy room code"
                      className="h-6 px-2 rounded-md studio-btn text-[10px] font-medium inline-flex items-center gap-1"
                    >
                      {copiedKey === 'code' ? (
                        <Check className="w-3 h-3 text-[var(--signal-emerald)]" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                      <span>{copiedKey === 'code' ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                  <p className="text-[10px] text-[var(--text-muted)] leading-snug">
                    Students scan this QR on mobile or open the link below.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  readOnly
                  aria-label="Student join link"
                  data-testid="live-join-url-input"
                  value={classroom.joinUrl}
                  className="flex-1 min-w-0 h-8 px-2.5 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-hairline)] font-mono text-[10px] text-[var(--text-muted)] truncate focus:outline-none"
                />
                <button
                  type="button"
                  data-testid="copy-join-link-btn"
                  onClick={() => void copyValue(classroom.joinUrl, 'link')}
                  className="h-8 px-2.5 rounded-lg studio-btn-active text-[11px] font-semibold inline-flex items-center gap-1 shrink-0"
                >
                  {copiedKey === 'link' ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedKey === 'link' ? 'Copied' : 'Copy Link'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleWebShare()}
                  aria-label="Share classroom link"
                  title="Share link"
                  className="h-8 w-8 rounded-lg studio-btn flex items-center justify-center shrink-0"
                >
                  <Share2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* Live Panel Tabs */}
          <div className="px-3 pt-2.5 shrink-0">
            <div className="grid grid-cols-3 p-1 rounded-xl recessed-well gap-1">
              <button
                type="button"
                data-testid="live-tab-chat"
                onClick={() => setActiveTab('chat')}
                className={`h-7 rounded-lg text-[11px] font-semibold inline-flex items-center justify-center gap-1 transition-colors ${
                  activeTab === 'chat'
                    ? 'studio-btn-active'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                <MessageSquare className="w-3 h-3" />
                <span>Q&amp;A</span>
                {unansweredCount > 0 && (
                  <span className="px-1.5 rounded-full bg-[var(--signal-amber)] text-zinc-950 font-mono text-[9px] font-bold">
                    {unansweredCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                data-testid="live-tab-people"
                onClick={() => setActiveTab('people')}
                className={`h-7 rounded-lg text-[11px] font-semibold inline-flex items-center justify-center gap-1 transition-colors ${
                  activeTab === 'people'
                    ? 'studio-btn-active'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Hand className="w-3 h-3" />
                <span>Hands</span>
                {raisedHands.length > 0 && (
                  <span
                    data-testid="raised-hands-badge"
                    className="px-1.5 rounded-full bg-[var(--signal-amber)] text-zinc-950 font-mono text-[9px] font-bold"
                  >
                    {raisedHands.length}
                  </span>
                )}
              </button>

              <button
                type="button"
                data-testid="live-tab-polls"
                onClick={() => setActiveTab('polls')}
                className={`h-7 rounded-lg text-[11px] font-semibold inline-flex items-center justify-center gap-1 transition-colors ${
                  activeTab === 'polls'
                    ? 'studio-btn-active'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                <BarChart3 className="w-3 h-3" />
                <span>Polls</span>
                {activePoll?.isOpen && (
                  <span className="w-1.5 h-1.5 rounded-full led-emerald" />
                )}
              </button>
            </div>
          </div>

          {/* TAB 1: CHAT & Q&A */}
          {activeTab === 'chat' && (
            <div className="flex-1 min-h-0 flex flex-col p-3 gap-2">
              <div className="flex items-center justify-between text-[11px]">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setQuestionsOnly(false)}
                    className={`px-2 py-0.5 rounded-md font-medium ${
                      !questionsOnly
                        ? 'bg-[var(--accent-brand-soft)] text-[var(--accent-brand)]'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    All ({messages.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setQuestionsOnly(true)}
                    className={`px-2 py-0.5 rounded-md font-medium inline-flex items-center gap-1 ${
                      questionsOnly
                        ? 'bg-[var(--signal-amber-soft)] text-[var(--signal-amber)]'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <HelpCircle className="w-3 h-3" />
                    <span>Questions ({messages.filter((m) => m.isQuestion).length})</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    classroom.updateSettings({ chatEnabled: !(room?.settings.chatEnabled ?? true) })
                  }
                  className="text-[10px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                >
                  {room?.settings.chatEnabled ? 'Mute Chat' : 'Unmute Chat'}
                </button>
              </div>

              <div
                data-testid="host-chat-list"
                className="flex-1 min-h-0 overflow-y-auto space-y-2 pr-1"
              >
                {visibleMessages.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-center py-8 px-4 text-[var(--text-muted)]">
                    <MessageSquare className="w-6 h-6 opacity-40 mb-2" />
                    <p className="text-xs font-medium text-[var(--text-primary)]">
                      No messages yet
                    </p>
                    <p className="text-[11px] mt-0.5">
                      Student questions and live chat will appear here in real time.
                    </p>
                  </div>
                ) : (
                  visibleMessages.map((msg) => (
                    <div
                      key={msg.id}
                      data-testid={`chat-msg-${msg.id}`}
                      className={`p-2.5 rounded-xl border text-xs space-y-1 ${
                        msg.isQuestion
                          ? msg.answered
                            ? 'bg-[var(--signal-emerald-soft)] border-emerald-500/35'
                            : 'bg-[var(--signal-amber-soft)] border-amber-500/40'
                          : 'recessed-well border-[var(--border-hairline)]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="font-semibold text-[var(--text-primary)] truncate">
                            {msg.senderName}
                          </span>
                          {msg.senderRole === 'host' && (
                            <span className="px-1.5 py-0.2 rounded bg-[var(--accent-brand-soft)] text-[var(--accent-brand)] text-[9px] font-bold uppercase">
                              Tutor
                            </span>
                          )}
                          {msg.isQuestion && (
                            <span
                              className={`px-1.5 py-0.2 rounded text-[9px] font-bold uppercase ${
                                msg.answered
                                  ? 'bg-[var(--signal-emerald-soft)] text-[var(--signal-emerald)]'
                                  : 'bg-[var(--signal-amber-soft)] text-[var(--signal-amber)]'
                              }`}
                            >
                              {msg.answered ? 'Answered' : 'Question'}
                            </span>
                          )}
                        </div>
                        {msg.isQuestion && (
                          <button
                            type="button"
                            onClick={() => classroom.markQuestionAnswered(msg.id, !msg.answered)}
                            className="text-[10px] font-semibold text-[var(--accent-brand)] hover:underline inline-flex items-center gap-0.5 shrink-0"
                          >
                            <CheckCircle2 className="w-3 h-3" />
                            <span>{msg.answered ? 'Reopen' : 'Mark Answered'}</span>
                          </button>
                        )}
                      </div>
                      <p className="text-[var(--text-primary)] leading-snug break-words">
                        {msg.text}
                      </p>
                    </div>
                  ))
                )}
              </div>

              <form onSubmit={handleSubmitChat} className="flex items-center gap-1.5 shrink-0">
                <input
                  type="text"
                  value={chatText}
                  onChange={(e) => setChatText(e.target.value)}
                  placeholder="Reply to class…"
                  aria-label="Send message to class"
                  className="flex-1 h-9 px-3 rounded-xl recessed-well text-xs text-[var(--text-primary)] focus:outline-none focus:ring-1 focus:ring-[var(--accent-brand)]"
                />
                <button
                  type="submit"
                  disabled={!chatText.trim()}
                  aria-label="Send message"
                  className="h-9 w-9 rounded-xl studio-btn-active flex items-center justify-center shrink-0 disabled:opacity-40"
                >
                  <Send className="w-3.5 h-3.5" />
                </button>
              </form>
            </div>
          )}

          {/* TAB 2: RAISED HANDS & VIEWER ROSTER */}
          {activeTab === 'people' && (
            <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-3">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Raised Hands Queue ({raisedHands.length})
                  </span>
                  {raisedHands.length > 0 && (
                    <button
                      type="button"
                      onClick={classroom.clearAllHands}
                      className="text-[10px] font-medium text-[var(--accent-brand)] hover:underline"
                    >
                      Lower All
                    </button>
                  )}
                </div>

                {raisedHands.length === 0 ? (
                  <div className="p-3 rounded-xl recessed-well text-center text-[11px] text-[var(--text-muted)]">
                    No raised hands right now.
                  </div>
                ) : (
                  <div className="space-y-1.5" data-testid="host-raised-hands-list">
                    {raisedHands.map((student, idx) => (
                      <div
                        key={student.clientId}
                        className="px-3 py-2 rounded-xl bg-[var(--signal-amber-soft)] border border-amber-500/40 flex items-center justify-between gap-2"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-mono text-[10px] font-bold text-[var(--signal-amber)]">
                            #{idx + 1}
                          </span>
                          <Hand className="w-3.5 h-3.5 text-[var(--signal-amber)] shrink-0" />
                          <span className="text-xs font-semibold text-[var(--text-primary)] truncate">
                            {student.name}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => classroom.lowerStudentHand(student.clientId)}
                          className="h-6 px-2 rounded-lg bg-[var(--bg-elevated)] text-[10px] font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)] shrink-0"
                        >
                          Lower Hand
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-2 pt-2 border-t border-[var(--border-hairline)]">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Connected Students ({participants.length})
                  </span>
                  <span className="font-mono text-[10px] text-[var(--text-muted)]">
                    {classroom.connectedPeersCount} WebRTC
                  </span>
                </div>

                {participants.length === 0 ? (
                  <div className="p-4 rounded-xl recessed-well text-center text-[11px] text-[var(--text-muted)]">
                    Waiting for students to join via code{' '}
                    <span className="font-mono font-semibold text-[var(--text-primary)]">
                      {classroom.code}
                    </span>
                    .
                  </div>
                ) : (
                  <div className="space-y-1.5" data-testid="host-participants-list">
                    {participants.map((p) => (
                      <div
                        key={p.clientId}
                        className="px-3 py-2 rounded-xl recessed-well flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="w-2 h-2 rounded-full led-emerald shrink-0" />
                          <span className="font-medium text-[var(--text-primary)] truncate">
                            {p.name}
                          </span>
                          {p.isCoPilot && (
                            <span className="px-1.5 py-0.5 rounded bg-[var(--accent-brand-soft)] text-[var(--accent-brand)] font-mono text-[9px] font-bold uppercase shrink-0">
                              Co-Pilot
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {p.handRaised && (
                            <span className="text-[10px] text-[var(--signal-amber)] font-semibold">
                              Hand Up
                            </span>
                          )}
                          <button
                            type="button"
                            data-testid={`copilot-toggle-${p.clientId}`}
                            onClick={() => classroom.setStudentCoPilot(p.clientId, !p.isCoPilot)}
                            title={
                              p.isCoPilot
                                ? 'Revoke Co-Pilot slide control'
                                : 'Grant Co-Pilot slide & framing control'
                            }
                            className={`h-6 px-2 rounded-lg text-[10px] font-semibold inline-flex items-center gap-1 transition-colors ${
                              p.isCoPilot
                                ? 'studio-btn-active'
                                : 'bg-[var(--bg-elevated)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                            }`}
                          >
                            <Sparkles className="w-2.5 h-2.5" />
                            <span>{p.isCoPilot ? 'Co-Pilot' : 'Make Co-Pilot'}</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: LIVE POLLS */}
          {activeTab === 'polls' && (
            <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-3">
              {/* Active Poll Results */}
              {activePoll && (
                <div
                  data-testid="host-active-poll"
                  className="p-3 rounded-xl recessed-well border border-[var(--accent-brand-border)] space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span
                        className={`inline-block px-1.5 py-0.2 rounded text-[9px] font-bold uppercase mb-1 ${
                          activePoll.isOpen
                            ? 'bg-[var(--signal-emerald-soft)] text-[var(--signal-emerald)]'
                            : 'bg-[var(--bg-hover)] text-[var(--text-muted)]'
                        }`}
                      >
                        {activePoll.isOpen ? 'Live Poll' : 'Closed'}
                      </span>
                      <p className="text-xs font-semibold text-[var(--text-primary)]">
                        {activePoll.question}
                      </p>
                    </div>
                    <span className="font-mono text-[10px] text-[var(--text-muted)] shrink-0">
                      {activePoll.totalVotes} vote{activePoll.totalVotes === 1 ? '' : 's'}
                    </span>
                  </div>

                  <div className="space-y-1.5">
                    {activePoll.options.map((opt) => {
                      const pct = getPollOptionPercent(opt.votes, activePoll.totalVotes);
                      return (
                        <div key={opt.id} className="space-y-0.5">
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="text-[var(--text-primary)]">{opt.label}</span>
                            <span className="font-mono tabular-nums text-[var(--text-muted)]">
                              {pct}% ({opt.votes})
                            </span>
                          </div>
                          <div className="h-2 rounded-full bg-[var(--bg-elevated)] overflow-hidden">
                            <div
                              className="h-full rounded-full bg-[var(--accent-brand)] transition-all duration-300"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    {activePoll.isOpen && (
                      <button
                        type="button"
                        onClick={classroom.closePoll}
                        className="h-7 px-2.5 rounded-lg studio-btn text-[11px] font-semibold"
                      >
                        Close Voting
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={classroom.clearPoll}
                      className="h-7 px-2.5 rounded-lg studio-btn text-[11px] text-[var(--text-muted)]"
                    >
                      Dismiss
                    </button>
                  </div>
                </div>
              )}

              {/* 1-Click Tutoring Presets */}
              <div className="space-y-1.5">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  1-Click Quick Check-In
                </span>
                <div className="grid grid-cols-1 gap-1.5">
                  {POLL_PRESETS.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      data-testid={`poll-preset-${preset.label.toLowerCase().replace(/\s+/g, '-')}`}
                      onClick={() => classroom.createPoll(preset.question, preset.options)}
                      className="p-2.5 rounded-xl recessed-well studio-btn text-left space-y-0.5"
                    >
                      <div className="text-xs font-semibold text-[var(--text-primary)]">
                        {preset.label}
                      </div>
                      <div className="text-[10px] text-[var(--text-muted)] truncate">
                        {preset.question}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Custom Poll Form */}
              <form
                onSubmit={handleCreateCustomPoll}
                className="space-y-2 pt-2 border-t border-[var(--border-hairline)]"
              >
                <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Custom Poll
                </span>
                <input
                  type="text"
                  value={pollQuestion}
                  onChange={(e) => setPollQuestion(e.target.value)}
                  placeholder="Ask your students a question…"
                  className="w-full h-8 px-2.5 rounded-lg recessed-well text-xs text-[var(--text-primary)] focus:outline-none focus:ring-1 focus:ring-[var(--accent-brand)]"
                />
                <div className="space-y-1.5">
                  {pollOptions.map((opt, idx) => (
                    <input
                      key={idx}
                      type="text"
                      value={opt}
                      onChange={(e) =>
                        setPollOptions((prev) => prev.map((v, i) => (i === idx ? e.target.value : v)))
                      }
                      placeholder={`Option ${idx + 1}`}
                      className="w-full h-8 px-2.5 rounded-lg recessed-well text-xs text-[var(--text-primary)] focus:outline-none"
                    />
                  ))}
                </div>
                <div className="flex items-center justify-between gap-2">
                  {pollOptions.length < 4 && (
                    <button
                      type="button"
                      onClick={() => setPollOptions((prev) => [...prev, ''])}
                      className="h-7 px-2 rounded-lg studio-btn text-[11px] inline-flex items-center gap-1"
                    >
                      <Plus className="w-3 h-3" />
                      <span>Add Option</span>
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={!pollQuestion.trim()}
                    className="ml-auto h-8 px-3 rounded-lg studio-btn-active text-xs font-semibold disabled:opacity-40"
                  >
                    Launch Poll
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      )}
    </aside>
  );
};
