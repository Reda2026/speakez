import { AVPlaybackSource } from 'expo-av';

/**
 * Set to `true` once you replace the silent placeholder MP3s in `assets/audio/`
 * with real human studio voice recordings. While `false`, SpeakEZ automatically
 * uses audible `expo-speech` (en-US) so learners hear real speech immediately.
 */
export const USE_BUNDLED_MP3 = false;

export const LOCAL_AUDIO_MAP: Record<string, { fast: AVPlaybackSource; slow: AVPlaybackSource }> = {
  'pk-001': {
    fast: require('../assets/audio/pk001_fast.mp3'),
    slow: require('../assets/audio/pk001_slow.mp3'),
  },
  'pk-002': {
    fast: require('../assets/audio/pk002_fast.mp3'),
    slow: require('../assets/audio/pk002_slow.mp3'),
  },
  'pk-003': {
    fast: require('../assets/audio/pk003_fast.mp3'),
    slow: require('../assets/audio/pk003_slow.mp3'),
  },
  'pk-004': {
    fast: require('../assets/audio/pk004_fast.mp3'),
    slow: require('../assets/audio/pk004_slow.mp3'),
  },
  'pk-005': {
    fast: require('../assets/audio/pk005_fast.mp3'),
    slow: require('../assets/audio/pk005_slow.mp3'),
  },
  'pk-006': {
    fast: require('../assets/audio/pk006_fast.mp3'),
    slow: require('../assets/audio/pk006_slow.mp3'),
  },
};

export function getPhraseAudio(id: string, speed: 'fast' | 'slow'): AVPlaybackSource | null {
  if (!USE_BUNDLED_MP3) return null;
  const pack = LOCAL_AUDIO_MAP[id];
  if (!pack) return null;
  return speed === 'fast' ? pack.fast : pack.slow;
}
