import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  buildClassroomWsUrl,
  markQuestionAnsweredInList,
  normalizeClassroomCode,
  sanitizeDisplayName,
  stampProtocolVersion,
  upsertChatMessage,
  type ClassroomConnectionStatus,
  type ClassroomPublicState,
  type ClassroomReactionEvent,
  type ClassroomStageSync,
  type ClassroomSummaryResponse,
  type CoPilotActionType,
} from '../utils/liveClassroom';

import { buildWebRtcIceConfig } from '../utils/platformCapabilities';

const RTC_CONFIG: RTCConfiguration = buildWebRtcIceConfig(
  typeof import.meta !== 'undefined' ? (import.meta.env as Record<string, string | undefined>) : undefined
);

export interface UseLiveClassroomStudentReturn {
  status: ClassroomConnectionStatus;
  clientId: string | null;
  roomState: ClassroomPublicState | null;
  roomSummary: ClassroomSummaryResponse | null;
  summaryLoading: boolean;
  remoteStream: MediaStream | null;
  webrtcConnected: boolean;
  error: string | null;
  endReason: string | null;
  myHandRaised: boolean;
  myPollChoice: string | null;
  isCoPilot: boolean;
  recentReactions: ClassroomReactionEvent[];
  fetchRoomSummary: (rawCode: string) => Promise<ClassroomSummaryResponse | null>;
  joinRoom: (rawCode: string, displayName: string) => void;
  leaveRoom: () => void;
  sendChat: (text: string, isQuestion: boolean) => void;
  toggleRaiseHand: () => void;
  votePoll: (optionId: string) => void;
  sendReaction: (emoji: string) => void;
  sendCoPilotAction: (action: CoPilotActionType, slideIndex?: number) => void;
  requestFreshStream: () => void;
}

export function useLiveClassroomStudent(initialCode: string): UseLiveClassroomStudentReturn {
  const [status, setStatus] = useState<ClassroomConnectionStatus>('idle');
  const [clientId, setClientId] = useState<string | null>(null);
  const [roomState, setRoomState] = useState<ClassroomPublicState | null>(null);
  const [roomSummary, setRoomSummary] = useState<ClassroomSummaryResponse | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [webrtcConnected, setWebrtcConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [endReason, setEndReason] = useState<string | null>(null);
  const [recentReactions, setRecentReactions] = useState<ClassroomReactionEvent[]>([]);

  const wsRef = useRef<WebSocket | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const shouldStayConnectedRef = useRef(false);
  const reconnectTimerRef = useRef<number | null>(null);
  const activeCodeRef = useRef<string | null>(normalizeClassroomCode(initialCode));
  const activeNameRef = useRef<string>('Student');

  const sendWs = useCallback((payload: Record<string, unknown>) => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    try {
      ws.send(JSON.stringify(stampProtocolVersion(payload)));
    } catch {
      // ignore
    }
  }, []);

  const closePeer = useCallback(() => {
    if (pcRef.current) {
      try {
        pcRef.current.close();
      } catch {
        // ignore
      }
      pcRef.current = null;
    }
    setWebrtcConnected(false);
    setRemoteStream(null);
  }, []);

  const handleOffer = useCallback(
    async (sdp: RTCSessionDescriptionInit) => {
      if (typeof RTCPeerConnection === 'undefined') return;
      closePeer();

      const pc = new RTCPeerConnection(RTC_CONFIG);
      pcRef.current = pc;

      const inboundStream = new MediaStream();
      pc.ontrack = (event) => {
        if (event.streams && event.streams[0]) {
          setRemoteStream(event.streams[0]);
        } else {
          inboundStream.addTrack(event.track);
          setRemoteStream(new MediaStream(inboundStream.getTracks()));
        }
      };

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          sendWs({
            type: 'webrtc:ice',
            candidate: event.candidate.toJSON(),
          });
        }
      };

      pc.onconnectionstatechange = () => {
        const connected =
          pc.connectionState === 'connected' || pc.iceConnectionState === 'connected';
        setWebrtcConnected(connected);
        if (pc.connectionState === 'failed') {
          setWebrtcConnected(false);
        }
      };

      try {
        await pc.setRemoteDescription(new RTCSessionDescription(sdp));
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        sendWs({
          type: 'webrtc:answer',
          sdp: pc.localDescription,
        });
      } catch {
        closePeer();
      }
    },
    [closePeer, sendWs]
  );

  const fetchRoomSummary = useCallback(
    async (rawCode: string): Promise<ClassroomSummaryResponse | null> => {
      const normalized = normalizeClassroomCode(rawCode);
      if (!normalized) {
        setRoomSummary(null);
        return null;
      }
      setSummaryLoading(true);
      try {
        const res = await fetch(`/api/classroom/${encodeURIComponent(normalized)}`);
        const data = (await res.json()) as ClassroomSummaryResponse;
        setRoomSummary(data);
        return data;
      } catch {
        setRoomSummary(null);
        return null;
      } finally {
        setSummaryLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    if (initialCode) {
      void fetchRoomSummary(initialCode);
    }
  }, [initialCode, fetchRoomSummary]);

  const connectStudentSocket = useCallback(
    (code: string, displayName: string, isReconnect = false) => {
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
      setEndReason(null);
      setStatus(isReconnect ? 'reconnecting' : 'connecting');

      const ws = new WebSocket(buildClassroomWsUrl(window.location));
      wsRef.current = ws;

      ws.onopen = () => {
        sendWs({
          type: 'student:join',
          code,
          name: displayName,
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

        if (type === 'student:joined_ack') {
          if (typeof msg.clientId === 'string') setClientId(msg.clientId);
          if (msg.state && typeof msg.state === 'object') {
            setRoomState(msg.state as ClassroomPublicState);
          }
          setStatus('live');
          return;
        }

        if (type === 'room:state' && msg.state && typeof msg.state === 'object') {
          setRoomState(msg.state as ClassroomPublicState);
          return;
        }

        if (type === 'stage:sync' && msg.stage && typeof msg.stage === 'object') {
          const nextStage = msg.stage as ClassroomStageSync;
          setRoomState((prev) => (prev ? { ...prev, stage: nextStage } : prev));
          return;
        }

        if (type === 'webrtc:offer' && msg.sdp) {
          void handleOffer(msg.sdp as RTCSessionDescriptionInit);
          return;
        }

        if (type === 'webrtc:ice' && msg.candidate && pcRef.current) {
          void pcRef.current
            .addIceCandidate(new RTCIceCandidate(msg.candidate as RTCIceCandidateInit))
            .catch(() => {});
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
          return;
        }

        if (type === 'room:ended') {
          shouldStayConnectedRef.current = false;
          closePeer();
          setEndReason(
            typeof msg.reason === 'string'
              ? msg.reason
              : 'The instructor ended this live class.'
          );
          setStatus('ended');
          return;
        }

        if (type === 'classroom:error') {
          shouldStayConnectedRef.current = false;
          closePeer();
          setError(
            typeof msg.message === 'string'
              ? msg.message
              : 'Could not join this live classroom.'
          );
          setStatus('error');
        }
      };

      ws.onerror = () => {
        setError('Connection to live classroom interrupted.');
      };

      ws.onclose = () => {
        if (!shouldStayConnectedRef.current) return;
        setStatus('reconnecting');
        reconnectTimerRef.current = window.setTimeout(() => {
          if (shouldStayConnectedRef.current && activeCodeRef.current) {
            connectStudentSocket(activeCodeRef.current, activeNameRef.current, true);
          }
        }, 2000);
      };
    },
    [closePeer, handleOffer, sendWs]
  );

  const joinRoom = useCallback(
    (rawCode: string, displayName: string) => {
      const normalized = normalizeClassroomCode(rawCode);
      if (!normalized) {
        setError('Please enter a valid 6-character classroom code (e.g., ABC-123).');
        setStatus('error');
        return;
      }
      const cleanName = sanitizeDisplayName(displayName, 'Student');
      activeCodeRef.current = normalized;
      activeNameRef.current = cleanName;
      shouldStayConnectedRef.current = true;
      connectStudentSocket(normalized, cleanName, false);
    },
    [connectStudentSocket]
  );

  const leaveRoom = useCallback(() => {
    shouldStayConnectedRef.current = false;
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
      wsRef.current = null;
    }
    closePeer();
    setClientId(null);
    setRoomState(null);
    setRecentReactions([]);
    setError(null);
    setEndReason(null);
    setStatus('idle');
  }, [closePeer]);

  useEffect(() => {
    return () => {
      shouldStayConnectedRef.current = false;
      if (reconnectTimerRef.current) window.clearTimeout(reconnectTimerRef.current);
      if (wsRef.current) {
        try {
          wsRef.current.onclose = null;
          wsRef.current.close();
        } catch {
          // ignore
        }
      }
      closePeer();
    };
  }, [closePeer]);

  const sendChat = useCallback(
    (text: string, isQuestion: boolean) => {
      const clean = text.trim();
      if (!clean) return;
      sendWs({
        type: 'chat:send',
        messageId: `st-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        text: clean,
        isQuestion,
      });
    },
    [sendWs]
  );

  const toggleRaiseHand = useCallback(() => {
    sendWs({ type: 'hand:toggle' });
  }, [sendWs]);

  const votePoll = useCallback(
    (optionId: string) => {
      sendWs({ type: 'poll:vote', optionId });
    },
    [sendWs]
  );

  const sendReaction = useCallback(
    (emoji: string) => {
      sendWs({ type: 'reaction:send', emoji });
    },
    [sendWs]
  );

  const sendCoPilotAction = useCallback(
    (action: CoPilotActionType, slideIndex?: number) => {
      sendWs({
        type: 'copilot:action',
        action,
        ...(typeof slideIndex === 'number' ? { slideIndex } : {}),
      });
    },
    [sendWs]
  );

  const requestFreshStream = useCallback(() => {
    sendWs({ type: 'webrtc:request_offer' });
  }, [sendWs]);

  const myHandRaised = useMemo(() => {
    if (!clientId || !roomState) return false;
    return roomState.participants.some((p) => p.clientId === clientId && p.handRaised);
  }, [clientId, roomState]);

  const isCoPilot = useMemo(() => {
    if (!clientId || !roomState) return false;
    return roomState.participants.some((p) => p.clientId === clientId && Boolean(p.isCoPilot));
  }, [clientId, roomState]);

  const myPollChoice = useMemo(() => {
    if (!clientId || !roomState?.activePoll?.voterChoices) return null;
    return roomState.activePoll.voterChoices[clientId] ?? null;
  }, [clientId, roomState?.activePoll]);

  return {
    status,
    clientId,
    roomState,
    roomSummary,
    summaryLoading,
    remoteStream,
    webrtcConnected,
    error,
    endReason,
    myHandRaised,
    myPollChoice,
    isCoPilot,
    recentReactions,
    fetchRoomSummary,
    joinRoom,
    leaveRoom,
    sendChat,
    toggleRaiseHand,
    votePoll,
    sendReaction,
    sendCoPilotAction,
    requestFreshStream,
  };
}
