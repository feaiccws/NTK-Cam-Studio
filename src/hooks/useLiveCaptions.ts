import { useCallback, useEffect, useRef, useState } from 'react';
import type { CaptionCue, RecordingStatus } from '../types/studio';

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  [index: number]: { transcript: string };
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

interface UseLiveCaptionsOptions {
  enabled: boolean;
  recordingStatus: RecordingStatus;
  elapsedSec: number;
  micActive: boolean;
}

export interface UseLiveCaptionsReturn {
  supported: boolean;
  isListening: boolean;
  interimText: string;
  consumeCapturedCues: () => CaptionCue[];
  resetCapturedCues: () => void;
}

export function useLiveCaptions({
  enabled,
  recordingStatus,
  elapsedSec,
  micActive,
}: UseLiveCaptionsOptions): UseLiveCaptionsReturn {
  const [isListening, setIsListening] = useState(false);
  const [interimText, setInterimText] = useState('');

  const supported = getSpeechRecognitionCtor() !== null;
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const cuesRef = useRef<CaptionCue[]>([]);
  const cueStartSecRef = useRef<number>(0);
  const elapsedRef = useRef<number>(elapsedSec);
  elapsedRef.current = elapsedSec;
  const shouldBeRunningRef = useRef(false);

  const stopRecognition = useCallback(() => {
    shouldBeRunningRef.current = false;
    const rec = recognitionRef.current;
    recognitionRef.current = null;
    if (rec) {
      rec.onresult = null;
      rec.onerror = null;
      rec.onend = null;
      try {
        rec.stop();
      } catch {
        // ignore stop errors when already inactive
      }
    }
    setIsListening(false);
    setInterimText('');
  }, []);

  useEffect(() => {
    const active = enabled && supported && recordingStatus === 'recording' && micActive;
    if (!active) {
      stopRecognition();
      return;
    }

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) return;

    shouldBeRunningRef.current = true;
    cueStartSecRef.current = elapsedRef.current;

    const launch = () => {
      if (!shouldBeRunningRef.current) return;
      try {
        const rec = new Ctor();
        rec.continuous = true;
        rec.interimResults = true;
        rec.lang = typeof navigator !== 'undefined' && navigator.language ? navigator.language : 'en-US';

        rec.onresult = (event) => {
          let interim = '';
          for (let i = event.resultIndex; i < event.results.length; i += 1) {
            const res = event.results[i];
            const transcript = res?.[0]?.transcript?.trim() ?? '';
            if (!transcript) continue;
            if (res.isFinal) {
              const endSec = Math.max(cueStartSecRef.current + 0.4, elapsedRef.current);
              const startSec = Math.max(0, Math.min(cueStartSecRef.current, endSec - 0.4));
              cuesRef.current.push({
                id: `live-cue-${cuesRef.current.length + 1}-${Date.now()}`,
                startSec: Number(startSec.toFixed(2)),
                endSec: Number(endSec.toFixed(2)),
                text: transcript,
              });
              cueStartSecRef.current = endSec;
            } else {
              interim = interim ? `${interim} ${transcript}` : transcript;
            }
          }
          setInterimText(interim);
        };

        rec.onerror = () => {
          setIsListening(false);
        };

        rec.onend = () => {
          setIsListening(false);
          if (shouldBeRunningRef.current) {
            window.setTimeout(launch, 250);
          }
        };

        recognitionRef.current = rec;
        rec.start();
        setIsListening(true);
      } catch {
        setIsListening(false);
      }
    };

    launch();

    return () => {
      stopRecognition();
    };
  }, [enabled, micActive, recordingStatus, stopRecognition, supported]);

  const consumeCapturedCues = useCallback((): CaptionCue[] => {
    const out = [...cuesRef.current];
    cuesRef.current = [];
    setInterimText('');
    return out;
  }, []);

  const resetCapturedCues = useCallback(() => {
    cuesRef.current = [];
    cueStartSecRef.current = 0;
    setInterimText('');
  }, []);

  return {
    supported,
    isListening,
    interimText,
    consumeCapturedCues,
    resetCapturedCues,
  };
}
