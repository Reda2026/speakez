/**
 * On-device speech-to-text via expo-speech-recognition (Apple Speech / Android on-device).
 * Requires an EAS dev/production build — not available in Expo Go.
 */

import { Platform } from 'react-native';

type SpeechModule = {
  getPermissionsAsync: () => Promise<{ granted?: boolean; status?: string }>;
  requestPermissionsAsync: () => Promise<{ granted?: boolean; status?: string }>;
  start: (options: Record<string, unknown>) => Promise<void>;
  stop: () => Promise<void>;
  addListener: (
    event: string,
    handler: (payload: Record<string, unknown>) => void
  ) => { remove: () => void };
};

function loadSpeechModule(): SpeechModule | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('expo-speech-recognition') as {
      ExpoSpeechRecognitionModule: SpeechModule;
    };
    return mod.ExpoSpeechRecognitionModule ?? null;
  } catch {
    return null;
  }
}

export function isDeviceSttBundled(): boolean {
  return loadSpeechModule() !== null;
}

function permissionOk(result: { granted?: boolean; status?: string }): boolean {
  return result.granted === true || result.status === 'granted';
}

export async function ensureDeviceSttPermissions(): Promise<boolean> {
  const speech = loadSpeechModule();
  if (!speech) return false;

  const existing = await speech.getPermissionsAsync();
  if (permissionOk(existing)) return true;

  const requested = await speech.requestPermissionsAsync();
  return permissionOk(requested);
}

type ResultEvent = {
  isFinal?: boolean;
  results?: { transcript?: string }[];
};

/**
 * Transcribes a local recording URI (expo-av m4a/caf) using OS speech recognition.
 * Prefers on-device recognition when supported (iOS; Android 13+ with offline model).
 */
export async function transcribeRecordingOnDevice(localUri: string): Promise<string | null> {
  const speech = loadSpeechModule();
  if (!speech) return null;

  const permitted = await ensureDeviceSttPermissions();
  if (!permitted) return null;

  return new Promise<string | null>((resolve) => {
    let finalText = '';
    let settled = false;

    const cleanup = (text: string | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      resultListener.remove();
      endListener.remove();
      errorListener.remove();
      void speech.stop().catch(() => {});
      resolve(text);
    };

    const resultListener = speech.addListener('result', (raw) => {
      const event = raw as ResultEvent;
      const chunk =
        event.results
          ?.map((r) => r.transcript ?? '')
          .join(' ')
          .trim() ?? '';
      if (!chunk) return;
      if (event.isFinal) {
        finalText = `${finalText} ${chunk}`.trim();
      } else {
        finalText = chunk;
      }
    });

    const endListener = speech.addListener('end', () => {
      cleanup(finalText.length > 0 ? finalText : null);
    });

    const errorListener = speech.addListener('error', () => {
      cleanup(null);
    });

    const timeout = setTimeout(() => {
      cleanup(finalText.length > 0 ? finalText : null);
    }, 35_000);

    void speech
      .start({
        lang: 'en-US',
        interimResults: true,
        requiresOnDeviceRecognition: Platform.OS === 'ios',
        addsPunctuation: false,
        audioSource: {
          uri: localUri,
        },
      })
      .catch(() => cleanup(null));
  });
}