import {
  assessViaAzureProxy,
  assessViaWhisper,
  isCloudAsrConfigured,
  type PronunciationAssessment,
} from './cloudAsr';
import {
  transcribeRecordingOnDevice,
  isDeviceSttBundled,
  ensureDeviceSttPermissions,
} from './deviceStt';

export { isDeviceSttBundled } from './deviceStt';
export type { PronunciationAssessment } from './cloudAsr';

import {
  evaluateReductionAttempt,
  formatReductionFeedback,
} from './pronunciationRubric';
import type { SeedPhrase, PhraseTone } from './dbSeed';
import { getPhraseVariant, parseJsonStringArray } from './dbSeed';

export function getPhraseAcceptableVariants(phrase: SeedPhrase, _activeTone: PhraseTone): string[] {
  return parseJsonStringArray(phrase.acceptable_variants);
}

function deviceAssessment(
  primary: string,
  variants: string[],
  transcript: string
): PronunciationAssessment {
  const evaluation = evaluateReductionAttempt(primary, variants, transcript);
  return {
    ...evaluation,
    source: 'device',
    feedback: formatReductionFeedback(evaluation),
    wordHighlights: evaluation.wordHighlights,
  };
}

export async function assessRecordingForPhrase(
  localUri: string,
  phrase: SeedPhrase,
  tone: PhraseTone
): Promise<PronunciationAssessment | null> {
  const primary = getPhraseVariant(phrase, tone);
  const variants = getPhraseAcceptableVariants(phrase, tone);

  if (isDeviceSttBundled()) {
    await ensureDeviceSttPermissions();
    const deviceTranscript = await transcribeRecordingOnDevice(localUri);
    if (deviceTranscript) {
      return deviceAssessment(primary, variants, deviceTranscript);
    }
  }

  if (isCloudAsrConfigured()) {
    const whisper = await assessViaWhisper(localUri, primary, variants);
    if (whisper) return whisper;

    const azure = await assessViaAzureProxy(localUri, primary, variants);
    if (azure) return azure;
  }

  return null;
}

export function deviceSttStatusMessage(): string {
  if (isDeviceSttBundled()) {
    return 'On-device STT scores reductions offline (EAS build). Whisper/Azure proxy is optional backup.';
  }
  return 'Ship an EAS build with expo-speech-recognition for offline STT word highlights.';
}