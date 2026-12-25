import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { createServer as createViteServer } from 'vite';

const execFileAsync = promisify(execFile);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const PIPELINE_DIR = path.resolve(__dirname, 'data', 'pipeline');
const BLOGS_PATH = path.resolve(__dirname, 'public', 'assets', 'threat-blogs.json');
const STATUS_PATH = path.join(PIPELINE_DIR, 'status.json');
const RUNNER_SCRIPT = path.resolve(__dirname, 'scripts', 'run_pipeline.py');

interface StageDef {
  id: string;
  label: string;
  wave: number;
  runtime: 'Python 3.11' | 'Gemini Flash Lite';
  input: string;
  output: string;
  outputFile: string;
  description: string;
  command: string;
}

const STAGE_DEFS: StageDef[] = [
  {
    id: 'rss-fetch',
    label: 'Fetch RSS Feeds',
    wave: 1,
    runtime: 'Python 3.11',
    input: '13 curated security RSS/Atom feeds',
    output: 'data/pipeline/01_rss_items.json',
    outputFile: path.join(PIPELINE_DIR, '01_rss_items.json'),
    description: 'Fetches all 13 feeds in parallel and deduplicates newest articles.',
    command: 'npm run pipeline:rss',
  },
  {
    id: 'article-scrape',
    label: 'Scrape Article Bodies',
    wave: 2,
    runtime: 'Python 3.11',
    input: 'data/pipeline/01_rss_items.json',
    output: 'data/pipeline/02_articles.json',
    outputFile: path.join(PIPELINE_DIR, '02_articles.json'),
    description: 'Downloads full HTML articles in parallel and strips scripts/markup.',
    command: 'npm run pipeline:scrape',
  },
  {
    id: 'ioc-extract',
    label: 'Extract IOCs',
    wave: 3,
    runtime: 'Python 3.11',
    input: 'data/pipeline/02_articles.json',
    output: 'data/pipeline/03_iocs.json',
    outputFile: path.join(PIPELINE_DIR, '03_iocs.json'),
    description: 'Refangs and extracts URLs, domains, public IPs, hashes, CVEs, MITRE, emails & wallets.',
    command: 'npm run pipeline:iocs',
  },
  {
    id: 'entity-match',
    label: 'Match Groups, Tools & Victims',
    wave: 3,
    runtime: 'Python 3.11',
    input: '02_articles.json + snapshot-latest.json.gz',
    output: 'data/pipeline/04_entities.json',
    outputFile: path.join(PIPELINE_DIR, '04_entities.json'),
    description: 'Matches 454 ransomware groups, malware, tools (incl. Artemis/ARTEX) & victim domains.',
    command: 'npm run pipeline:entities',
  },
  {
    id: 'ai-summarize',
    label: 'AI Summary & Entities',
    wave: 3,
    runtime: 'Gemini Flash Lite',
    input: '02_articles.json + 05_summaries.json cache',
    output: 'data/pipeline/05_summaries.json',
    outputFile: path.join(PIPELINE_DIR, '05_summaries.json'),
    description: 'Summarizes new articles in parallel batches and extracts groups, malware, tools & victims.',
    command: 'npm run pipeline:summarize',
  },
  {
    id: 'merge-publish',
    label: 'Merge & Publish',
    wave: 4,
    runtime: 'Python 3.11',
    input: '02_articles + 03_iocs + 04_entities + 05_summaries',
    output: 'public/assets/threat-blogs.json',
    outputFile: BLOGS_PATH,
    description: 'Combines all available stage outputs, links victim names & publishes to the app.',
    command: 'npm run pipeline:merge',
  },
];

const STAGE_BY_ID = new Map(STAGE_DEFS.map((s) => [s.id, s]));
const runningStages = new Set<string>();
let fullRunActive = false;

function sanitizeText(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, ' ').trim().slice(0, maxLen);
}

function readPipelineStatus() {
  let saved: any = { stages: {}, updatedAt: null };
  try {
    if (fs.existsSync(STATUS_PATH)) {
      saved = JSON.parse(fs.readFileSync(STATUS_PATH, 'utf8'));
    }
  } catch {
    saved = { stages: {}, updatedAt: null };
  }

  const stages = STAGE_DEFS.map((def) => {
    let fileBytes = 0;
    let fileMtime: string | null = null;
    if (fs.existsSync(def.outputFile)) {
      const st = fs.statSync(def.outputFile);
      fileBytes = st.size;
      fileMtime = st.mtime.toISOString().slice(0, 19) + 'Z';
    }
    const meta = saved?.stages?.[def.id] || null;
    return {
      id: def.id,
      label: def.label,
      wave: def.wave,
      runtime: def.runtime,
      input: def.input,
      output: def.output,
      description: def.description,
      command: def.command,
      running: runningStages.has(def.id) || (fullRunActive && def.id !== 'none'),
      fileExists: fileBytes > 0,
      fileBytes,
      fileMtime,
      lastRun: meta?.lastRun || fileMtime,
      ok: meta?.ok ?? fileBytes > 0,
      count: meta?.count ?? null,
      durationMs: meta?.durationMs ?? null,
      message: meta?.message || '',
    };
  });

  return {
    updatedAt: saved?.updatedAt || null,
    fullRunActive,
    runningStages: [...runningStages],
    stages,
  };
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

  app.get('/api/threat-blogs', (_req, res) => {
    if (!fs.existsSync(BLOGS_PATH)) {
      res.json({ asOf: null, sources: [], stats: null, articles: [] });
      return;
    }
    try {
      const data = JSON.parse(fs.readFileSync(BLOGS_PATH, 'utf8'));
      res.setHeader('Cache-Control', 'no-store');
      res.json(data);
    } catch (err: any) {
      console.error('Read threat blogs error:', err?.message || err);
      res.status(500).json({ error: 'Could not read threat blogs dataset.' });
    }
  });

  // Backwards-compatible full parallel sync endpoint
  app.post('/api/threat-blogs/sync', async (_req, res) => {
    if (fullRunActive || runningStages.size > 0) {
      res.status(409).json({ error: 'A pipeline run is already in progress. Please wait a moment.' });
      return;
    }
    fullRunActive = true;
    try {
      await execFileAsync('python3', [RUNNER_SCRIPT], {
        cwd: __dirname,
        timeout: 180_000,
        maxBuffer: 8 * 1024 * 1024,
        env: process.env,
      });
      const data = JSON.parse(fs.readFileSync(BLOGS_PATH, 'utf8'));
      res.json(data);
    } catch (err: any) {
      console.error('Threat blog sync error:', err?.message || err);
      res.status(500).json({ error: 'Pipeline sync failed. Existing briefings were preserved.' });
    } finally {
      fullRunActive = false;
    }
  });

  app.get('/api/pipeline/status', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(readPipelineStatus());
  });

  app.get('/api/pipeline/output/:stageId', (req, res) => {
    const def = STAGE_BY_ID.get(req.params.stageId);
    if (!def) {
      res.status(404).json({ error: 'Unknown pipeline stage.' });
      return;
    }
    if (!fs.existsSync(def.outputFile)) {
      res.status(404).json({ error: 'Stage output file does not exist yet.' });
      return;
    }
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${path.basename(def.outputFile)}"`);
    res.setHeader('Cache-Control', 'no-store');
    fs.createReadStream(def.outputFile).pipe(res);
  });

  app.post('/api/pipeline/run/:target', async (req, res) => {
    const target = req.params.target;
    const isComposite = target === 'daily' || target === 'wave3' || target === 'python-only';
    if (!isComposite && !STAGE_BY_ID.has(target)) {
      res.status(400).json({ error: 'Unknown pipeline target.' });
      return;
    }

    if (isComposite) {
      if (fullRunActive || runningStages.size > 0) {
        res.status(409).json({ error: 'Another pipeline job is already running.' });
        return;
      }
      fullRunActive = true;
      const args = [RUNNER_SCRIPT];
      if (target === 'wave3') args.push('--wave3');
      if (target === 'python-only') args.push('--skip-ai');
      try {
        const { stdout } = await execFileAsync('python3', args, {
          cwd: __dirname,
          timeout: 180_000,
          maxBuffer: 8 * 1024 * 1024,
          env: process.env,
        });
        res.json({ ok: true, target, status: readPipelineStatus(), log: stdout.slice(-2000) });
      } catch (err: any) {
        console.error(`Pipeline ${target} error:`, err?.message || err);
        res.status(500).json({
          error: `Pipeline (${target}) failed. Previous stage outputs were preserved.`,
          status: readPipelineStatus(),
        });
      } finally {
        fullRunActive = false;
      }
      return;
    }

    // Independent single-stage run — multiple Wave 3 stages CAN run simultaneously!
    if (fullRunActive || runningStages.has(target)) {
      res.status(409).json({ error: `Stage "${target}" is already running.` });
      return;
    }
    runningStages.add(target);
    try {
      const { stdout } = await execFileAsync('python3', [RUNNER_SCRIPT, '--stage', target], {
        cwd: __dirname,
        timeout: 180_000,
        maxBuffer: 8 * 1024 * 1024,
        env: process.env,
      });
      res.json({ ok: true, target, status: readPipelineStatus(), log: stdout.slice(-2000) });
    } catch (err: any) {
      console.error(`Stage ${target} error:`, err?.message || err);
      res.status(500).json({
        error: `Stage "${target}" failed. Check its input file and try again.`,
        status: readPipelineStatus(),
      });
    } finally {
      runningStages.delete(target);
    }
  });

  // Optional daily background schedule when DAILY_PIPELINE_ENABLED=true
  if (process.env.DAILY_PIPELINE_ENABLED === 'true') {
    const TWENTY_FOUR_HOURS = 24 * 60 * 60 * 1000;
    setInterval(() => {
      if (fullRunActive || runningStages.size > 0) return;
      fullRunActive = true;
      execFileAsync('python3', [RUNNER_SCRIPT], {
        cwd: __dirname,
        timeout: 180_000,
        maxBuffer: 8 * 1024 * 1024,
        env: process.env,
      })
        .catch((err) => console.error('Scheduled daily pipeline error:', err?.message || err))
        .finally(() => {
          fullRunActive = false;
        });
    }, TWENTY_FOUR_HOURS).unref();
  }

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
