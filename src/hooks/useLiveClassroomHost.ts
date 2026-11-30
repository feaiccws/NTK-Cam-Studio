import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { RefObject } from 'react';
import type { LayoutMode } from '../types/studio';
import {
  buildClassroomJoinUrl,
  buildClassroomWsUrl,
  isValidCoPilotAction,
  markQuestionAnsweredInList,
  stampProtocolVersion,
  upsertChatMessage,
  type ClassroomConnectionStatus,
  type ClassroomPublicState,
  type ClassroomReactionEvent,
  type ClassroomStageSync,
  type CoPilotActionEvent,
} from '../utils/liveClassroom';

import { buildWebRtcIceConfig } from '../utils/platformCapabilities';

const RTC_CONFIG: RTCConfiguration = buildWebRtcIceConfig(
  typeof import.meta !== 'undefined' ? (import.meta.env as Record<string, string | undefined>) : undefined
);

export interface HostStageDescriptor {
  slideIndex: number;
  slideCount: number;
  slideTitle: string;
  slideNotes: string;
  layout: LayoutMode;
  faceVisible: boolean;
  sourceMode: 'slides' | 'screen';
}

export interface UseLiveClassroomHostOptions {
  canvasRef: RefObject<HTMLCanvasElement | null>;
  micStream: MediaStream | null;
  screenStream: MediaStream | null;
  micMuted: boolean;
  screenMuted: boolean;
  projectTitle: string;
  defaultHostName: string;
  stageDescriptor: HostStageDescriptor;
  onIncomingReaction?: (reaction: ClassroomReactionEvent) => void;
  onCoPilotAction?: (event: CoPilotActionEvent) => void;
}

export interface UseLiveClassroomHostReturn {
  status: ClassroomConnectionStatus;
  isLive: boolean;
  code: string | null;
  joinUrl: string;
  roomState: ClassroomPublicState | null;
  error: string | null;
  elapsedSec: number;
  connectedPeersCount: number;
  recentReactions: ClassroomReactionEvent[];
  goLive: (options?: { title?: string; hostName?: string; shareNotes?: boolean }) => void;
  endBroadcast: () => void;
  updateSettings: (patch: {
    title?: string;
    hostName?: string;
    locked?: boolean;
    chatEnabled?: boolean;
    shareNotes?: boolean;
  }) => void;
  sendChat: (text: string) => void;
  markQuestionAnswered: (messageId: string, answered?: boolean) => void;
  lowerStudentHand: (clientId: string) => void;
  clearAllHands: () => void;
  setStudentCoPilot: (clientId: string, isCoPilot: boolean) => void;
  createPoll: (question: string, options: string[]) => void;
  closePoll: () => void;
  clearPoll: () => void;
  sendReaction: (emoji: string) => void;
  clearError: () => void;
}

function captureCompactStagePreview(canvas: HTMLCanvasElement | null): string | null {
  if (!canvas || canvas.width === 0 || canvas.height === 0) return null;
  try {
    const maxW = 640;
    const scale = Math.min(1, maxW / canvas.width);
    const w = Math.max(160, Math.round(canvas.width * scale));
    const h = Math.max(90, Math.round(canvas.height * scale));
    const offscreen = document.createElement('canvas');
    offscreen.width = w;
    offscreen.height = h;
    const ctx = offscreen.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(canvas, 0, 0, w, h);
    const dataUrl = offscreen.toDataURL('image/jpeg', 0.62);
    return dataUrl.length <= 210_000 ? dataUrl : null;
  } catch {
    return null;
  }
}

export function useLiveClassroomHost(
  options: UseLiveClassroomHostOptions
): UseLiveClassroomHostReturn {
  const {
    canvasRef,
    micStream,
    screenStream,
    micMuted,
    screenMuted,
    projectTitle,
    defaultHostName,
    stageDescriptor,
    onIncomingReaction,
    onCoPilotAction,
  } = options;

  const [status, setStatus] = useState<ClassroomConnectionStatus>('idle');
  const [code, setCode] = useState<string | null>(null);
  const [roomState, setRoomState] = useState<ClassroomPublicState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [connectedPeersCount, setConnectedPeersCount] = useState(0);
  const [recentReactions, setRecentReactions] = useState<ClassroomReactionEvent[]>([]);

  const wsRef = useRef<WebSocket | null>(null);
  const hostTokenRef = useRef<string | null>(null);
  const codeRef = useRef<string | null>(null);
  const shouldBeLiveRef = useRef(false);
  const reconnectTimerRef = useRef<number | null>(null);
  const peerMapRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const broadcastStreamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const audioDestRef = useRef<MediaStreamAudioDestinationNode | null>(null);
  const audioSourcesRef = useRef<MediaStreamAudioSourceNode[]>([]);
  const stageDescriptorRef = useRef<HostStageDescriptor>(stageDescriptor);
  stageDescriptorRef.current = stageDescriptor;
  const onIncomingReactionRef = useRef(onIncomingReaction);
  onIncomingReactionRef.current = onIncomingReaction;
  const onCoPilotActionRef = useRef(onCoPilotAction);
  onCoPilotActionRef.current = onCoPilotAction;

  const updatePeerCount = useCallback(() => {
    let connected = 0;
    for (const pc of peerMapRef.current.values()) {
      if (pc.connectionState === 'connected' || pc.iceConnectionState === 'connected') {
        connected += 1;
      }
    }
    setConnectedPeersCount(connected);
  }, []);

  const sendWs = useCallback((payload: Record<string, unknown>) => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    try {
      ws.send(JSON.stringify(stampProtocolVersion(payload)));
    } catch {
      // Ignore send errors on closing sockets
    }
  }, []);

  const teardownAudioMix = useCallback(() => {
    for (const src of audioSourcesRef.current) {
      try {
        src.disconnect();
      } catch {
        // ignore
      }
    }
    audioSourcesRef.current = [];
  }, []);

  const rebuildAudioMix = useCallback(() => {
    const ctx = audioCtxRef.current;
    const dest = audioDestRef.current;
    if (!ctx || !dest) return;
    teardownAudioMix();

    const attachTrackStream = (stream: MediaStream | null, muted: boolean) => {
      if (!stream || muted) return;
      const audioTracks = stream.getAudioTracks().filter((t) => t.readyState === 'live');
      if (audioTracks.length === 0) return;
      try {
        const audioOnly = new MediaStream(audioTracks);
        const src = ctx.createMediaStreamSource(audioOnly);
        src.connect(dest);
        audioSourcesRef.current.push(src);
      } catch {
        // Ignore if browser cannot tap audio track
      }
    };

    attachTrackStream(micStream, micMuted);
    attachTrackStream(screenStream, screenMuted);
  }, [micMuted, micStream, screenMuted, screenStream, teardownAudioMix]);

  const ensureBroadcastStream = useCallback((): MediaStream | null => {
    if (broadcastStreamRef.current) {
      const hasLiveVideo = broadcastStreamRef.current
        .getVideoTracks()
        .some((t) => t.readyState === 'live');
      if (hasLiveVideo) return broadcastStreamRef.current;
    }

    const canvas = canvasRef.current;
    if (!canvas || typeof canvas.captureStream !== 'function') return null;

    const stream = new MediaStream();
    try {
      const videoStream = canvas.captureStream(30);
      for (const track of videoStream.getVideoTracks()) {
        stream.addTrack(track);
      }
    } catch {
      return null;
    }

    // Create a stable mixed audio destination track so toggling mic/screen mid-class works smoothly
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        const dest = ctx.createMediaStreamDestination();
        audioCtxRef.current = ctx;
        audioDestRef.current = dest;
        if (ctx.state === 'suspended') {
          void ctx.resume().catch(() => {});
        }
        for (const track of dest.stream.getAudioTracks()) {
          stream.addTrack(track);
        }
      }
    } catch {
      // Video-only broadcast fallback if AudioContext unavailable
    }

    broadcastStreamRef.current = stream;
    rebuildAudioMix();
    return stream;
  }, [canvasRef, rebuildAudioMix]);

  const closePeer = useCallback(
    (studentId: string) => {
      const pc = peerMapRef.current.get(studentId);
      if (pc) {
        try {
          pc.close();
        } catch {
          // ignore
        }
        peerMapRef.current.delete(studentId);
        updatePeerCount();
      }
    },
    [updatePeerCount]
  );

  const closeAllPeers = useCallback(() => {
    for (const pc of peerMapRef.current.values()) {
      try {
        pc.close();
      } catch {
        // ignore
      }
    }
    peerMapRef.current.clear();
    setConnectedPeersCount(0);
  }, []);

  const stopBroadcastMedia = useCallback(() => {
    teardownAudioMix();
    if (broadcastStreamRef.current) {
      for (const track of broadcastStreamRef.current.getTracks()) {
        try {
          track.stop();
        } catch {
          // ignore
        }
      }
      broadcastStreamRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
      audioDestRef.current = null;
    }
  }, [teardownAudioMix]);

  const initiatePeerOffer = useCallback(
    async (studentId: string) => {
      if (typeof RTCPeerConnection === 'undefined') return;
      closePeer(studentId);

      const stream = ensureBroadcastStream();
      if (!stream) return;

      const pc = new RTCPeerConnection(RTC_CONFIG);
      peerMapRef.current.set(studentId, pc);

      for (const track of stream.getTracks()) {
        pc.addTrack(track, stream);
      }

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          sendWs({
            type: 'webrtc:ice',
            targetId: studentId,
            candidate: event.candidate.toJSON(),
          });
        }
      };

      pc.onconnectionstatechange = () => {
        updatePeerCount();
        if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
          peerMapRef.current.delete(studentId);
          updatePeerCount();
        }
      };

      try {
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        sendWs({
          type: 'webrtc:offer',
          targetId: studentId,
          sdp: pc.localDescription,
        });
      } catch {
        closePeer(studentId);
      }
    },
    [closePeer, ensureBroadcastStream, sendWs, updatePeerCount]
  );

  // Keep mixed audio in sync when mic or screen share changes during broadcast
  useEffect(() => {
    if (status === 'live') {
      rebuildAudioMix();
    }
  }, [status, rebuildAudioMix]);

  // Live broadcast timer
  useEffect(() => {
    if (status !== 'live' || !roomState?.startedAt) {
      setElapsedSec(0);
      return;
    }
    const update = () => {
      setElapsedSec(Math.max(0, Math.floor((Date.now() - roomState.startedAt) / 1000)));
    };
    update();
    const id = window.setInterval(update, 1000);
    return () => window.clearInterval(id);
  }, [status, roomState?.startedAt]);

  // Push stage sync whenever slide, layout, face visibility, or notes change while live
  useEffect(() => {
    if (status !== 'live') return;
    const timer = window.setTimeout(() => {
      const previewDataUrl = captureCompactStagePreview(canvasRef.current);
      const payload: ClassroomStageSync = {
        ...stageDescriptor,
        previewDataUrl,
        updatedAt: Date.now(),
      };
      sendWs({ type: 'host:stage_sync', stage: payload });
    }, 120);
    return () => window.clearTimeout(timer);
  }, [
    status,
    canvasRef,
    sendWs,
    stageDescriptor.slideIndex,
    stageDescriptor.slideCount,
    stageDescriptor.slideTitle,
    stageDescriptor.slideNotes,
    stageDescriptor.layout,
    stageDescriptor.faceVisible,
    stageDescriptor.sourceMode,
  ]);

  // Periodic lightweight preview refresh while live (supports live ink/webcam fallback if WebRTC is blocked)
  useEffect(() => {
    if (status !== 'live') return;
    const id = window.setInterval(() => {
      const previewDataUrl = captureCompactStagePreview(canvasRef.current);
      if (!previewDataUrl) return;
      sendWs({
        type: 'host:stage_sync',
        stage: {
          ...stageDescriptorRef.current,
          previewDataUrl,
          updatedAt: Date.now(),
        },
      });
    }, 3000);
    return () => window.clearInterval(id);
  }, [status, canvasRef, sendWs]);

  const openHostSocket = useCallback(
    (mode: 'create' | 'reconnect', createOpts?: { title?: string; hostName?: string; shareNotes?: boolean }) => {
      if (reconnectTimerRef.current) {
        window.clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }

      if (wsRef.current) {
        try {
          wsRef.current.onclose = null;
          wsRef.current.close();
        } catch {
          // ignore
        }
      }

      setError(null);
      setStatus(mode === 'reconnect' ? 'reconnecting' : 'connecting');

      const ws = new WebSocket(buildClassroomWsUrl(window.location));
      wsRef.current = ws;

      ws.onopen = () => {
        if (mode === 'reconnect' && codeRef.current && hostTokenRef.current) {
          sendWs({
            type: 'host:reconnect',
            code: codeRef.current,
            hostToken: hostTokenRef.current,
          });
          return;
        }

        const previewDataUrl = captureCompactStagePreview(canvasRef.current);
        sendWs({
          type: 'host:create',
          title: createOpts?.title || projectTitle || 'Live Tutoring Session',
          hostName: createOpts?.hostName || defaultHostName || 'Instructor',
          shareNotes: createOpts?.shareNotes ?? true,
          stage: {
            ...stageDescriptorRef.current,
            previewDataUrl,
          },
        });
      };

      ws.onmessage = (event) => {
        let msg: Record<string, unknown>;
        try {
          msg = JSON.parse(String(event.data)) as Record<string, unknown>;
        } catch {
          return;
        }

        const type = typeof msg.type === 'string' ? msg.type : '';

        if (type === 'host:created') {
          const nextCode = typeof msg.code === 'string' ? msg.code : null;
          const nextToken = typeof msg.hostToken === 'string' ? msg.hostToken : null;
          codeRef.current = nextCode;
          hostTokenRef.current = nextToken;
          setCode(nextCode);
          if (msg.state && typeof msg.state === 'object') {
            setRoomState(msg.state as ClassroomPublicState);
          }
          setStatus('live');
          ensureBroadcastStream();
          return;
        }

        if (type === 'room:state' && msg.state && typeof msg.state === 'object') {
          setRoomState(msg.state as ClassroomPublicState);
          return;
        }

        if (type === 'student:joined' && msg.student && typeof msg.student === 'object') {
          const student = msg.student as { clientId?: string };
          if (student.clientId) {
            void initiatePeerOffer(student.clientId);
          }
          return;
        }

        if (type === 'student:left' && typeof msg.clientId === 'string') {
          closePeer(msg.clientId);
          return;
        }

        if (type === 'webrtc:answer' && typeof msg.fromId === 'string' && msg.sdp) {
          const pc = peerMapRef.current.get(msg.fromId);
          if (pc) {
            void pc
              .setRemoteDescription(new RTCSessionDescription(msg.sdp as RTCSessionDescriptionInit))
              .catch(() => {});
          }
          return;
        }

        if (type === 'webrtc:ice' && typeof msg.fromId === 'string' && msg.candidate) {
          const pc = peerMapRef.current.get(msg.fromId);
          if (pc) {
            void pc
              .addIceCandidate(new RTCIceCandidate(msg.candidate as RTCIceCandidateInit))
              .catch(() => {});
          }
          return;
        }

        if (type === 'chat:message' && msg.message && typeof msg.message === 'object') {
          const incoming = msg.message as ClassroomPublicState['messages'][number];
          setRoomState((prev) =>
            prev ? { ...prev, messages: upsertChatMessage(prev.messages, incoming) } : prev
          );
          return;
        }

        if (type === 'chat:updated' && msg.message && typeof msg.message === 'object') {
          const updated = msg.message as ClassroomPublicState['messages'][number];
          setRoomState((prev) =>
            prev
              ? { ...prev, messages: markQuestionAnsweredInList(prev.messages, updated.id, updated.answered) }
              : prev
          );
          return;
        }

        if (type === 'reaction:event' && msg.reaction && typeof msg.reaction === 'object') {
          const reaction = msg.reaction as ClassroomReactionEvent;
          setRecentReactions((prev) => [...prev.slice(-11), reaction]);
          onIncomingReactionRef.current?.(reaction);
          return;
        }

        if (type === 'copilot:action' && isValidCoPilotAction(msg.action)) {
          onCoPilotActionRef.current?.({
            fromId: typeof msg.fromId === 'string' ? msg.fromId : '',
            fromName: typeof msg.fromName === 'string' ? msg.fromName : 'Co-Pilot',
            action: msg.action,
            slideIndex: typeof msg.slideIndex === 'number' ? msg.slideIndex : undefined,
          });
          return;
        }

        if (type === 'room:ended') {
          shouldBeLiveRef.current = false;
          closeAllPeers();
          stopBroadcastMedia();
          setStatus('idle');
          setCode(null);
          setRoomState(null);
          return;
        }

        if (type === 'classroom:error') {
          const message =
            typeof msg.message === 'string' ? msg.message : 'Unable to connect to live classroom.';
          setError(message);
          if (msg.code === 'RECONNECT_FAILED') {
            shouldBeLiveRef.current = false;
            setStatus('error');
          }
        }
      };

      ws.onerror = () => {
        setError('Live broadcast connection interrupted.');
      };

      ws.onclose = () => {
        if (!shouldBeLiveRef.current) return;
        setStatus('reconnecting');
        reconnectTimerRef.current = window.setTimeout(() => {
          if (shouldBeLiveRef.current && codeRef.current && hostTokenRef.current) {
            openHostSocket('reconnect');
          }
        }, 1800);
      };
    },
    [
      canvasRef,
      closeAllPeers,
      closePeer,
      defaultHostName,
      ensureBroadcastStream,
      initiatePeerOffer,
      projectTitle,
      sendWs,
      stopBroadcastMedia,
    ]
  );

  const goLive = useCallback(
    (createOpts?: { title?: string; hostName?: string; shareNotes?: boolean }) => {
      shouldBeLiveRef.current = true;
      ensureBroadcastStream();
      openHostSocket('create', createOpts);
    },
    [ensureBroadcastStream, openHostSocket]
  );

  const endBroadcast = useCallback(() => {
    shouldBeLiveRef.current = false;
    if (reconnectTimerRef.current) {
      window.clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
    sendWs({ type: 'host:end' });
    if (wsRef.current) {
      try {
        wsRef.current.onclose = null;
        wsRef.current.close();
      } catch {
        // ignore
      }
      wsRef.current = null;
    }
    closeAllPeers();
    stopBroadcastMedia();
    codeRef.current = null;
    hostTokenRef.current = null;
    setCode(null);
    setRoomState(null);
    setRecentReactions([]);
    setError(null);
    setStatus('idle');
  }, [closeAllPeers, sendWs, stopBroadcastMedia]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      shouldBeLiveRef.current = false;
      if (reconnectTimerRef.current) window.clearTimeout(reconnectTimerRef.current);
      if (wsRef.current) {
        try {
          wsRef.current.onclose = null;
          wsRef.current.close();
        } catch {
          // ignore
        }
      }
      closeAllPeers();
      stopBroadcastMedia();
    };
  }, [closeAllPeers, stopBroadcastMedia]);

  const updateSettings = useCallback(
    (patch: {
      title?: string;
      hostName?: string;
      locked?: boolean;
      chatEnabled?: boolean;
      shareNotes?: boolean;
    }) => {
      sendWs({ type: 'host:update_settings', ...patch });
    },
    [sendWs]
  );

  const sendChat = useCallback(
    (text: string) => {
      const clean = text.trim();
      if (!clean) return;
      sendWs({
        type: 'chat:send',
        messageId: `host-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        text: clean,
        isQuestion: false,
      });
    },
    [sendWs]
  );

  const markQuestionAnswered = useCallback(
    (messageId: string, answered = true) => {
      sendWs({ type: 'chat:mark_answered', messageId, answered });
    },
    [sendWs]
  );

  const lowerStudentHand = useCallback(
    (clientId: string) => {
      sendWs({ type: 'hand:lower_student', clientId });
    },
    [sendWs]
  );

  const clearAllHands = useCallback(() => {
    sendWs({ type: 'hand:clear_all' });
  }, [sendWs]);

  const setStudentCoPilot = useCallback(
    (clientId: string, isCoPilot: boolean) => {
      sendWs({ type: 'host:set_copilot', clientId, isCoPilot });
    },
    [sendWs]
  );

  const createPoll = useCallback(
    (question: string, pollOptions: string[]) => {
      sendWs({ type: 'poll:create', question, options: pollOptions });
    },
    [sendWs]
  );

  const closePoll = useCallback(() => {
    sendWs({ type: 'poll:close' });
  }, [sendWs]);

  const clearPoll = useCallback(() => {
    sendWs({ type: 'poll:clear' });
  }, [sendWs]);

  const sendReaction = useCallback(
    (emoji: string) => {
      sendWs({ type: 'reaction:send', emoji });
    },
    [sendWs]
  );

  const joinUrl = useMemo(() => {
    if (!code || typeof window === 'undefined') return '';
    return buildClassroomJoinUrl(code, window.location.origin, window.location.pathname || '/');
  }, [code]);

  return {
    status,
    isLive: status === 'live' || status === 'reconnecting',
    code,
    joinUrl,
    roomState,
    error,
    elapsedSec,
    connectedPeersCount,
    recentReactions,
    goLive,
    endBroadcast,
    updateSettings,
    sendChat,
    markQuestionAnswered,
    lowerStudentHand,
    clearAllHands,
    setStudentCoPilot,
    createPoll,
    closePoll,
    clearPoll,
    sendReaction,
    clearError: () => setError(null),
  };
}
