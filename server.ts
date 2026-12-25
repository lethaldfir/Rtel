import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

function sanitizeText(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, ' ').trim().slice(0, maxLen);
}

async function startServer() {
  const app = express();

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/sync-breaches', async (_req, res) => {
    try {
      const upstream = await fetch('https://haveibeenpwned.com/api/v3/breaches', {
        headers: { 'User-Agent': 'LethalDFIR-Intel/1.0' },
      });
      if (!upstream.ok) {
        res.status(upstream.status).json({
          error: `Breach feed request failed (${upstream.status}).`,
        });
        return;
      }
      const raw = await upstream.json();
      if (!Array.isArray(raw)) {
        res.status(502).json({ error: 'Unexpected breach feed format.' });
        return;
      }
      const normalized = raw.map((h: any) => ({
        name: sanitizeText(h?.Title || h?.Name, 200),
        slug: sanitizeText(h?.Name, 160),
        rows: Number(h?.PwnCount) || 0,
        date: sanitizeText(h?.BreachDate, 10),
        verified: Boolean(h?.IsVerified),
        dataClasses: Array.isArray(h?.DataClasses)
          ? h.DataClasses.map((d: any) => sanitizeText(d, 80)).filter(Boolean)
          : [],
      }));
      res.json({ breaches: normalized, fetchedAt: new Date().toISOString() });
    } catch (err: any) {
      console.error('Breach sync error:', err?.message || err);
      res.status(502).json({ error: 'Could not reach HaveIBeenPwned breach feed.' });
    }
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`LethalDFIR server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
