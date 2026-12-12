/**
 * Example ASR proxy — NOT deployed with the app. Run on your own host (Fly, Railway, etc.)
 *
 * Env (server only):
 *   OPENAI_API_KEY       — Whisper transcription (/v1/transcribe)
 *   AZURE_SPEECH_KEY     — optional Azure pronunciation (/v1/pronounce)
 *   AZURE_SPEECH_REGION  — e.g. eastus
 *
 *   npm install express multer openai
 *   OPENAI_API_KEY=sk-... node scripts/asr-proxy.example.mjs
 *
 * POST /v1/transcribe  multipart "file" → { "text": "..." }
 * POST /v1/pronounce   multipart "file" + field referenceText → Azure-shaped JSON (see below)
 */

import express from 'express';
import multer from 'multer';
import OpenAI from 'openai';
import fs from 'fs';

const port = Number(process.env.PORT || 8787);
const openaiKey = process.env.OPENAI_API_KEY;
const azureKey = process.env.AZURE_SPEECH_KEY;
const azureRegion = process.env.AZURE_SPEECH_REGION;

const openai = openaiKey ? new OpenAI({ apiKey: openaiKey }) : null;
const upload = multer({ dest: '/tmp' });
const app = express();

app.get('/health', (_req, res) => {
  res.json({
    ok: true,
    whisper: Boolean(openai),
    azurePronunciation: Boolean(azureKey && azureRegion),
  });
});

app.post('/v1/transcribe', upload.single('file'), async (req, res) => {
  if (!openai) {
    res.status(503).json({ error: 'whisper_not_configured' });
    return;
  }
  if (!req.file?.path) {
    res.status(400).json({ error: 'missing file' });
    return;
  }
  try {
    const transcription = await openai.audio.transcriptions.create({
      file: fs.createReadStream(req.file.path),
      model: 'whisper-1',
      language: 'en',
    });
    res.json({ text: transcription.text ?? '' });
  } catch (err) {
    console.error(err);
    res.status(502).json({ error: 'transcription_failed' });
  } finally {
    fs.unlink(req.file.path, () => {});
  }
});

/**
 * Azure pronunciation assessment stub.
 * When AZURE_SPEECH_* is set, wire SDK here. Until then returns a deterministic mock
 * so the mobile client can exercise the same word-highlight UI.
 */
app.post('/v1/pronounce', upload.single('file'), async (req, res) => {
  const referenceText = String(req.body?.referenceText ?? '').trim();
  if (!req.file?.path) {
    res.status(400).json({ error: 'missing file' });
    return;
  }

  if (!azureKey || !azureRegion) {
    const words = referenceText
      .replace(/[^a-zA-Z'\s]/g, ' ')
      .split(/\s+/)
      .filter(Boolean)
      .map((word, idx) => ({
        word,
        accuracyScore: idx % 3 === 0 ? 62 : idx % 2 === 0 ? 88 : 74,
      }));
    res.json({
      text: referenceText,
      words,
      stub: true,
      message:
        'Set AZURE_SPEECH_KEY and AZURE_SPEECH_REGION for real phoneme scores. Mock drives UI today.',
    });
    fs.unlink(req.file.path, () => {});
    return;
  }

  try {
    // Integration point: call Azure Speech SDK pronunciation assessment with req.file.path
    // and map NBest[0].Words[].PronunciationAssessment.AccuracyScore → accuracyScore.
    res.status(501).json({
      error: 'azure_sdk_not_wired',
      hint: 'Install microsoft-cognitiveservices-speech-sdk and map scores to { word, accuracyScore }.',
    });
  } finally {
    fs.unlink(req.file.path, () => {});
  }
});

app.listen(port, () => {
  console.log(`ASR proxy listening on http://localhost:${port}`);
});