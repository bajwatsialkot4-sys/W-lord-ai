import 'dotenv/config';
import http from 'http';
import path from 'path';
import fs from 'fs';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { getLibraryArchitectureMeta, STARTER_SALES_LIBRARY } from './src/data/salesLibrary.ts';
import { matchCustomerInput } from './src/utils/matchingEngine.ts';
import { buildCustomerUrduTranslation } from './src/utils/urduAndSummary.ts';

const PORT = Number(process.env.PORT || 3000);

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
