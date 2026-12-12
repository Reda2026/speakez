/**
 * Cloud transcription fallbacks — keys stay on the proxy host only.
 * Whisper (/v1/transcribe) and optional Azure pronunciation (/v1/pronounce).
 */

import {
  evaluateReductionAttempt,
  formatReductionFeedback,
  highlightsFromAzureAccuracy,
  type ReductionEvaluation,
  type WordHighlight,
} from './pronunciationRubric';

const PROXY_BASE = (process.env.EXPO_PUBLIC_ASR_PROXY_URL ?? '').replace(/\/$/, '');

export function isCloudAsrConfigured(): boolean {
  return PROXY_BASE.length > 0;
}

export type PronunciationAssessment = ReductionEvaluation & {
  source: 'device' | 'whisper' | 'azure' | 'unavailable';
  feedback: string;
  wordHighlights: WordHighlight[];
};

async function postMultipart(path: string, localUri: string, fields: Record<string, string> = {}) {
  const endpoint = `${PROXY_BASE}${path}`;
  const form = new FormData();
  form.append('file', {
    uri: localUri,
    name: 'recording.m4a',
    type: 'audio/m4a',
  } as unknown as Blob);
  for (const [k, v] of Object.entries(fields)) {
    form.append(k, v);
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 45_000);
  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      body: form,
      signal: controller.signal,
    });
    if (!response.ok) return null;
    return (await response.json()) as Record<string, unknown>;
  } catch (err) {
    console.warn('ASR proxy unreachable:', err);
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

export async function transcribeViaWhisper(localUri: string): Promise<string | null> {
  if (!PROXY_BASE) return null;
  const payload = await postMultipart('/v1/transcribe', localUri);
  const text = String(payload?.text ?? payload?.transcript ?? '').trim();
  return text.length > 0 ? text : null;
}

type AzurePayload = {
  text?: string;
  transcript?: string;
  words?: { word: string; accuracyScore: number }[];
};

export async function assessViaAzureProxy(
  localUri: string,
  expectedPhrase: string,
  variants: string[]
): Promise<PronunciationAssessment | null> {
  if (!PROXY_BASE) return null;
  const payload = (await postMultipart('/v1/pronounce', localUri, {
    referenceText: expectedPhrase,
  })) as AzurePayload | null;
  if (!payload) return null;

  const transcript = String(payload.text ?? payload.transcript ?? '').trim();
  const azureWords = payload.words ?? [];

  let evaluation: ReductionEvaluation;
  if (transcript) {
    evaluation = evaluateReductionAttempt(expectedPhrase, variants, transcript);
  } else {
    evaluation = evaluateReductionAttempt(expectedPhrase, variants, '');
    evaluation.wordHighlights = highlightsFromAzureAccuracy(azureWords, expectedPhrase);
    evaluation.scorePercent =
      azureWords.length > 0
        ? Math.round(
            azureWords.reduce((sum, w) => sum + w.accuracyScore, 0) / azureWords.length
          )
        : 0;
  }

  if (azureWords.length > 0) {
    evaluation.wordHighlights = highlightsFromAzureAccuracy(azureWords, expectedPhrase);
  }

  return {
    ...evaluation,
    source: 'azure',
    feedback: formatReductionFeedback(evaluation),
    wordHighlights: evaluation.wordHighlights,
  };
}

export async function assessViaWhisper(
  localUri: string,
  expectedPhrase: string,
  variants: string[]
): Promise<PronunciationAssessment | null> {
  const transcript = await transcribeViaWhisper(localUri);
  if (!transcript) return null;
  const evaluation = evaluateReductionAttempt(expectedPhrase, variants, transcript);
  return {
    ...evaluation,
    source: 'whisper',
    feedback: formatReductionFeedback(evaluation),
    wordHighlights: evaluation.wordHighlights,
  };
}

/** @deprecated Prefer assessViaWhisper + pronunciationAssessment orchestrator */
export async function assessPronunciationFromRecording(
  localUri: string,
  expectedPhrase: string
): Promise<PronunciationAssessment | null> {
  return assessViaWhisper(localUri, expectedPhrase, []);
}