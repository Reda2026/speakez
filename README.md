# SpeakEZ Mobile (Expo SDK 51+)

Offline-first American English **connected speech & reductions** trainer. Scores practice with **on-device speech-to-text** (Apple Speech / Android) and a **reduction-specific rubric** — no paid ELSA-style backend required.

## Quick Start

1. Install dependencies:
   ```bash
   npm install
   ```
2. For **offline reduction scoring**, use an **EAS dev/production build** (see [On-device STT](#on-device-stt-primary)). Expo Go does not ship the native speech module.
3. (Optional fallback) Copy `.env.example` → `.env` and set `EXPO_PUBLIC_ASR_PROXY_URL` if you host the Whisper proxy.
4. Start:
   ```bash
   npx expo start
   ```

## On-device STT (primary)

SpeakEZ transcribes your **local recording file** with [`expo-speech-recognition`](https://github.com/jamsch/expo-speech-recognition) (SDK 51: `0.2.25`), configured in `app.json`:

| Platform | Behavior |
|----------|----------|
| **iOS** | Apple Speech, `requiresOnDeviceRecognition: true` for file transcription |
| **Android 13+** | On-device model when installed; may prompt to download offline language pack |

Flow: **expo-av record** → `ExpoSpeechRecognitionModule.start({ audioSource: { uri } })` → **`lib/reductionScore.ts`** compares the transcript to the target `spoken` line + tone variants (wanna/gonna/didja normalization).

Mic waveform bars are **visual only** — there is **no** pronunciation percentage from microphone metering.

### EAS build

```bash
npx eas build --profile development --platform ios
# or android
```

Permissions are set via the `expo-speech-recognition` config plugin (mic + speech recognition).

## Cloud ASR (optional fallback)

If on-device STT fails, an optional **Whisper proxy** (`scripts/asr-proxy.example.mjs`) can transcribe audio server-side. The app applies the **same reduction rubric** — not legacy generic word-match only.

Keys stay on the server (`OPENAI_API_KEY`); the app only sees `EXPO_PUBLIC_ASR_PROXY_URL`.

## Studio audio (`assets/audio/`)

Silent MP3 placeholders for **35 phrases** (`pk001`–`pk035`, fast + slow). Default playback uses **expo-speech** TTS.

1. Drop studio MP3s under `assets/audio/` (see `npm run generate-audio` for slot names).
2. Non-silent files are **auto-preferred** (`lib/audioMap.ts`) without flipping `USE_BUNDLED_MP3`.

```bash
npm run generate-audio
```

## Competitive feature set

- **35+ reduction cards** across workplace / daily life / small talk / reactions
- **4-step loop**, shadow compare, optional auto-play model after record
- **Daily goal**, streak, badges, spaced repetition (**Review due** filter)
- **3-screen onboarding**

## Comparison (honest)

| | ELSA Speak | BoldVoice | SpeakEZ |
|---|------------|-----------|---------|
| Focus | Phonemes, general pronunciation | Coach audio, accent | **Reductions & connected speech** |
| Offline curriculum | Limited | Partial | **Full SQLite deck** |
| Offline scoring | Paid / proprietary | Subscription | **OS STT + reduction rubric** |
| Shadowing | Varies | Strong | **Built-in compare loop** |

We do **not** claim phoneme-level scoring parity with ELSA; we compete on **offline reductions depth + honest STT match**.

## Scripts

| Command | Purpose |
|---------|---------|
| `npm run typecheck` | TypeScript check |
| `npm run generate-audio` | Ensure placeholder MP3 slots exist |