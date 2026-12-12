# SpeakEZ Mobile (Expo SDK 51+)

Offline-first American English connected speech and reductions trainer.

## Quick Start

1. Install dependencies:
   ```bash
   npm install
   ```
2. Start Expo Go:
   ```bash
   npx expo start
   ```

## Audio Files (`assets/audio/`)
Placeholder silent `.mp3` files (`pk001_fast.mp3` through `pk006_slow.mp3`) are pre-generated in `assets/audio/`.
By default, `USE_BUNDLED_MP3` in `lib/audioMap.ts` is set to `false` so `expo-speech` plays audible American English immediately. Once you replace the files in `assets/audio/` with real voice recordings, set `USE_BUNDLED_MP3 = true`.
