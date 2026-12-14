import 'dotenv/config';
import express from 'express';
import { GoogleGenAI } from '@google/genai';
import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { SCENES } from './src/video/timeline.ts';

const execFileAsync = promisify(execFile);

const PORT = Number(process.env.PORT || 3000);
const VOICE_NAME = 'Puck';
const VOICE_STYLE =
  'Friendly, energetic, clear Bangladeshi Bangla commercial narrator, brisk natural pacing';
const CACHE_DIR = path.join(os.tmpdir(), 'avado_tts_cache_v1');

// Dedicated TTS client with v1beta (required for speechMetadata & speechConfig)
const ttsAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

interface CachedSegment {
  sceneId: number;
  voStart: number;
  durationSec: number;
  audioBase64: string;
}

function getWavDurationSeconds(wavBuffer: Buffer): number {
  if (wavBuffer.length <= 44) return 0;
  // Gemini 3.8 TTS unary output: 24kHz, mono, 16-bit PCM (48,000 bytes/sec)
  const sampleRate = wavBuffer.readUInt32LE(24) || 24000;
  const channels = wavBuffer.readUInt16LE(22) || 1;
  const bitsPerSample = wavBuffer.readUInt16LE(34) || 16;
  const byteRate = sampleRate * channels * (bitsPerSample / 8);
  const dataBytes = wavBuffer.length - 44;
  return byteRate > 0 ? dataBytes / byteRate : 0;
}

async function trimAndFitWav(
  wavBuffer: Buffer,
  maxDurationSec: number,
): Promise<{ buffer: Buffer; durationSec: number }> {
  const id = crypto.randomUUID();
  const inPath = path.join(os.tmpdir(), `vo_in_${id}.wav`);
  const trimmedPath = path.join(os.tmpdir(), `vo_trim_${id}.wav`);
  const outPath = path.join(os.tmpdir(), `vo_fit_${id}.wav`);

  try {
    await fs.writeFile(inPath, wavBuffer);
    // Trim leading/trailing dead silence lightly so scene cues hit accurately
    await execFileAsync('ffmpeg', [
      '-y',
      '-i',
      inPath,
      '-af',
      'silenceremove=start_periods=1:start_silence=0.04:start_threshold=-42dB,areverse,silenceremove=start_periods=1:start_silence=0.06:start_threshold=-42dB,areverse',
      trimmedPath,
    ]);

    const trimmedBuf = await fs.readFile(trimmedPath);
    const trimmedDur = getWavDurationSeconds(trimmedBuf);

    if (trimmedDur > maxDurationSec && maxDurationSec > 0.5) {
      const ratio = Math.min(1.42, Math.max(1.02, trimmedDur / maxDurationSec));
      await execFileAsync('ffmpeg', [
        '-y',
        '-i',
        trimmedPath,
        '-filter:a',
        `atempo=${ratio.toFixed(4)}`,
        outPath,
      ]);
      const fittedBuf = await fs.readFile(outPath);
      return {
        buffer: fittedBuf,
        durationSec: getWavDurationSeconds(fittedBuf),
      };
    }

    return {
      buffer: trimmedBuf,
      durationSec: trimmedDur,
    };
  } catch {
    return {
      buffer: wavBuffer,
      durationSec: getWavDurationSeconds(wavBuffer),
    };
  } finally {
    await Promise.allSettled([
      fs.unlink(inPath),
      fs.unlink(trimmedPath),
      fs.unlink(outPath),
    ]);
  }
}

async function generateSceneVoiceover(sceneIndex: number): Promise<CachedSegment> {
  const scene = SCENES[sceneIndex];
  const hash = crypto
    .createHash('sha256')
    .update(`${VOICE_NAME}:${VOICE_STYLE}:${scene.id}:${scene.voText}`)
    .digest('hex')
    .slice(0, 16);

  await fs.mkdir(CACHE_DIR, { recursive: true });
  const cacheJsonPath = path.join(CACHE_DIR, `scene_${scene.id}_${hash}.json`);

  try {
    const cachedRaw = await fs.readFile(cacheJsonPath, 'utf8');
    return JSON.parse(cachedRaw) as CachedSegment;
  } catch {
    // Cache miss — generate via Gemini TTS
  }

  const response = await ttsAi.models.generateContent({
    model: 'gemini-3.8-flash-lite-tts',
    contents: [
      {
        role: 'user',
        parts: [
          {
            text: scene.voText,
            speechMetadata: {
              style: VOICE_STYLE,
            },
          },
        ],
      },
    ],
    config: {
      responseModalities: ['AUDIO'],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: {
            voiceName: VOICE_NAME,
          },
        },
      },
    },
  });

  const base64Audio =
    response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
  if (!base64Audio) {
    throw new Error(`No audio returned for scene ${scene.id}`);
  }

  const rawWav = Buffer.from(base64Audio, 'base64');
  const maxWindow = Math.max(0.8, scene.voMaxEnd - scene.voStart);
  const fitted = await trimAndFitWav(rawWav, maxWindow);

  const segment: CachedSegment = {
    sceneId: scene.id,
    voStart: scene.voStart,
    durationSec: fitted.durationSec,
    audioBase64: fitted.buffer.toString('base64'),
  };

  await fs.writeFile(cacheJsonPath, JSON.stringify(segment), 'utf8');
  return segment;
}

let inFlightGeneration: Promise<CachedSegment[]> | null = null;

async function startServer() {
  const app = express();

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, ttsConfigured: Boolean(process.env.GEMINI_API_KEY) });
  });

  app.post('/api/tts/voiceover', async (_req, res) => {
    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error:
          'GEMINI_API_KEY is not configured in Secrets. Configure it to generate the Bangla voiceover.',
      });
      return;
    }

    try {
      if (!inFlightGeneration) {
        inFlightGeneration = (async () => {
          const results: CachedSegment[] = [];
          for (let i = 0; i < SCENES.length; i++) {
            results.push(await generateSceneVoiceover(i));
          }
          return results;
        })().finally(() => {
          inFlightGeneration = null;
        });
      }

      const segments = await inFlightGeneration;
      res.json({
        voiceName: VOICE_NAME,
        segments,
      });
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Failed to generate voiceover';
      res.status(500).json({ error: message });
    }
  });

  app.post(
    '/api/export/mp4',
    express.raw({
      type: ['video/webm', 'application/octet-stream'],
      limit: '150mb',
    }),
    async (req, res) => {
      if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
        res.status(400).json({ error: 'Empty video payload' });
        return;
      }

      const id = crypto.randomUUID();
      const inWebm = path.join(os.tmpdir(), `avado_export_${id}.webm`);
      const outMp4 = path.join(os.tmpdir(), `avado_export_${id}.mp4`);

      try {
        await fs.writeFile(inWebm, req.body);
        await execFileAsync('ffmpeg', [
          '-y',
          '-i',
          inWebm,
          '-c:v',
          'libx264',
          '-preset',
          'fast',
          '-crf',
          '19',
          '-pix_fmt',
          'yuv420p',
          '-c:a',
          'aac',
          '-b:a',
          '192k',
          '-movflags',
          '+faststart',
          '-t',
          '40',
          outMp4,
        ]);

        const mp4Bytes = await fs.readFile(outMp4);
        res.setHeader('Content-Type', 'video/mp4');
        res.setHeader(
          'Content-Disposition',
          'attachment; filename="avado-tech-promo-bn.mp4"',
        );
        res.send(mp4Bytes);
      } catch (err: unknown) {
        const message =
          err instanceof Error ? err.message : 'MP4 conversion failed';
        res.status(500).json({ error: message });
      } finally {
        await Promise.allSettled([fs.unlink(inWebm), fs.unlink(outMp4)]);
      }
    },
  );

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Avado Tech Promo Studio listening on http://localhost:${PORT}`);
  });
}

startServer();
