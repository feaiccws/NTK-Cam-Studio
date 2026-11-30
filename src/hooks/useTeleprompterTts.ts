import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  clampTtsRate,
  clampTtsVolume,
  DEFAULT_TTS_RATE,
  DEFAULT_TTS_VOLUME,
  estimateSpeechDurationSec,
  prepareSpeechChunks,
  type SpeechChunk,
} from '../utils/teleprompterTts';

export type TtsPlaybackStatus = 'idle' | 'speaking' | 'paused';

export interface TtsVoiceOption {
  voiceURI: string;
  name: string;
  lang: string;
}

export interface TeleprompterTtsController {
  supported: boolean;
  status: TtsPlaybackStatus;
  usingVisualPacingFallback: boolean;
  rate: number;
  volume: number;
  selectedVoiceURI: string;
  voices: TtsVoiceOption[];
  activeChunkIndex: number;
  totalChunks: number;
  activeChunkText: string;
  progressPct: number;
  estimatedDurationSec: number;
  setRate: (rate: number) => void;
  setVolume: (volume: number) => void;
  setSelectedVoiceURI: (uri: string) => void;
  play: () => void;
  pause: () => void;
  resume: () => void;
  togglePlayPause: () => void;
  stop: () => void;
}

interface UseTeleprompterTtsOptions {
  script: string;
  autoStopWhenActive?: boolean;
}

export function useTeleprompterTts({
  script,
  autoStopWhenActive = false,
}: UseTeleprompterTtsOptions): TeleprompterTtsController {
  const supported =
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof SpeechSynthesisUtterance !== 'undefined';

  const [status, setStatus] = useState<TtsPlaybackStatus>('idle');
  const [usingVisualPacingFallback, setUsingVisualPacingFallback] = useState<boolean>(false);
  const [rate, setRateState] = useState<number>(DEFAULT_TTS_RATE);
  const [volume, setVolumeState] = useState<number>(DEFAULT_TTS_VOLUME);
  const [selectedVoiceURI, setSelectedVoiceURI] = useState<string>('');
  const [voices, setVoices] = useState<TtsVoiceOption[]>([]);
  const [activeChunkIndex, setActiveChunkIndex] = useState<number>(0);
  const [totalChunks, setTotalChunks] = useState<number>(0);
  const [activeChunkText, setActiveChunkText] = useState<string>('');

  const sessionIdRef = useRef<number>(0);
  const chunksRef = useRef<SpeechChunk[]>([]);
  const activeIdxRef = useRef<number>(0);
  const fallbackTimerRef = useRef<number | null>(null);
  const watchdogTimerRef = useRef<number | null>(null);
  const fallbackModeRef = useRef<boolean>(false);
  const rateRef = useRef<number>(rate);
  rateRef.current = rate;
  const volumeRef = useRef<number>(volume);
  volumeRef.current = volume;
  const voiceUriRef = useRef<string>(selectedVoiceURI);
  voiceUriRef.current = selectedVoiceURI;
  const statusRef = useRef<TtsPlaybackStatus>(status);
  statusRef.current = status;

  const estimatedDurationSec = useMemo(
    () => estimateSpeechDurationSec(script, rate),
    [rate, script]
  );

  const clearTimers = useCallback(() => {
    if (fallbackTimerRef.current !== null) {
      window.clearTimeout(fallbackTimerRef.current);
      fallbackTimerRef.current = null;
    }
    if (watchdogTimerRef.current !== null) {
      window.clearTimeout(watchdogTimerRef.current);
      watchdogTimerRef.current = null;
    }
  }, []);

  // Load available browser TTS voices cleanly
  useEffect(() => {
    if (!supported) return;
    const synth = window.speechSynthesis;

    const refreshVoices = () => {
      try {
        const raw = synth.getVoices();
        if (!raw || raw.length === 0) return;
        const mapped: TtsVoiceOption[] = raw.map((v) => ({
          voiceURI: v.voiceURI,
          name: v.name,
          lang: v.lang,
        }));
        setVoices(mapped);
        setSelectedVoiceURI((prev) => {
          if (prev && mapped.some((v) => v.voiceURI === prev)) return prev;
          const preferred =
            raw.find((v) => v.default) ??
            raw.find((v) => v.lang.toLowerCase().startsWith('en')) ??
            raw[0];
          return preferred?.voiceURI ?? '';
        });
      } catch {
        // Ignore browser voice enumeration errors
      }
    };

    refreshVoices();
    synth.addEventListener?.('voiceschanged', refreshVoices);
    return () => {
      synth.removeEventListener?.('voiceschanged', refreshVoices);
    };
  }, [supported]);

  const stop = useCallback(() => {
    sessionIdRef.current += 1;
    clearTimers();
    fallbackModeRef.current = false;
    setUsingVisualPacingFallback(false);
    if (supported) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
    chunksRef.current = [];
    activeIdxRef.current = 0;
    setStatus('idle');
    setActiveChunkIndex(0);
    setTotalChunks(0);
    setActiveChunkText('');
  }, [clearTimers, supported]);

  const speakChunkAt = useCallback(
    (index: number, sessionId: number) => {
      if (sessionIdRef.current !== sessionId) return;
      clearTimers();

      const list = chunksRef.current;
      if (index >= list.length) {
        fallbackModeRef.current = false;
        setUsingVisualPacingFallback(false);
        setStatus('idle');
        setActiveChunkIndex(0);
        setActiveChunkText('');
        return;
      }

      const chunk = list[index];
      activeIdxRef.current = index;
      setActiveChunkIndex(index);
      setTotalChunks(list.length);
      setActiveChunkText(chunk.text);
      setStatus('speaking');

      const scheduleTimedFallback = () => {
        if (sessionIdRef.current !== sessionId) return;
        fallbackModeRef.current = true;
        setUsingVisualPacingFallback(true);
        const chunkMs = Math.max(
          1400,
          Math.round(estimateSpeechDurationSec(chunk.text, rateRef.current) * 1000)
        );
        fallbackTimerRef.current = window.setTimeout(() => {
          if (sessionIdRef.current !== sessionId) return;
          speakChunkAt(index + 1, sessionId);
        }, chunkMs);
      };

      if (!supported || fallbackModeRef.current) {
        scheduleTimedFallback();
        return;
      }

      try {
        const synth = window.speechSynthesis;
        const utterance = new SpeechSynthesisUtterance(chunk.text);
        utterance.rate = clampTtsRate(rateRef.current);
        utterance.volume = clampTtsVolume(volumeRef.current);

        const allVoices = synth.getVoices();
        if (voiceUriRef.current && allVoices.length > 0) {
          const match = allVoices.find((v) => v.voiceURI === voiceUriRef.current);
          if (match) {
            utterance.voice = match;
            utterance.lang = match.lang;
          }
        }

        let startedOrEnded = false;

        utterance.onstart = () => {
          startedOrEnded = true;
          clearTimers();
        };

        utterance.onend = () => {
          startedOrEnded = true;
          clearTimers();
          if (sessionIdRef.current !== sessionId) return;
          speakChunkAt(index + 1, sessionId);
        };

        utterance.onerror = (ev) => {
          startedOrEnded = true;
          clearTimers();
          if (sessionIdRef.current !== sessionId) return;
          // Ignore intentional cancel/interrupted errors
          if (ev.error === 'canceled' || ev.error === 'interrupted') return;
          // Gracefully continue with calibrated visual pacing if OS speech daemon is unavailable
          scheduleTimedFallback();
        };

        synth.speak(utterance);

        // If browser has no installed OS voices and silently swallows speak(), engage timed pacing
        if (allVoices.length === 0) {
          watchdogTimerRef.current = window.setTimeout(() => {
            if (!startedOrEnded && sessionIdRef.current === sessionId && !synth.speaking) {
              scheduleTimedFallback();
            }
          }, 450);
        }
      } catch {
        scheduleTimedFallback();
      }
    },
    [clearTimers, supported]
  );

  const play = useCallback(() => {
    const chunks = prepareSpeechChunks(script);
    if (chunks.length === 0) return;

    sessionIdRef.current += 1;
    const nextSession = sessionIdRef.current;
    clearTimers();
    fallbackModeRef.current = false;
    setUsingVisualPacingFallback(false);

    if (supported) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }

    chunksRef.current = chunks;
    speakChunkAt(0, nextSession);
  }, [clearTimers, script, speakChunkAt, supported]);

  const pause = useCallback(() => {
    if (statusRef.current !== 'speaking') return;
    clearTimers();
    if (supported && !fallbackModeRef.current) {
      try {
        window.speechSynthesis.pause();
      } catch {
        // ignore
      }
    }
    setStatus('paused');
  }, [clearTimers, supported]);

  const resume = useCallback(() => {
    if (statusRef.current !== 'paused') return;
    if (supported && !fallbackModeRef.current) {
      try {
        const synth = window.speechSynthesis;
        if (synth.paused) {
          synth.resume();
          setStatus('speaking');
          return;
        }
      } catch {
        // fall through to chunk resume
      }
    }
    // Resume cleanly from current chunk
    sessionIdRef.current += 1;
    const nextSession = sessionIdRef.current;
    if (supported && !fallbackModeRef.current) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
    speakChunkAt(activeIdxRef.current, nextSession);
  }, [speakChunkAt, supported]);

  const togglePlayPause = useCallback(() => {
    if (statusRef.current === 'speaking') {
      pause();
    } else if (statusRef.current === 'paused') {
      resume();
    } else {
      play();
    }
  }, [pause, play, resume]);

  const setRate = useCallback((nextRate: number) => {
    setRateState(clampTtsRate(nextRate));
  }, []);

  const setVolume = useCallback((nextVol: number) => {
    setVolumeState(clampTtsVolume(nextVol));
  }, []);

  // Automatically stop rehearsal audio when recording starts so TTS never bleeds into the take
  useEffect(() => {
    if (autoStopWhenActive && statusRef.current !== 'idle') {
      stop();
    }
  }, [autoStopWhenActive, stop]);

  // Stop speech cleanly if the user clears the entire script while speaking
  useEffect(() => {
    if (!script.trim() && statusRef.current !== 'idle') {
      stop();
    }
  }, [script, stop]);

  // Cancel any active speech synthesis and timers on unmount
  useEffect(() => {
    return () => {
      sessionIdRef.current += 1;
      clearTimers();
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // ignore
        }
      }
    };
  }, [clearTimers]);

  const progressPct =
    totalChunks > 0 && status !== 'idle'
      ? Math.min(100, Math.round(((activeChunkIndex + 1) / totalChunks) * 100))
      : 0;

  return {
    supported,
    status,
    usingVisualPacingFallback,
    rate,
    volume,
    selectedVoiceURI,
    voices,
    activeChunkIndex,
    totalChunks,
    activeChunkText,
    progressPct,
    estimatedDurationSec,
    setRate,
    setVolume,
    setSelectedVoiceURI,
    play,
    pause,
    resume,
    togglePlayPause,
    stop,
  };
}
