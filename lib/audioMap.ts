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
  'pk-001': { fast: require('../assets/audio/pk001_fast.mp3'), slow: require('../assets/audio/pk001_slow.mp3') },
  'pk-002': { fast: require('../assets/audio/pk002_fast.mp3'), slow: require('../assets/audio/pk002_slow.mp3') },
  'pk-003': { fast: require('../assets/audio/pk003_fast.mp3'), slow: require('../assets/audio/pk003_slow.mp3') },
  'pk-004': { fast: require('../assets/audio/pk004_fast.mp3'), slow: require('../assets/audio/pk004_slow.mp3') },
  'pk-005': { fast: require('../assets/audio/pk005_fast.mp3'), slow: require('../assets/audio/pk005_slow.mp3') },
  'pk-006': { fast: require('../assets/audio/pk006_fast.mp3'), slow: require('../assets/audio/pk006_slow.mp3') },
  'pk-007': { fast: require('../assets/audio/pk007_fast.mp3'), slow: require('../assets/audio/pk007_slow.mp3') },
  'pk-008': { fast: require('../assets/audio/pk008_fast.mp3'), slow: require('../assets/audio/pk008_slow.mp3') },
  'pk-009': { fast: require('../assets/audio/pk009_fast.mp3'), slow: require('../assets/audio/pk009_slow.mp3') },
  'pk-010': { fast: require('../assets/audio/pk010_fast.mp3'), slow: require('../assets/audio/pk010_slow.mp3') },
  'pk-011': { fast: require('../assets/audio/pk011_fast.mp3'), slow: require('../assets/audio/pk011_slow.mp3') },
  'pk-012': { fast: require('../assets/audio/pk012_fast.mp3'), slow: require('../assets/audio/pk012_slow.mp3') },
  'pk-013': { fast: require('../assets/audio/pk013_fast.mp3'), slow: require('../assets/audio/pk013_slow.mp3') },
  'pk-014': { fast: require('../assets/audio/pk014_fast.mp3'), slow: require('../assets/audio/pk014_slow.mp3') },
  'pk-015': { fast: require('../assets/audio/pk015_fast.mp3'), slow: require('../assets/audio/pk015_slow.mp3') },
  'pk-016': { fast: require('../assets/audio/pk016_fast.mp3'), slow: require('../assets/audio/pk016_slow.mp3') },
  'pk-017': { fast: require('../assets/audio/pk017_fast.mp3'), slow: require('../assets/audio/pk017_slow.mp3') },
  'pk-018': { fast: require('../assets/audio/pk018_fast.mp3'), slow: require('../assets/audio/pk018_slow.mp3') },
  'pk-019': { fast: require('../assets/audio/pk019_fast.mp3'), slow: require('../assets/audio/pk019_slow.mp3') },
  'pk-020': { fast: require('../assets/audio/pk020_fast.mp3'), slow: require('../assets/audio/pk020_slow.mp3') },
  'pk-021': { fast: require('../assets/audio/pk021_fast.mp3'), slow: require('../assets/audio/pk021_slow.mp3') },
  'pk-022': { fast: require('../assets/audio/pk022_fast.mp3'), slow: require('../assets/audio/pk022_slow.mp3') },
  'pk-023': { fast: require('../assets/audio/pk023_fast.mp3'), slow: require('../assets/audio/pk023_slow.mp3') },
  'pk-024': { fast: require('../assets/audio/pk024_fast.mp3'), slow: require('../assets/audio/pk024_slow.mp3') },
  'pk-025': { fast: require('../assets/audio/pk025_fast.mp3'), slow: require('../assets/audio/pk025_slow.mp3') },
  'pk-026': { fast: require('../assets/audio/pk026_fast.mp3'), slow: require('../assets/audio/pk026_slow.mp3') },
  'pk-027': { fast: require('../assets/audio/pk027_fast.mp3'), slow: require('../assets/audio/pk027_slow.mp3') },
  'pk-028': { fast: require('../assets/audio/pk028_fast.mp3'), slow: require('../assets/audio/pk028_slow.mp3') },
  'pk-029': { fast: require('../assets/audio/pk029_fast.mp3'), slow: require('../assets/audio/pk029_slow.mp3') },
  'pk-030': { fast: require('../assets/audio/pk030_fast.mp3'), slow: require('../assets/audio/pk030_slow.mp3') },
  'pk-031': { fast: require('../assets/audio/pk031_fast.mp3'), slow: require('../assets/audio/pk031_slow.mp3') },
  'pk-032': { fast: require('../assets/audio/pk032_fast.mp3'), slow: require('../assets/audio/pk032_slow.mp3') },
  'pk-033': { fast: require('../assets/audio/pk033_fast.mp3'), slow: require('../assets/audio/pk033_slow.mp3') },
  'pk-034': { fast: require('../assets/audio/pk034_fast.mp3'), slow: require('../assets/audio/pk034_slow.mp3') },
  'pk-035': { fast: require('../assets/audio/pk035_fast.mp3'), slow: require('../assets/audio/pk035_slow.mp3') },
  'pk-036': { fast: require('../assets/audio/pk036_fast.mp3'), slow: require('../assets/audio/pk036_slow.mp3') },
  'pk-037': { fast: require('../assets/audio/pk037_fast.mp3'), slow: require('../assets/audio/pk037_slow.mp3') },
  'pk-038': { fast: require('../assets/audio/pk038_fast.mp3'), slow: require('../assets/audio/pk038_slow.mp3') },
  'pk-039': { fast: require('../assets/audio/pk039_fast.mp3'), slow: require('../assets/audio/pk039_slow.mp3') },
  'pk-040': { fast: require('../assets/audio/pk040_fast.mp3'), slow: require('../assets/audio/pk040_slow.mp3') },
  'pk-041': { fast: require('../assets/audio/pk041_fast.mp3'), slow: require('../assets/audio/pk041_slow.mp3') },
  'pk-042': { fast: require('../assets/audio/pk042_fast.mp3'), slow: require('../assets/audio/pk042_slow.mp3') },
  'pk-043': { fast: require('../assets/audio/pk043_fast.mp3'), slow: require('../assets/audio/pk043_slow.mp3') },
  'pk-044': { fast: require('../assets/audio/pk044_fast.mp3'), slow: require('../assets/audio/pk044_slow.mp3') },
  'pk-045': { fast: require('../assets/audio/pk045_fast.mp3'), slow: require('../assets/audio/pk045_slow.mp3') },
  'pk-046': { fast: require('../assets/audio/pk046_fast.mp3'), slow: require('../assets/audio/pk046_slow.mp3') },
  'pk-047': { fast: require('../assets/audio/pk047_fast.mp3'), slow: require('../assets/audio/pk047_slow.mp3') },
  'pk-048': { fast: require('../assets/audio/pk048_fast.mp3'), slow: require('../assets/audio/pk048_slow.mp3') },
  'pk-049': { fast: require('../assets/audio/pk049_fast.mp3'), slow: require('../assets/audio/pk049_slow.mp3') },
  'pk-050': { fast: require('../assets/audio/pk050_fast.mp3'), slow: require('../assets/audio/pk050_slow.mp3') },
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