/**
 * Stage 5: AI Summarization & Entity Extraction (parallel worker)
 * Input:  data/pipeline/02_articles.json (+ existing 05_summaries.json cache)
 * Output: data/pipeline/05_summaries.json
 * Runs independently anytime, in parallel with ioc-extract and entity-match.
 */
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const DATA_DIR = path.join(ROOT, 'data', 'pipeline');
const ARTICLES_PATH = path.join(DATA_DIR, '02_articles.json');
const SUMMARIES_PATH = path.join(DATA_DIR, '05_summaries.json');
const STATUS_PATH = path.join(DATA_DIR, 'status.json');
const MODEL = 'gemini-3.5-flash-lite';
const BATCH_SIZE = 8;
const CONCURRENCY = 3;

function writeJsonAtomic(filePath: string, payload: unknown) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmp = `${filePath}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(payload, null, 2), 'utf8');
  fs.renameSync(tmp, filePath);
}

function recordStatus(ok: boolean, count: number, durationMs: number, message: string) {
  let cur: any = { stages: {} };
  try {
    if (fs.existsSync(STATUS_PATH)) cur = JSON.parse(fs.readFileSync(STATUS_PATH, 'utf8'));
  } catch {
    cur = { stages: {} };
  }
  cur.stages = cur.stages || {};
  cur.stages['ai-summarize'] = {
    lastRun: new Date().toISOString().slice(0, 19) + 'Z',
    ok,
    count,
    durationMs,
    message: message.slice(0, 300),
  };
  cur.updatedAt = new Date().toISOString().slice(0, 19) + 'Z';
  writeJsonAtomic(STATUS_PATH, cur);
}

async function callWithRetry<T>(fn: () => Promise<T>, tries = 3): Promise<T> {
  let lastErr: any;
  for (let i = 0; i < tries; i++) {
    try {
      return await fn();
    } catch (err: any) {
      lastErr = err;
      const msg = String(err?.message || err);
      const retryable = /429|RESOURCE_EXHAUSTED|503|UNAVAILABLE|timeout|ECONNRESET/i.test(msg);
      if (!retryable || i === tries - 1) throw err;
      await new Promise((r) => setTimeout(r, 3000 * Math.pow(2, i)));
    }
  }
  throw lastErr;
}

async function main() {
  const t0 = Date.now();
  if (!fs.existsSync(ARTICLES_PATH)) {
    recordStatus(false, 0, 0, 'Missing input 02_articles.json — run article-scrape first');
    console.error('[ai-summarize] ERROR: Missing 02_articles.json');
    process.exit(1);
  }
  if (!process.env.GEMINI_API_KEY) {
    recordStatus(false, 0, 0, 'GEMINI_API_KEY is not configured');
    console.error('[ai-summarize] ERROR: GEMINI_API_KEY not set');
    process.exit(1);
  }

  const articlesData = JSON.parse(fs.readFileSync(ARTICLES_PATH, 'utf8'));
  const articles: any[] = articlesData.articles || [];

  // Load existing cache (and seed from threat-blogs.json if cache is empty)
  let byArticle: Record<string, any> = {};
  if (fs.existsSync(SUMMARIES_PATH)) {
    try {
      byArticle = JSON.parse(fs.readFileSync(SUMMARIES_PATH, 'utf8')).byArticle || {};
    } catch {
      byArticle = {};
    }
  } else {
    const legacyPath = path.join(ROOT, 'public', 'assets', 'threat-blogs.json');
    if (fs.existsSync(legacyPath)) {
      try {
        const legacy = JSON.parse(fs.readFileSync(legacyPath, 'utf8'));
        for (const a of legacy.articles || []) {
          if (a.id && a.summarized && a.summary) {
            byArticle[a.id] = {
              summary: a.summary,
              category: a.category || 'Threat Intel',
              severity: a.severity || 'info',
              ransomwareGroups: a.ransomwareGroups || [],
              malware: a.malware || [],
              tools: a.tools || [],
              mentionedVictims: a.mentionedVictims || [],
              model: legacy.summaryModel || MODEL,
            };
          }
        }
      } catch {
        // ignore seed failure
      }
    }
  }

  const pending = articles.filter((a) => a.id && !byArticle[a.id]?.summary);
  let newlyDone = 0;
  let failed = 0;

  if (pending.length > 0) {
    const ai = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });

    const schema = {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          summary: { type: 'string' },
          category: {
            type: 'string',
            enum: ['Ransomware', 'Data Breach', 'APT / Espionage', 'Malware', 'Vulnerability', 'Supply Chain', 'Cloud / Identity', 'Tooling & C2', 'Advisory', 'Cybercrime', 'Threat Intel'],
          },
          severity: { type: 'string', enum: ['critical', 'high', 'medium', 'info'] },
          ransomwareGroups: { type: 'array', items: { type: 'string' } },
          threatActors: { type: 'array', items: { type: 'string' } },
          malware: { type: 'array', items: { type: 'string' } },
          tools: { type: 'array', items: { type: 'string' } },
          mentionedVictims: { type: 'array', items: { type: 'string' } },
        },
        required: ['id', 'summary', 'category', 'severity', 'ransomwareGroups', 'threatActors', 'malware', 'tools', 'mentionedVictims'],
      },
    };

    const batches: any[][] = [];
    for (let i = 0; i < pending.length; i += 10) {
      batches.push(pending.slice(i, i + 10));
    }

    let idx = 0;
    let doneBatches = 0;
    const worker = async () => {
      while (idx < batches.length) {
        const myIdx = idx++;
        const batch = batches[myIdx];
        const promptItems = batch.map((a) => ({
          id: a.id,
          source: a.source,
          title: a.title,
          date: a.date,
          text: String(a.text || a.excerpt || '').slice(0, 3000),
        }));
        try {
          const interaction = await callWithRetry(() =>
            ai.interactions.create({
              model: MODEL,
              system_instruction:
                'You are a CTI analyst covering ALL cyber incident types (data breaches, ransomware, APT espionage, supply-chain attacks, vulnerabilities, cloud/identity incidents, malware campaigns, cybercrime). ' +
                'For each article return a factual JSON entry strictly matching the schema. ' +
                'Summarize in 2-3 crisp sentences focusing on impact, incident type, attack vector, and key findings. ' +
                'Extract ONLY explicitly mentioned ransomware groups (ransomwareGroups), non-ransomware threat actors/APTs/breach/hacktivist groups (threatActors), ' +
                'malware families (malware), offensive/dual-use/C2 tools (tools, e.g., Artemis, ARTEX, Sliver, Cobalt Strike, Rclone, AnyDesk, Mimikatz, Impacket, Chisel), ' +
                'and specific victim/affected organizations (mentionedVictims). Return [] when none.',
              input: JSON.stringify(promptItems),
              response_format: { type: 'text', mime_type: 'application/json', schema },
              store: false,
            })
          );
          const parsed: any[] = JSON.parse(interaction.output_text?.trim() || '[]');
          for (const res of parsed) {
            if (res?.id && res?.summary) {
              byArticle[res.id] = {
                summary: String(res.summary).trim(),
                category: String(res.category || 'Threat Intel'),
                severity: ['critical', 'high', 'medium', 'info'].includes(res.severity) ? res.severity : 'info',
                ransomwareGroups: Array.isArray(res.ransomwareGroups) ? res.ransomwareGroups : [],
                threatActors: Array.isArray(res.threatActors) ? res.threatActors : [],
                malware: Array.isArray(res.malware) ? res.malware : [],
                tools: Array.isArray(res.tools) ? res.tools : [],
                mentionedVictims: Array.isArray(res.mentionedVictims) ? res.mentionedVictims : [],
                model: MODEL,
              };
              newlyDone++;
            }
          }
          doneBatches++;
          if (doneBatches % 5 === 0 || doneBatches === batches.length) {
            writeJsonAtomic(SUMMARIES_PATH, {
              stage: 'ai-summarize',
              input: 'data/pipeline/02_articles.json',
              model: MODEL,
              generatedAt: new Date().toISOString().slice(0, 19) + 'Z',
              count: Object.keys(byArticle).length,
              newlySummarized: newlyDone,
              failed,
              byArticle,
            });
            console.log(`[ai-summarize] Progress: ${doneBatches}/${batches.length} batches (${newlyDone} new, ${failed} failed)`);
          }
        } catch (err: any) {
          failed += batch.length;
          doneBatches++;
          console.warn(`[ai-summarize] Batch ${myIdx + 1}/${batches.length} failed: ${String(err?.message || err).slice(0, 140)}`);
        }
      }
    };

    await Promise.all(Array.from({ length: Math.min(4, batches.length) }, () => worker()));
  }

  const totalCount = Object.keys(byArticle).length;
  writeJsonAtomic(SUMMARIES_PATH, {
    stage: 'ai-summarize',
    input: 'data/pipeline/02_articles.json',
    model: MODEL,
    generatedAt: new Date().toISOString().slice(0, 19) + 'Z',
    count: totalCount,
    newlySummarized: newlyDone,
    failed,
    byArticle,
  });

  const dur = Date.now() - t0;
  const msg = pending.length === 0
    ? `All ${articles.length} articles already summarized (cached)`
    : `Summarized ${newlyDone} new articles (${totalCount} total cached${failed ? `, ${failed} failed` : ''})`;
  recordStatus(failed === 0 || newlyDone > 0, totalCount, dur, msg);
  console.log(`[ai-summarize] ${msg} (${dur}ms) -> 05_summaries.json`);
}

main().catch((err) => {
  recordStatus(false, 0, 0, String(err?.message || err));
  console.error('[ai-summarize] Fatal:', err);
  process.exit(1);
});
