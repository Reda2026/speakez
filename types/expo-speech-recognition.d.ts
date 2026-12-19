declare module 'expo-speech-recognition' {
  export const ExpoSpeechRecognitionModule: {
    getPermissionsAsync: () => Promise<{ granted?: boolean; status?: string }>;
    requestPermissionsAsync: () => Promise<{ granted?: boolean; status?: string }>;
    start: (options: Record<string, unknown>) => Promise<void>;
    stop: () => Promise<void>;
    addListener: (
      event: string,
      handler: (payload: Record<string, unknown>) => void
    ) => { remove: () => void };
  };
}