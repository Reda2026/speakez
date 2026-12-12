import { Asset } from 'expo-asset';
import { AVPlaybackSource } from 'expo-av';
import * as FileSystem from 'expo-file-system';

/** Must stay in sync with `scripts/generate-audio.js` (55 frames × 417 bytes). */
export const SILENT_PLACEHOLDER_MP3_BYTES = 55 * 417;

/**
 * Set to `true` to always prefer bundled MP3s (even if placeholders are still silent).
 * You can also leave this `false`: non-silent files in `assets/audio/` are auto-detected.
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
  'pk-007': {
    fast: require('../assets/audio/pk007_fast.mp3'),
    slow: require('../assets/audio/pk007_slow.mp3'),
  },
  'pk-008': {
    fast: require('../assets/audio/pk008_fast.mp3'),
    slow: require('../assets/audio/pk008_slow.mp3'),
  },
  'pk-009': {
    fast: require('../assets/audio/pk009_fast.mp3'),
    slow: require('../assets/audio/pk009_slow.mp3'),
  },
  'pk-010': {
    fast: require('../assets/audio/pk010_fast.mp3'),
    slow: require('../assets/audio/pk010_slow.mp3'),
  },
};

const studioAudioCache = new Map<string, boolean>();
let cacheWarmPromise: Promise<void> | null = null;

async function isNonSilentBundledAsset(source: AVPlaybackSource): Promise<boolean> {
  if (typeof source !== 'number') return false;
  try {
    const asset = Asset.fromModule(source);
    await asset.downloadAsync();
    if (!asset.localUri) return false;
    const info = await FileSystem.getInfoAsync(asset.localUri, { size: true });
    if (!info.exists || typeof info.size !== 'number') return false;
    return info.size !== SILENT_PLACEHOLDER_MP3_BYTES;
  } catch {
    return false;
  }
}

/** Probes bundled files once so studio drops are preferred without flipping the flag. */
export async function warmBundledAudioCache(): Promise<void> {
  if (!cacheWarmPromise) {
    cacheWarmPromise = (async () => {
      for (const [phraseId, pack] of Object.entries(LOCAL_AUDIO_MAP)) {
        const fastReal = await isNonSilentBundledAsset(pack.fast);
        const slowReal = await isNonSilentBundledAsset(pack.slow);
        studioAudioCache.set(`${phraseId}:fast`, fastReal);
        studioAudioCache.set(`${phraseId}:slow`, slowReal);
      }
    })();
  }
  await cacheWarmPromise;
}

/**
 * Resolves model audio: forced bundled flag, auto-detected studio files, or `null` (use TTS).
 */
export async function resolvePhraseAudio(
  id: string,
  speed: 'fast' | 'slow'
): Promise<AVPlaybackSource | null> {
  const pack = LOCAL_AUDIO_MAP[id];
  if (!pack) return null;
  const source = speed === 'fast' ? pack.fast : pack.slow;

  if (USE_BUNDLED_MP3) return source;

  await warmBundledAudioCache();
  const key = `${id}:${speed}`;
  return studioAudioCache.get(key) ? source : null;
}

/** @deprecated Use {@link resolvePhraseAudio} — kept for type re-exports only. */
export function getPhraseAudio(id: string, speed: 'fast' | 'slow'): AVPlaybackSource | null {
  if (!USE_BUNDLED_MP3) return null;
  const pack = LOCAL_AUDIO_MAP[id];
  if (!pack) return null;
  return speed === 'fast' ? pack.fast : pack.slow;
}