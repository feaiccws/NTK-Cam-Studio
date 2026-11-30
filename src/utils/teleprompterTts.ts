export const DEFAULT_TTS_RATE = 1.0;
export const DEFAULT_TTS_VOLUME = 0.85;
export const TTS_SPEED_PRESETS = [0.8, 1.0, 1.2, 1.5] as const;

export interface SpeechChunk {
  index: number;
  text: string;
  wordCount: number;
}

/**
 * Clamps TTS playback speaking rate to a comfortable presenter rehearsal range (0.6x..1.8x).
 */
export function clampTtsRate(rate: number): number {
  if (!Number.isFinite(rate)) return DEFAULT_TTS_RATE;
  return Number(Math.max(0.6, Math.min(1.8, rate)).toFixed(2));
}

/**
 * Clamps TTS background audio volume to [0.1, 1.0].
 */
export function clampTtsVolume(volume: number): number {
  if (!Number.isFinite(volume)) return DEFAULT_TTS_VOLUME;
  return Number(Math.max(0.1, Math.min(1, volume)).toFixed(2));
}

/**
 * Splits a presenter script into clean, speakable sentence/line chunks so Web Speech synthesis
 * never drops long utterances and can report accurate pacing progress chunk-by-chunk.
 */
export function prepareSpeechChunks(script: string): SpeechChunk[] {
  const trimmed = script.trim();
  if (!trimmed) return [];

  const paragraphs = trimmed
    .split(/\n+/)
    .map((line) => line.replace(/\[[^\]]+\]/g, ' ').replace(/\s+/g, ' ').trim())
    .filter((line) => line.length > 0);

  const chunks: SpeechChunk[] = [];
  for (const para of paragraphs) {
    // Split on sentence boundaries while keeping punctuation attached
    const sentences = para
      .split(/(?<=[.!?])\s+/)
      .map((s) => s.trim())
      .filter((s) => s.length > 0);

    for (const sentence of sentences) {
      const words = sentence.split(/\s+/).filter(Boolean);
      if (words.length === 0) continue;
      chunks.push({
        index: chunks.length,
        text: sentence,
        wordCount: words.length,
      });
    }
  }

  return chunks;
}

/**
 * Estimates total spoken rehearsal duration in seconds using a natural 145 WPM baseline scaled by rate.
 */
export function estimateSpeechDurationSec(script: string, rate = DEFAULT_TTS_RATE): number {
  const chunks = prepareSpeechChunks(script);
  const totalWords = chunks.reduce((sum, c) => sum + c.wordCount, 0);
  if (totalWords === 0) return 0;
  const safeRate = clampTtsRate(rate);
  const wordsPerSecond = (145 * safeRate) / 60;
  return Math.max(1, Math.round(totalWords / wordsPerSecond));
}

/**
 * Formats estimated rehearsal read time concisely (e.g., "~42s" or "~1m 18s").
 */
export function formatSpeechDuration(seconds: number): string {
  const safe = Math.max(0, Math.round(Number.isFinite(seconds) ? seconds : 0));
  if (safe === 0) return '0s';
  if (safe < 60) return `~${safe}s`;
  const mins = Math.floor(safe / 60);
  const rem = safe % 60;
  return rem === 0 ? `~${mins}m` : `~${mins}m ${rem}s`;
}
