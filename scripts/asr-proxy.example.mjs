/**
 * Example ASR proxy — NOT deployed with the app. Run on your own host (Fly, Railway, etc.)
 * and point the mobile app at it with EXPO_PUBLIC_ASR_PROXY_URL.
 *
 * Requires: Node 18+, OPENAI_API_KEY in the server environment (never in the Expo app).
 *
 *   npm install express multer openai
 *   OPENAI_API_KEY=sk-... node scripts/asr-proxy.example.mjs
 *
 * POST /v1/transcribe  multipart field "file" → { "text": "..." }
 */

import express from 'express';
import multer from 'multer';
import OpenAI from 'openai';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { randomUUID } from 'node:crypto';

const port = Number(process.env.PORT || 8787);
const apiKey = process.env.OPENAI_API_KEY;

if (!apiKey) {
  console.error('Set OPENAI_API_KEY on the server before running this proxy.');
  process.exit(1);
}

const openai = new OpenAI({ apiKey });
const upload = multer({
  storage: multer.diskStorage({
    destination: os.tmpdir(),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname || '') || '.m4a';
      cb(null, `speakez-${randomUUID()}${ext}`);
    },
  }),
});
const app = express();

app.get('/health', (_req, res) => {
  res.json({ ok: true });
});

app.post('/v1/transcribe', upload.single('file'), async (req, res) => {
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

app.listen(port, () => {
  console.log(`ASR proxy listening on http://localhost:${port}`);
});