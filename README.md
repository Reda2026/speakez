# SpeakEZ Mobile (Expo SDK 51+)

Offline-first American English connected speech and reductions trainer. Optional cloud speech scoring when you host a thin ASR proxy.

## Quick Start

1. Install dependencies:
   ```bash
   npm install
   ```
2. (Optional) Copy `.env.example` → `.env` and set `EXPO_PUBLIC_ASR_PROXY_URL` if you run the ASR proxy.
3. Start Expo Go:
   ```bash
   npx expo start
   ```

## Studio audio (`assets/audio/`)

SpeakEZ ships **silent MP3 placeholders** for every phrase (`pk001`–`pk010`, fast + slow). By default the app uses **expo-speech** so learners hear real American English without studio files.

### Drop in your recordings

1. Record or export **20 MP3s** (fast + slow for each phrase id), named exactly:
   - `pk001_fast.mp3`, `pk001_slow.mp3`, … through `pk010_slow.mp3`
2. Replace the files under `assets/audio/` (same names).
3. Either:
   - Set `USE_BUNDLED_MP3 = true` in `lib/audioMap.ts`, **or**
   - Leave it `false` — the app **auto-detects** non-silent files (size ≠ silent placeholder) and prefers your studio audio without changing code.

Regenerate missing placeholder slots only (will not overwrite existing files):

```bash
npm run generate-audio
```

**Slow** files power the shadowing loop; **fast** files match natural pacing.

## Cloud pronunciation scoring (optional)

Provider API keys must **not** live in the mobile app. SpeakEZ uses **OpenAI Whisper** (transcript) + **offline word-match scoring** against the target phrase, via a **proxy you host**:

1. Deploy `scripts/asr-proxy.example.mjs` on your server with `OPENAI_API_KEY` in server env only.
2. Set `EXPO_PUBLIC_ASR_PROXY_URL` in `.env` (see `.env.example`).
3. After each recording, the app POSTs audio to `{PROXY}/v1/transcribe` and shows a word-match percentage.

Without the proxy, feedback stays honest: **rhythm/mic levels** + **Shadow compare** (model then you).

Tradeoffs vs Azure Speech pronunciation assessment are documented in the Project store: `docs/speakez-asr-tradeoffs.md`.

## Scripts

| Command | Purpose |
|---------|---------|
| `npm run typecheck` | TypeScript check |
| `npm run generate-audio` | Ensure placeholder MP3 slots exist |