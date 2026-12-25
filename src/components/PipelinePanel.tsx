import React, { useState, useEffect, useCallback } from 'react';
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription } from '@/components/ui/alert';
import {
  Play,
  RefreshCw,
  Download,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  Layers,
  Terminal,
  Cpu,
  Sparkles,
  FileJson
} from 'lucide-react';

interface PipelineStageStatus {
  id: string;
  label: string;
  wave: number;
  runtime: 'Python 3.11' | 'Gemini Flash Lite';
  input: string;
  output: string;
  description: string;
  command: string;
  running: boolean;
  fileExists: boolean;
  fileBytes: number;
  fileMtime: string | null;
  lastRun: string | null;
  ok: boolean;
  count: number | null;
  durationMs: number | null;
  message: string;
}

interface PipelineStatusResponse {
  updatedAt: string | null;
  fullRunActive: boolean;
  runningStages: string[];
  stages: PipelineStageStatus[];
}

interface PipelinePanelProps {
  onPublished: () => void;
}

function fmtBytes(bytes: number): string {
  if (!bytes) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function fmtDur(ms: number | null): string {
  if (ms == null) return '—';
  if (ms < 1000) return `${ms} ms`;
  return `${(ms / 1000).toFixed(1)} s`;
}

function fmtWhen(iso: string | null): string {
  if (!iso) return 'Never';
  try {
    return new Date(iso).toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  } catch {
    return iso.slice(0, 16).replace('T', ' ');
  }
}

const WAVE_META: Record<number, { title: string; badge: string }> = {
  1: { title: 'Wave 1 · Feed Ingestion', badge: '13 feeds in parallel' },
  2: { title: 'Wave 2 · Article Scraping', badge: 'Parallel HTML fetch' },
  3: { title: 'Wave 3 · Parallel Analysis Fan-Out', badge: 'All 3 run simultaneously' },
  4: { title: 'Wave 4 · Merge & Publish', badge: 'Outputs live app JSON' }
};

export function PipelinePanel({ onPublished }: PipelinePanelProps) {
  const [status, setStatus] = useState<PipelineStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyTargets, setBusyTargets] = useState<Set<string>>(new Set());
  const [notice, setNotice] = useState<{ kind: 'error' | 'ok'; text: string } | null>(null);

  const loadStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/pipeline/status', { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json: PipelineStatusResponse = await res.json();
      setStatus(json);
    } catch (e: any) {
      setNotice({ kind: 'error', text: e?.message || 'Could not load pipeline status.' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  const runTarget = useCallback(
    async (target: string, label: string) => {
      setNotice(null);
      setBusyTargets((prev) => {
        const next = new Set(prev);
        next.add(target);
        return next;
      });
      try {
        const res = await fetch(`/api/pipeline/run/${encodeURIComponent(target)}`, {
          method: 'POST'
        });
        const body = await res.json().catch(() => ({}));
        if (body?.status) setStatus(body.status);
        if (!res.ok) {
          throw new Error(body?.error || `Failed (${res.status})`);
        }
        setNotice({ kind: 'ok', text: `${label} completed.` });
        if (target === 'daily' || target === 'wave3' || target === 'python-only' || target === 'merge-publish') {
          onPublished();
        }
      } catch (e: any) {
        setNotice({ kind: 'error', text: e?.message || `${label} failed.` });
      } finally {
        setBusyTargets((prev) => {
          const next = new Set(prev);
          next.delete(target);
          return next;
        });
        void loadStatus();
      }
    },
    [loadStatus, onPublished]
  );

  const isCompositeBusy =
    Boolean(status?.fullRunActive) ||
    busyTargets.has('daily') ||
    busyTargets.has('wave3') ||
    busyTargets.has('python-only');

  const stages = status?.stages || [];
  const waves = [1, 2, 3, 4];

  return (
    <div className="space-y-4">
      {/* Control Header */}
      <Card>
        <CardHeader className="pb-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <CardTitle className="text-base flex items-center gap-2">
              <Layers className="size-4 text-primary" />
              Modular Parallel Pipeline
            </CardTitle>
            <CardDescription className="text-xs mt-0.5">
              Every stage reads its own input JSON, writes its own output JSON, and can run
              independently—or together as a parallel daily pipeline.
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              className="h-8 text-xs gap-1.5"
              onClick={() => void runTarget('python-only', 'Python-only pipeline')}
              disabled={isCompositeBusy}
              title="Run RSS, scrape, IOCs, entities & merge with zero AI API calls"
            >
              <Cpu className={`size-3.5 ${busyTargets.has('python-only') ? 'animate-spin' : ''}`} />
              Python-Only
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="h-8 text-xs gap-1.5"
              onClick={() => void runTarget('wave3', 'Parallel analysis wave')}
              disabled={isCompositeBusy}
              title="Re-run IOCs, Entities & AI Summary simultaneously, then merge"
            >
              <RefreshCw className={`size-3.5 ${busyTargets.has('wave3') ? 'animate-spin' : ''}`} />
              Run Wave 3 Parallel
            </Button>
            <Button
              variant="default"
              size="sm"
              className="h-8 text-xs gap-1.5"
              onClick={() => void runTarget('daily', 'Full daily pipeline')}
              disabled={isCompositeBusy}
            >
              <Play className={`size-3.5 ${busyTargets.has('daily') ? 'animate-pulse' : ''}`} />
              {busyTargets.has('daily') ? 'Running Daily Pipeline…' : 'Run Daily Pipeline'}
            </Button>
          </div>
        </CardHeader>
      </Card>

      {notice && (
        <Alert variant={notice.kind === 'error' ? 'destructive' : 'default'} className="py-2">
          {notice.kind === 'error' ? (
            <AlertCircle className="size-4" />
          ) : (
            <CheckCircle2 className="size-4 text-emerald-600" />
          )}
          <AlertDescription className="text-xs">{notice.text}</AlertDescription>
        </Alert>
      )}

      {loading ? (
        <div className="text-xs text-muted-foreground py-8 text-center">Loading pipeline status…</div>
      ) : (
        <div className="space-y-4">
          {waves.map((wave) => {
            const waveStages = stages.filter((s) => s.wave === wave);
            const meta = WAVE_META[wave];
            return (
              <div key={wave} className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold text-foreground">{meta.title}</span>
                  <Badge variant="outline" className="rounded-sm text-[10px] px-1.5 py-0 font-normal">
                    {meta.badge}
                  </Badge>
                </div>

                <div
                  className={`grid gap-3 ${
                    wave === 3 ? 'grid-cols-1 lg:grid-cols-3' : 'grid-cols-1'
                  }`}
                >
                  {waveStages.map((st) => {
                    const isRunning = st.running || busyTargets.has(st.id) || isCompositeBusy;
                    const isGemini = st.runtime === 'Gemini Flash Lite';
                    return (
                      <Card key={st.id} className="flex flex-col">
                        <CardHeader className="pb-2 space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <CardTitle className="text-sm truncate">{st.label}</CardTitle>
                              <Badge
                                variant="outline"
                                className={`rounded-sm text-[10px] px-1.5 py-0 gap-1 shrink-0 ${
                                  isGemini
                                    ? 'border-purple-500/30 bg-purple-500/10 text-purple-700 dark:text-purple-300'
                                    : 'border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300'
                                }`}
                              >
                                {isGemini ? <Sparkles className="size-2.5" /> : <Cpu className="size-2.5" />}
                                {st.runtime}
                              </Badge>
                            </div>
                            <Badge
                              variant={st.ok ? 'outline' : 'destructive'}
                              className={`rounded-sm text-[10px] px-1.5 py-0 shrink-0 ${
                                st.running || busyTargets.has(st.id)
                                  ? 'border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                  : st.ok && st.fileExists
                                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                                    : ''
                              }`}
                            >
                              {st.running || busyTargets.has(st.id)
                                ? 'Running'
                                : st.ok && st.fileExists
                                  ? 'Ready'
                                  : 'Pending'}
                            </Badge>
                          </div>
                          <CardDescription className="text-xs leading-snug">
                            {st.description}
                          </CardDescription>
                        </CardHeader>

                        <CardContent className="pt-0 mt-auto space-y-2.5">
                          {/* Input -> Output */}
                          <div className="bg-muted/40 border rounded-sm p-2 text-[11px] font-mono space-y-1">
                            <div className="flex items-start gap-1.5 text-muted-foreground">
                              <span className="font-semibold text-foreground shrink-0">IN:</span>
                              <span className="break-all">{st.input}</span>
                            </div>
                            <div className="flex items-start gap-1.5 text-muted-foreground">
                              <ArrowRight className="size-3 mt-0.5 shrink-0 text-primary" />
                              <span className="font-semibold text-foreground shrink-0">OUT:</span>
                              <span className="break-all">{st.output}</span>
                            </div>
                          </div>

                          {/* Metrics */}
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground tabular-nums">
                            <span>Last: <strong className="text-foreground font-medium">{fmtWhen(st.lastRun)}</strong></span>
                            <span>Time: <strong className="text-foreground font-medium">{fmtDur(st.durationMs)}</strong></span>
                            <span>Size: <strong className="text-foreground font-medium">{fmtBytes(st.fileBytes)}</strong></span>
                            {st.count != null && (
                              <span>Items: <strong className="text-foreground font-medium">{st.count}</strong></span>
                            )}
                          </div>

                          {st.message && (
                            <div className="text-[11px] text-muted-foreground truncate" title={st.message}>
                              {st.message}
                            </div>
                          )}

                          {/* Actions */}
                          <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t">
                            <Button
                              variant="outline"
                              size="sm"
                              className="h-7 px-2.5 text-[11px] gap-1"
                              onClick={() => void runTarget(st.id, st.label)}
                              disabled={isRunning}
                            >
                              <Play className={`size-3 ${busyTargets.has(st.id) ? 'animate-pulse' : ''}`} />
                              {busyTargets.has(st.id) ? 'Running…' : 'Run Stage'}
                            </Button>
                            {st.fileExists && (
                              <a
                                href={`/api/pipeline/output/${encodeURIComponent(st.id)}`}
                                className="inline-flex items-center gap-1 h-7 px-2.5 rounded-md border text-[11px] font-medium hover:bg-accent transition-colors"
                              >
                                <Download className="size-3" />
                                Output JSON
                              </a>
                            )}
                            <span className="ml-auto hidden sm:inline-flex items-center gap-1 text-[10px] font-mono text-muted-foreground">
                              <FileJson className="size-3" />
                              {st.command}
                            </span>
                          </div>
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Daily Scheduling Reference */}
      <Card className="bg-muted/30">
        <CardContent className="py-3 px-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
          <div className="flex items-start gap-2 text-muted-foreground">
            <Terminal className="size-4 shrink-0 mt-0.5 text-foreground" />
            <div>
              <strong className="text-foreground">Daily automation:</strong> Run{' '}
              <code className="bg-background border rounded-sm px-1.5 py-0.5 font-mono text-[11px]">
                0 6 * * * cd /path/to/app &amp;&amp; npm run pipeline:daily
              </code>{' '}
              via cron (or set{' '}
              <code className="bg-background border rounded-sm px-1.5 py-0.5 font-mono text-[11px]">
                DAILY_PIPELINE_ENABLED=true
              </code>{' '}
              for an in-server 24-hour timer while the server stays up).
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
