import 'dotenv/config';
import http from 'http';
import path from 'path';
import fs from 'fs';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { getLibraryArchitectureMeta, STARTER_SALES_LIBRARY } from './src/data/salesLibrary.ts';
import { matchCustomerInput } from './src/utils/matchingEngine.ts';
import { buildCustomerUrduTranslation } from './src/utils/urduAndSummary.ts';

import { isGeminiConfigured, runPersonalAssistantTurn } from './src/server/gemini.ts';

const PORT = Number(process.env.PORT || 3000);
const ADMIN_EMAIL = 'ukusa2439@gmail.com';

function readFirebaseWebApiKey(): string {
  try {
    const raw = fs.readFileSync(path.resolve(process.cwd(), 'firebase-applet-config.json'), 'utf8');
    const parsed = JSON.parse(raw) as { apiKey?: string };
    return typeof parsed.apiKey === 'string' ? parsed.apiKey.trim() : '';
  } catch {
    return '';
  }
}

async function verifyAdminBearerToken(authHeader: string | undefined): Promise<{
  ok: boolean;
  status: number;
  error?: string;
}> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return { ok: false, status: 401, error: 'Missing admin authorization token.' };
  }
  const idToken = authHeader.slice('Bearer '.length).trim();
  if (!idToken || idToken.length > 4096) {
    return { ok: false, status: 401, error: 'Invalid authorization token.' };
  }
  const webApiKey = readFirebaseWebApiKey();
  if (!webApiKey) {
    return { ok: false, status: 500, error: 'Firebase configuration unavailable on server.' };
  }
  try {
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(webApiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );
    if (!resp.ok) {
      return { ok: false, status: 401, error: 'Unable to verify Firebase session.' };
    }
    const data = (await resp.json()) as {
      users?: Array<{ email?: string; emailVerified?: boolean }>;
    };
    const user = data.users?.[0];
    if (!user || !user.email || !user.emailVerified || user.email.toLowerCase() !== ADMIN_EMAIL) {
      return { ok: false, status: 403, error: 'Owner administrator account required.' };
    }
    return { ok: true, status: 200 };
  } catch {
    return { ok: false, status: 503, error: 'Authentication verification temporarily unavailable.' };
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  const httpServer = http.createServer(app);

  // --- LOCAL RULE-BASED API ROUTES (NO PAID AI APIS) ---

  app.get('/api/health', (_req, res) => {
    const meta = getLibraryArchitectureMeta();
    res.json({
      ok: true,
      mode: 'rule_based',
      paidApiRequired: false,
      personalGeminiConfigured: isGeminiConfigured(),
      libraryMeta: meta,
    });
  });

  app.post('/api/match', (req, res) => {
    const { message } = req.body ?? {};
    if (typeof message !== 'string' || !message.trim()) {
      res.status(400).json({ error: 'Message text is required.' });
      return;
    }
    const result = matchCustomerInput(message, STARTER_SALES_LIBRARY);
    const customerUrdu = buildCustomerUrduTranslation(message, result);
    res.json({
      ...result,
      customerUrduTranslation: customerUrdu,
    });
  });

  app.post('/api/personal-ai', async (req, res) => {
    const { message, languageMode, history } = req.body ?? {};
    if (typeof message !== 'string' || !message.trim() || message.trim().length > 4000) {
      res.status(400).json({ error: 'Message must be between 1 and 4000 characters.' });
      return;
    }

    if (!isGeminiConfigured()) {
      res.json({
        available: false,
        reason: 'gemini_not_configured',
      });
      return;
    }

    const authCheck = await verifyAdminBearerToken(req.headers.authorization);
    if (!authCheck.ok) {
      res.status(authCheck.status).json({ error: authCheck.error || 'Unauthorized.' });
      return;
    }

    const validLang =
      languageMode === 'ur' ||
      languageMode === 'en' ||
      languageMode === 'bilingual' ||
      languageMode === 'auto'
        ? languageMode
        : 'auto';

    const safeHistory: Array<{ role: 'owner' | 'assistant'; text: string }> = Array.isArray(history)
      ? history
          .slice(-10)
          .filter(
            (item): item is { role: 'owner' | 'assistant'; text: string } =>
              Boolean(item) &&
              (item.role === 'owner' || item.role === 'assistant') &&
              typeof item.text === 'string' &&
              item.text.trim().length > 0
          )
          .map((item) => ({
            role: item.role,
            text: item.text.trim().slice(0, 2000),
          }))
      : [];

    try {
      const replyText = await runPersonalAssistantTurn({
        history: safeHistory,
        message: message.trim(),
        languageMode: validLang,
      });
      res.json({
        available: true,
        replyText,
        engineMode: 'gemini_server',
        model: 'gemini-4-hydrogen',
      });
    } catch {
      res.status(502).json({
        available: false,
        reason: 'gemini_request_failed',
        error: 'Gemini server request failed; fell back to Local Bilingual Engine.',
      });
    }
  });

  // --- VITE / STATIC FRONTEND SERVING ---

  const isProd =
    process.env.NODE_ENV === 'production' && fs.existsSync(path.resolve(process.cwd(), 'dist'));
  if (isProd) {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        ws: { server: httpServer },
        hmr: process.env.DISABLE_HMR === 'true' ? false : { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`W LORD AI Rule-Based Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start W LORD AI server:', err);
  process.exit(1);
});
