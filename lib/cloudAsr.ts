/**
 * Optional cloud transcription via a thin proxy (keeps provider API keys off-device).
 *
 * Set EXPO_PUBLIC_ASR_PROXY_URL in a gitignored `.env` (see `.env.example`).
 * Without it, the app falls back to rhythm metering + shadow compare only.
 */

import { scoreWordMatchBest, formatWordMatchFeedback, type WordMatchResult } from './wordMatchScore';

const PROXY_BASE = (process.env.EXPO_PUBLIC_ASR_PROXY_URL ?? '').replace(/\/$/, '');

export function isCloudAsrConfigured(): boolean {
  return PROXY_BASE.length > 0;
}

export type PronunciationAssessment = WordMatchResult & {
  source: 'cloud' | 'offline';
  feedback: string;
};

async function transcribeViaProxy(localUri: string): Promise<string | null> {
  if (!PROXY_BASE) return null;

  const endpoint = `${PROXY_BASE}/v1/transcribe`;
  const form = new FormData();
  form.append('file', {
    uri: localUri,
    name: 'recording.m4a',
    type: 'audio/m4a',
  } as unknown as Blob);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 45_000);

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      body: form,
      signal: controller.signal,
    });

    if (!response.ok) {
      console.warn('ASR proxy responded with', response.status);
      return null;
    }

    const payload = (await response.json()) as { text?: string; transcript?: string };
    const text = (payload.text ?? payload.transcript ?? '').trim();
    return text.length > 0 ? text : null;
  } catch (err) {
    console.warn('ASR proxy unreachable:', err);
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

export async function assessPronunciationFromRecording(
  localUri: string,
  expectedPhrases: string | string[]
): Promise<PronunciationAssessment | null> {
  if (!isCloudAsrConfigured()) return null;

  const transcript = await transcribeViaProxy(localUri);
  if (!transcript) return null;

  const phrases = Array.isArray(expectedPhrases) ? expectedPhrases : [expectedPhrases];
  const match = scoreWordMatchBest(phrases, transcript);
  return {
    ...match,
    source: 'cloud',
    feedback: formatWordMatchFeedback(match),
  };
}