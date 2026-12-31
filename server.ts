import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';
import { attachMultiplayerServer } from './server/roomManager.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

// Audio TTS requires v1beta (SDK 3.0+ defaults to v1).
const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

type VoicePersona = 'sheru' | 'rival' | 'reply';

const PERSONA_CONFIG: Record<VoicePersona, { voice: string; style: string }> = {
  sheru: {
    voice: 'Charon',
    style:
      'Authentic, real-life mature Indian man in his 40s with a rich, deep, smoky chest-voice baritone hosting a packed live cricket auction on stage. Natural breathing, warm charisma, subtle grin, expressive pauses, conversational Hindi inflection, real crowd-stage energy — zero robotic cadence.',
  },
  rival: {
    voice: 'Fenrir',
    style:
      'Authentic, real-life Indian male franchise boss speaking lively, cheeky Hindi banter across the auction hall. Natural human breath, confident smirk, crisp conversational tone, playful warmth — sounds like a real person talking on a mic.',
  },
  reply: {
    voice: 'Puck',
    style:
      'Authentic, real-life charismatic young Indian man firing back a witty Hindi comeback with natural laughter in his voice, spontaneous timing, and genuine human energy.',
  },
};

const MAX_CACHE_ENTRIES = 200;
const TTS_TIMEOUT_MS = 12_000;
const TTS_COOLDOWN_MS = 60_000;
const MAX_COOLDOWN_MS = 24 * 60 * 60 * 1000;
const wavCache = new Map<string, Buffer>();
const inFlight = new Map<string, Promise<Buffer>>();
let ttsCooldownUntil = 0;
let ttsCooldownMessage = 'Daily voice limit reached. Add a billing-enabled key in Settings > Secrets for continuous voice.';
let lastLoggedCooldownUntil = 0;

function setCachedWav(key: string, buf: Buffer) {
  if (wavCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = wavCache.keys().next().value;
    if (oldestKey !== undefined) wavCache.delete(oldestKey);
  }
  wavCache.set(key, buf);
}

function isQuotaError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return /429|RESOURCE_EXHAUSTED/i.test(msg);
}

function parseRetryAfterMs(err: unknown): number {
  const msg = err instanceof Error ? err.message : String(err);
  const match = msg.match(/retry in\s+(?:(\d+)h)?(?:(\d+)m)?(?:(\d+(?:\.\d+)?)s)?/i);
  if (match && (match[1] || match[2] || match[3])) {
    const hours = Number(match[1] || 0);
    const mins = Number(match[2] || 0);
    const secs = Number(match[3] || 0);
    const totalMs = Math.round((hours * 3600 + mins * 60 + secs) * 1000);
    if (totalMs > 0) return Math.min(MAX_COOLDOWN_MS, totalMs);
  }
  return TTS_COOLDOWN_MS;
}

function recordQuotaCooldown(err: unknown) {
  const msg = err instanceof Error ? err.message : String(err);
  const retryMs = parseRetryAfterMs(err);
  ttsCooldownUntil = Math.max(ttsCooldownUntil, Date.now() + retryMs);
  if (/per day|free tier/i.test(msg)) {
    ttsCooldownMessage =
      'Free-tier daily voice limit reached (10/day). Select a billing-enabled key in Settings > Secrets for more voice lines.';
  } else {
    ttsCooldownMessage = 'Voice quota temporarily reached. Please try again shortly.';
  }
  if (ttsCooldownUntil !== lastLoggedCooldownUntil) {
    lastLoggedCooldownUntil = ttsCooldownUntil;
    console.warn(`[/api/tts] Cooldown active for ${Math.ceil(retryMs / 1000)}s: ${msg}`);
  }
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`${label} timed out after ${ms}ms`));
    }, ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}

async function synthesizeWithRetry(text: string, persona: VoicePersona): Promise<Buffer> {
  const cfg = PERSONA_CONFIG[persona];
  let lastErr: unknown;

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const request = audioAi.interactions.create(
        {
          model: 'gemini-3.8-flash-lite-tts',
          input: [
            {
              type: 'text',
              text,
              annotations: [
                {
                  type: 'speech_metadata',
                  style: cfg.style,
                },
              ],
            },
          ],
          response_format: { type: 'audio' },
          generation_config: {
            speech_config: [
              {
                language: 'hi-IN',
                voice: cfg.voice,
              },
            ],
          },
          store: false,
        },
        {
          timeout_ms: TTS_TIMEOUT_MS,
          retries: { strategy: 'none' },
        },
      );

      // Swallow late rejections if the timeout wins the race
      request.catch((lateErr) => {
        if (isQuotaError(lateErr)) {
          recordQuotaCooldown(lateErr);
        }
      });

      const interaction = await withTimeout(request, TTS_TIMEOUT_MS, 'TTS request');

      const audio = interaction.output_audio;
      if (!audio?.data) {
        throw new Error('Empty audio returned by TTS model');
      }
      return Buffer.from(audio.data, 'base64');
    } catch (err) {
      lastErr = err;
      if (isQuotaError(err)) {
        recordQuotaCooldown(err);
        break;
      }
      const msg = err instanceof Error ? err.message : String(err);
      const isRetryable = /500|502|503|UNAVAILABLE|overloaded/i.test(msg);
      if (!isRetryable || attempt === 1) break;
      await new Promise((r) => setTimeout(r, 450));
    }
  }

  throw lastErr;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '16kb' }));

  app.post('/api/tts', async (req: Request, res: Response) => {
    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({
        error: 'Voice API key is missing. Please check GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }

    const rawText = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    const rawPersona = typeof req.body?.persona === 'string' ? req.body.persona : 'sheru';
    const persona: VoicePersona =
      rawPersona === 'rival' || rawPersona === 'reply' ? rawPersona : 'sheru';

    if (!rawText || rawText.length > 320) {
      res.status(400).json({ error: 'Invalid TTS text.' });
      return;
    }

    const cacheKey = `${persona}::${rawText}`;
    const cached = wavCache.get(cacheKey);
    if (cached) {
      // Refresh LRU order
      wavCache.delete(cacheKey);
      wavCache.set(cacheKey, cached);
      res.setHeader('Content-Type', 'audio/wav');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.send(cached);
      return;
    }

    if (Date.now() < ttsCooldownUntil) {
      const retryAfterSec = Math.max(1, Math.ceil((ttsCooldownUntil - Date.now()) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      res.status(429).json({
        error: ttsCooldownMessage,
        retryAfterSec,
        quotaExhausted: true,
      });
      return;
    }

    try {
      let pending = inFlight.get(cacheKey);
      if (!pending) {
        pending = synthesizeWithRetry(rawText, persona).finally(() => {
          inFlight.delete(cacheKey);
        });
        inFlight.set(cacheKey, pending);
      }

      const wav = await pending;
      setCachedWav(cacheKey, wav);
      res.setHeader('Content-Type', 'audio/wav');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.send(wav);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'TTS generation failed';
      if (isQuotaError(err)) {
        recordQuotaCooldown(err);
        const retryAfterSec = Math.max(1, Math.ceil((ttsCooldownUntil - Date.now()) / 1000));
        res.setHeader('Retry-After', String(retryAfterSec));
        res.status(429).json({
          error: ttsCooldownMessage,
          retryAfterSec,
          quotaExhausted: true,
        });
      } else if (/timed out/i.test(message)) {
        console.warn('[/api/tts] Timeout:', message);
        res.status(504).json({ error: 'Voice service timed out. Please try again shortly.' });
      } else if (/403|PERMISSION_DENIED|API_KEY_INVALID/i.test(message)) {
        console.error('[/api/tts] Auth error:', message);
        res.status(403).json({
          error: 'Voice API key could not be authorized. Please check Settings > Secrets.',
        });
      } else {
        console.error('[/api/tts] Error:', message);
        res.status(502).json({ error: 'Could not generate voice audio right now.' });
      }
    }
  });

  const httpServer = http.createServer(app);

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: {
          server: httpServer,
          path: '/__vite_hmr',
        },
        watch: null,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(
      '/.well-known',
      express.static(path.join(distDir, '.well-known'), { dotfiles: 'allow' }),
    );
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  attachMultiplayerServer(httpServer);

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://localhost:${PORT} (with /ws multiplayer)`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
