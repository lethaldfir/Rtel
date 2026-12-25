import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { fmtDate } from '../services/rwData';
import { RansomGroupBadge, CountryFlagBadge } from './IntelBadges';
import { PipelinePanel } from './PipelinePanel';
import {
  FilterSortBar,
  FilterRule,
  SortRule,
  FilterFieldDef,
  SortFieldDef,
  evaluateFilters,
  applySorts
} from './FilterSortBar';
import {
  Card,
  CardHeader,
  CardTitle,
  CardContent
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell
} from '@/components/ui/table';
import {
  Tabs,
  TabsList,
  TabsTrigger,
  TabsContent
} from '@/components/ui/tabs';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription
} from '@/components/ui/sheet';
import { Alert, AlertDescription } from '@/components/ui/alert';
import {
  RefreshCw,
  ExternalLink,
  Copy,
  Check,
  LayoutGrid,
  Table2,
  ShieldAlert,
  Wrench,
  Bug,
  Link2,
  Download,
  Newspaper,
  AlertCircle,
  Layers,
  Crosshair,
  GitCompareArrows,
  BookOpen
} from 'lucide-react';

export interface ThreatIocs {
  urls: string[];
  domains: string[];
  ipv4: string[];
  sha256: string[];
  sha1: string[];
  md5: string[];
  cves: string[];
  mitre: string[];
  emails: string[];
  crypto: string[];
}

export interface LinkedVictimRef {
  title: string;
  group: string;
  date: string;
  country: string;
  sector: string;
  website: string;
  matchType: 'domain' | 'name';
}

export interface RelatedArticleRef {
  id: string;
  source: string;
  title: string;
  url: string;
  date: string;
  category: string;
  role: 'deep-dive' | 'news' | 'advisory' | 'roundup';
  wordCount: number;
  score: number;
  crossSite: boolean;
  reasons: string[];
}

export interface ThreatBlogArticle {
  id: string;
  source: string;
  title: string;
  url: string;
  date: string;
  excerpt: string;
  summary: string;
  category: string;
  severity: 'critical' | 'high' | 'medium' | 'info';
  summarized: boolean;
  role?: 'deep-dive' | 'news' | 'advisory' | 'roundup';
  wordCount?: number;
  iocs: ThreatIocs;
  iocCount: number;
  ransomwareGroups: string[];
  threatActors?: string[];
  malware: string[];
  tools: string[];
  mentionedVictims: string[];
  linkedVictims: LinkedVictimRef[];
  relatedArticles?: RelatedArticleRef[];
}

export interface ThreatBlogsDataset {
  asOf: string | null;
  summaryModel?: string;
  sources: string[];
  stats: {
    totalArticles: number;
    totalIocs: number;
    articlesWithGroups: number;
    articlesWithActors?: number;
    articlesWithMalware: number;
    articlesWithTools: number;
    totalLinkedVictims: number;
    articlesWithRelated?: number;
    totalRelatedLinks?: number;
    crossSitePairs?: number;
    summarizedCount: number;
    dateFrom?: string;
    dateTo?: string;
    countsBySource?: Record<string, number>;
  } | null;
  articles: ThreatBlogArticle[];
}

interface ThreatBlogsViewProps {
  onExploreGroup: (groupName: string) => void;
  onExploreVictim: (victimTitle: string, groupName?: string) => void;
}

const SEV_STYLE: Record<string, string> = {
  critical: 'bg-red-600 text-white border-red-600',
  high: 'bg-orange-500/15 text-orange-700 dark:text-orange-300 border-orange-500/30',
  medium: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
  info: 'bg-muted text-muted-foreground border-border'
};

const ROLE_META: Record<string, { label: string; className: string }> = {
  'deep-dive': {
    label: 'Deep Dive',
    className: 'bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 border-cyan-500/30'
  },
  advisory: {
    label: 'Advisory',
    className: 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30'
  },
  roundup: {
    label: 'Roundup',
    className: 'bg-muted text-muted-foreground border-border'
  },
  news: {
    label: 'News',
    className: 'bg-slate-500/10 text-slate-700 dark:text-slate-300 border-slate-500/30'
  }
};

function safeHttpUrl(url: string): string | null {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : null;
  } catch {
    return null;
  }
}

function csvCell(val: unknown): string {
  let s = String(val ?? '');
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  if (/[",\r\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
  return s;
}

function exportIocsCsv(articles: ThreatBlogArticle[]) {
  const rows: string[] = [
    ['Date', 'Source', 'Title', 'Article URL', 'Category', 'IOC Type', 'IOC Value', 'Ransomware Groups', 'Threat Actors', 'Malware', 'Tools'].join(',')
  ];
  for (const a of articles) {
    const groups = a.ransomwareGroups.join('; ');
    const actors = (a.threatActors || []).join('; ');
    const malware = a.malware.join('; ');
    const tools = a.tools.join('; ');
    for (const [type, list] of Object.entries(a.iocs || {})) {
      for (const value of list || []) {
        rows.push([a.date, a.source, a.title, a.url, a.category, type, value, groups, actors, malware, tools].map(csvCell).join(','));
      }
    }
  }
  const blob = new Blob(['\uFEFF' + rows.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const el = document.createElement('a');
  el.href = url;
  el.download = `lethaldfir-blog-iocs-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(el);
  el.click();
  el.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const DEFAULT_BLOG_SORTS: SortRule[] = [
  { id: 'def-date', field: 'date', dir: 'desc' },
  { id: 'def-ioc', field: 'iocCount', dir: 'desc' }
];

const SEV_RANK: Record<string, number> = {
  critical: 4,
  high: 3,
  medium: 2,
  info: 1
};

export function ThreatBlogsView({ onExploreGroup, onExploreVictim }: ThreatBlogsViewProps) {
  const [dataset, setDataset] = useState<ThreatBlogsDataset | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const [query, setQuery] = useState('');
  const [filterRules, setFilterRules] = useState<FilterRule[]>([]);
  const [sortRules, setSortRules] = useState<SortRule[]>(DEFAULT_BLOG_SORTS);
  const [layout, setLayout] = useState<'cards' | 'table'>('cards');
  const [subTab, setSubTab] = useState<'briefings' | 'pipeline'>('briefings');
  const [selected, setSelected] = useState<ThreatBlogArticle | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const loadBlogs = useCallback(async () => {
    setLoading(true);
    setErr(null);
    try {
      const res = await fetch('/api/threat-blogs', { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json: ThreatBlogsDataset = await res.json();
      setDataset(json);
    } catch {
      // Fallback to static asset path if needed
      try {
        const res2 = await fetch('/assets/threat-blogs.json', { cache: 'no-store' });
        if (!res2.ok) throw new Error(`HTTP ${res2.status}`);
        setDataset(await res2.json());
      } catch (e: any) {
        setErr(e?.message || 'Could not load threat blog briefings.');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadBlogs();
  }, [loadBlogs]);

  const handleSync = useCallback(async () => {
    if (syncing) return;
    setSyncing(true);
    setErr(null);
    try {
      const res = await fetch('/api/threat-blogs/sync', { method: 'POST' });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body?.error || `Sync failed (${res.status})`);
      setDataset(body);
    } catch (e: any) {
      setErr(e?.message || 'Could not sync security blogs right now.');
    } finally {
      setSyncing(false);
    }
  }, [syncing]);

  const handleCopy = useCallback((value: string, key: string) => {
    void navigator.clipboard?.writeText(value);
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1400);
  }, []);

  const articles = useMemo(() => dataset?.articles || [], [dataset]);

  const articleById = useMemo(() => {
    const map = new Map<string, ThreatBlogArticle>();
    for (const a of articles) map.set(a.id, a);
    return map;
  }, [articles]);

  const uniqueSources = useMemo(() => {
    return Array.from(new Set(articles.map((a) => a.source))).sort();
  }, [articles]);

  const uniqueCategories = useMemo(() => {
    return Array.from(new Set(articles.map((a) => a.category).filter(Boolean))).sort();
  }, [articles]);

  const suggestions = useMemo(() => {
    const groups = new Set<string>();
    const actors = new Set<string>();
    const malware = new Set<string>();
    const tools = new Set<string>();
    for (const a of articles) {
      a.ransomwareGroups.forEach((x) => groups.add(x));
      (a.threatActors || []).forEach((x) => actors.add(x));
      a.malware.forEach((x) => malware.add(x));
      a.tools.forEach((x) => tools.add(x));
    }
    return {
      groups: Array.from(groups).sort(),
      actors: Array.from(actors).sort(),
      malware: Array.from(malware).sort(),
      tools: Array.from(tools).sort()
    };
  }, [articles]);

  const blogFilterFields = useMemo<FilterFieldDef<ThreatBlogArticle>[]>(
    () => [
      { key: 'source', label: 'Source', type: 'select', getValue: (a) => a.source, options: uniqueSources.map((s) => ({ value: s, label: s })) },
      { key: 'category', label: 'Category', type: 'select', getValue: (a) => a.category, options: uniqueCategories.map((c) => ({ value: c, label: c })) },
      {
        key: 'severity',
        label: 'Severity',
        type: 'select',
        getValue: (a) => a.severity,
        options: [
          { value: 'critical', label: 'Critical' },
          { value: 'high', label: 'High' },
          { value: 'medium', label: 'Medium' },
          { value: 'info', label: 'Info' }
        ]
      },
      { key: 'date', label: 'Date', type: 'date', getValue: (a) => a.date },
      { key: 'title', label: 'Title', type: 'text', getValue: (a) => a.title, placeholder: 'Headline keyword…' },
      { key: 'summary', label: 'Summary', type: 'text', getValue: (a) => a.summary || a.excerpt, placeholder: 'Summary text…' },
      {
        key: 'role',
        label: 'Depth / Role',
        type: 'select',
        getValue: (a) => a.role || 'news',
        options: [
          { value: 'deep-dive', label: 'Deep Dive' },
          { value: 'news', label: 'News' },
          { value: 'advisory', label: 'Advisory' },
          { value: 'roundup', label: 'Roundup' }
        ]
      },
      { key: 'ransomwareGroups', label: 'Ransomware Groups', type: 'multi', getValue: (a) => a.ransomwareGroups, suggestions: suggestions.groups, placeholder: 'e.g. Akira, Cl0p…' },
      { key: 'threatActors', label: 'Threat Actors', type: 'multi', getValue: (a) => a.threatActors || [], suggestions: suggestions.actors, placeholder: 'e.g. ShinyHunters, Salt Typhoon…' },
      { key: 'malware', label: 'Malware', type: 'multi', getValue: (a) => a.malware, suggestions: suggestions.malware, placeholder: 'e.g. ClickFix, ValleyRAT…' },
      { key: 'tools', label: 'Tools & Frameworks', type: 'multi', getValue: (a) => a.tools, suggestions: suggestions.tools, placeholder: 'e.g. ARTEX, Cobalt Strike…' },
      { key: 'mentionedVictims', label: 'Mentioned Victims', type: 'multi', getValue: (a) => a.mentionedVictims, placeholder: 'e.g. Yazio, Coinbase…' },
      { key: 'linkedVictims', label: 'Linked Victims', type: 'multi', getValue: (a) => a.linkedVictims.map((v) => v.title), placeholder: 'Victim in ransomware DB…' },
      { key: 'cves', label: 'CVEs', type: 'multi', getValue: (a) => a.iocs.cves, placeholder: 'e.g. CVE-2026-…' },
      {
        key: 'iocs',
        label: 'IOC Values',
        type: 'multi',
        getValue: (a) => [
          ...a.iocs.cves,
          ...a.iocs.urls,
          ...a.iocs.domains,
          ...a.iocs.ipv4,
          ...a.iocs.sha256,
          ...a.iocs.sha1,
          ...a.iocs.md5,
          ...a.iocs.mitre,
          ...a.iocs.emails,
          ...a.iocs.crypto
        ],
        placeholder: 'IP, domain, hash, MITRE…'
      },
      { key: 'iocCount', label: 'IOC Count', type: 'number', getValue: (a) => a.iocCount },
      { key: 'wordCount', label: 'Word Count', type: 'number', getValue: (a) => a.wordCount || 0 },
      { key: 'relatedCount', label: 'Related Articles', type: 'number', getValue: (a) => (a.relatedArticles || []).length },
      { key: 'relatedSources', label: 'Related Sources', type: 'multi', getValue: (a) => (a.relatedArticles || []).map((r) => r.source), suggestions: uniqueSources },
      { key: 'summarized', label: 'AI Summarized', type: 'boolean', getValue: (a) => a.summarized }
    ],
    [uniqueSources, uniqueCategories, suggestions]
  );

  const blogSortFields = useMemo<SortFieldDef<ThreatBlogArticle>[]>(
    () => [
      { key: 'date', label: 'Date', type: 'date', getValue: (a) => a.date, defaultDir: 'desc' },
      { key: 'iocCount', label: 'IOC Count', type: 'number', getValue: (a) => a.iocCount, defaultDir: 'desc' },
      { key: 'severity', label: 'Severity', type: 'number', getValue: (a) => SEV_RANK[a.severity] || 0, defaultDir: 'desc' },
      { key: 'relatedCount', label: 'Related Count', type: 'number', getValue: (a) => (a.relatedArticles || []).length, defaultDir: 'desc' },
      { key: 'linkedCount', label: 'Linked Victims', type: 'number', getValue: (a) => a.linkedVictims.length, defaultDir: 'desc' },
      { key: 'wordCount', label: 'Word Count', type: 'number', getValue: (a) => a.wordCount || 0, defaultDir: 'desc' },
      { key: 'source', label: 'Source', type: 'text', getValue: (a) => a.source, defaultDir: 'asc' },
      { key: 'category', label: 'Category', type: 'text', getValue: (a) => a.category, defaultDir: 'asc' },
      { key: 'title', label: 'Title', type: 'text', getValue: (a) => a.title, defaultDir: 'asc' }
    ],
    []
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const searched = q
      ? articles.filter((a) => {
          const hay = [
            a.title,
            a.source,
            a.summary,
            a.excerpt,
            a.category,
            ...a.ransomwareGroups,
            ...(a.threatActors || []),
            ...a.malware,
            ...a.tools,
            ...a.mentionedVictims,
            ...a.linkedVictims.map((v) => v.title),
            ...a.iocs.cves,
            ...a.iocs.domains,
            ...a.iocs.ipv4,
            ...a.iocs.mitre
          ]
            .join(' ')
            .toLowerCase();
          return hay.includes(q);
        })
      : articles;
    const matched = evaluateFilters(searched, filterRules, blogFilterFields);
    return applySorts(matched, sortRules, blogSortFields);
  }, [articles, query, filterRules, sortRules, blogFilterFields, blogSortFields]);

  const stats = useMemo(() => {
    const totalIocs = articles.reduce((s, a) => s + (a.iocCount || 0), 0);
    const groupSet = new Set<string>();
    const actorSet = new Set<string>();
    const toolSet = new Set<string>();
    const malwareSet = new Set<string>();
    let linkedCount = 0;
    for (const a of articles) {
      a.ransomwareGroups.forEach((g) => groupSet.add(g.toLowerCase()));
      (a.threatActors || []).forEach((t) => actorSet.add(t.toLowerCase()));
      a.tools.forEach((t) => toolSet.add(t.toLowerCase()));
      a.malware.forEach((m) => malwareSet.add(m.toLowerCase()));
      linkedCount += a.linkedVictims.length;
    }
    return {
      totalArticles: articles.length,
      totalIocs,
      uniqueGroups: groupSet.size,
      uniqueActors: actorSet.size,
      uniqueToolsMalware: toolSet.size + malwareSet.size,
      linkedCount
    };
  }, [articles]);

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-heading font-bold text-xl tracking-tight flex items-center gap-2">
            <Newspaper className="size-5 text-primary" />
            Threat Blog Intelligence
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            {articles.length} security briefings across {uniqueSources.length} curated feeds
            {dataset?.stats?.dateFrom && dataset?.stats?.dateTo
              ? ` (${fmtDate(dataset.stats.dateFrom)} – ${fmtDate(dataset.stats.dateTo)})`
              : ''}
            {' · '}IOCs, ransomware groups, threat actors, malware, tools &amp; victim links
            {dataset?.asOf ? ` · Updated ${fmtDate(dataset.asOf.slice(0, 10))}` : ''}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            className="h-8 gap-1.5 text-xs"
            onClick={() => exportIocsCsv(filtered)}
            disabled={filtered.every((a) => a.iocCount === 0)}
          >
            <Download className="size-3.5" />
            <span>Export IOCs CSV</span>
          </Button>
          <Button
            variant="default"
            size="sm"
            className="h-8 gap-1.5 text-xs"
            onClick={handleSync}
            disabled={syncing}
          >
            <RefreshCw className={`size-3.5 ${syncing ? 'animate-spin' : ''}`} />
            <span>{syncing ? 'Scraping & Summarizing…' : 'Sync Blogs'}</span>
          </Button>
        </div>
      </div>

      {/* Sub-navigation: Briefings vs Pipeline */}
      <Tabs value={subTab} onValueChange={(v) => setSubTab(v as 'briefings' | 'pipeline')}>
        <TabsList className="h-9">
          <TabsTrigger value="briefings" className="text-xs gap-1.5 px-3">
            <Newspaper className="size-3.5" />
            Briefings ({articles.length})
          </TabsTrigger>
          <TabsTrigger value="pipeline" className="text-xs gap-1.5 px-3">
            <Layers className="size-3.5" />
            Pipeline
          </TabsTrigger>
        </TabsList>
      </Tabs>

      {err && (
        <Alert variant="destructive">
          <AlertCircle className="size-4" />
          <AlertDescription className="text-xs">{err}</AlertDescription>
        </Alert>
      )}

      {subTab === 'pipeline' ? (
        <PipelinePanel onPublished={() => void loadBlogs()} />
      ) : (
        <>
      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
        <Card className="py-2.5">
          <CardContent className="px-3.5 flex flex-col gap-0.5">
            <span className="text-[11px] text-muted-foreground">Briefings</span>
            <span className="font-heading font-bold text-xl tabular-nums">{stats.totalArticles}</span>
          </CardContent>
        </Card>
        <Card className="py-2.5">
          <CardContent className="px-3.5 flex flex-col gap-0.5">
            <span className="text-[11px] text-muted-foreground flex items-center gap-1">
              <ShieldAlert className="size-3 text-amber-500" /> Extracted IOCs
            </span>
            <span className="font-heading font-bold text-xl tabular-nums">{stats.totalIocs}</span>
          </CardContent>
        </Card>
        <Card className="py-2.5">
          <CardContent className="px-3.5 flex flex-col gap-0.5">
            <span className="text-[11px] text-muted-foreground">Ransomware Groups</span>
            <span className="font-heading font-bold text-xl tabular-nums">{stats.uniqueGroups}</span>
          </CardContent>
        </Card>
        <Card className="py-2.5">
          <CardContent className="px-3.5 flex flex-col gap-0.5">
            <span className="text-[11px] text-muted-foreground flex items-center gap-1">
              <Crosshair className="size-3 text-indigo-500" /> Threat Actors
            </span>
            <span className="font-heading font-bold text-xl tabular-nums">{stats.uniqueActors}</span>
          </CardContent>
        </Card>
        <Card className="py-2.5">
          <CardContent className="px-3.5 flex flex-col gap-0.5">
            <span className="text-[11px] text-muted-foreground flex items-center gap-1">
              <Wrench className="size-3 text-sky-500" /> Malware &amp; Tools
            </span>
            <span className="font-heading font-bold text-xl tabular-nums">{stats.uniqueToolsMalware}</span>
          </CardContent>
        </Card>
        <Card className="py-2.5">
          <CardContent className="px-3.5 flex flex-col gap-0.5">
            <span className="text-[11px] text-muted-foreground flex items-center gap-1">
              <Link2 className="size-3 text-emerald-500" /> Linked Victims
            </span>
            <span className="font-heading font-bold text-xl tabular-nums">{stats.linkedCount}</span>
          </CardContent>
        </Card>
      </div>

      {/* Unified Filter & Sort Toolbar */}
      <FilterSortBar
        fields={blogFilterFields}
        sortFields={blogSortFields}
        filters={filterRules}
        onChangeFilters={setFilterRules}
        sorts={sortRules}
        onChangeSorts={setSortRules}
        defaultSorts={DEFAULT_BLOG_SORTS}
        searchValue={query}
        onChangeSearch={setQuery}
        searchPlaceholder="Search blogs, IOCs, CVEs, groups, tools, victims…"
        totalCount={articles.length}
        filteredCount={filtered.length}
        rightSlot={
          <Tabs value={layout} onValueChange={(v) => setLayout(v as 'cards' | 'table')}>
            <TabsList className="h-8">
              <TabsTrigger value="cards" aria-label="Cards view" title="Cards view" className="px-2">
                <LayoutGrid className="size-3.5" />
              </TabsTrigger>
              <TabsTrigger value="table" aria-label="Table view" title="Table view" className="px-2">
                <Table2 className="size-3.5" />
              </TabsTrigger>
            </TabsList>
          </Tabs>
        }
      />

      {/* Results Count */}
      <div className="text-xs text-muted-foreground">
        Showing <strong className="text-foreground tabular-nums">{filtered.length}</strong> of {articles.length} briefings
      </div>

      {loading ? (
        <div className="text-sm text-muted-foreground py-12 text-center">Loading threat blog briefings…</div>
      ) : filtered.length === 0 ? (
        <Card className="py-12">
          <CardContent className="text-center text-sm text-muted-foreground">
            No briefings match your current filters.
          </CardContent>
        </Card>
      ) : layout === 'cards' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {filtered.map((a) => (
            <Card
              key={a.id}
              className="flex flex-col cursor-pointer hover:border-primary/50 transition-colors"
              onClick={() => setSelected(a)}
            >
              <CardHeader className="pb-2 gap-1.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge variant="outline" className="rounded-sm text-[10px] px-1.5 py-0 font-medium">
                    {a.source}
                  </Badge>
                  <Badge
                    variant="outline"
                    className={`rounded-sm text-[10px] px-1.5 py-0 uppercase font-semibold ${SEV_STYLE[a.severity] || SEV_STYLE.info}`}
                  >
                    {a.severity}
                  </Badge>
                  <Badge variant="secondary" className="rounded-sm text-[10px] px-1.5 py-0">
                    {a.category}
                  </Badge>
                  <span className="ml-auto text-[11px] text-muted-foreground tabular-nums">
                    {fmtDate(a.date)}
                  </span>
                </div>
                <CardTitle className="text-sm leading-snug line-clamp-2 font-semibold">
                  {a.title}
                </CardTitle>
              </CardHeader>
              <CardContent className="flex-1 flex flex-col gap-2.5 pt-0">
                <p className="text-xs text-muted-foreground leading-relaxed line-clamp-3">
                  {a.summary || a.excerpt}
                </p>

                <div className="mt-auto flex flex-wrap items-center gap-1">
                  {a.ransomwareGroups.slice(0, 3).map((g) => (
                    <span
                      key={g}
                      onClick={(e) => {
                        e.stopPropagation();
                        onExploreGroup(g);
                      }}
                    >
                      <RansomGroupBadge name={g} className="cursor-pointer hover:opacity-90" />
                    </span>
                  ))}
                  {(a.threatActors || [])
                    .filter((act) => !a.ransomwareGroups.some((g) => g.toLowerCase() === act.toLowerCase()))
                    .slice(0, 2)
                    .map((act) => (
                      <Badge
                        key={act}
                        variant="outline"
                        className="rounded-sm text-[10px] px-1.5 py-0 gap-1 border-indigo-500/30 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300"
                      >
                        <Crosshair className="size-2.5" /> {act}
                      </Badge>
                    ))}
                  {a.malware.slice(0, 2).map((m) => (
                    <Badge
                      key={m}
                      variant="outline"
                      className="rounded-sm text-[10px] px-1.5 py-0 gap-1 border-purple-500/30 bg-purple-500/10 text-purple-700 dark:text-purple-300"
                    >
                      <Bug className="size-2.5" /> {m}
                    </Badge>
                  ))}
                  {a.tools.slice(0, 3).map((t) => (
                    <Badge
                      key={t}
                      variant="outline"
                      className="rounded-sm text-[10px] px-1.5 py-0 gap-1 border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300"
                    >
                      <Wrench className="size-2.5" /> {t}
                    </Badge>
                  ))}
                  {a.iocCount > 0 && (
                    <Badge
                      variant="outline"
                      className="rounded-sm text-[10px] px-1.5 py-0 border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300 tabular-nums"
                    >
                      {a.iocCount} IOC{a.iocCount === 1 ? '' : 's'}
                    </Badge>
                  )}
                  {(a.relatedArticles || []).length > 0 && (
                    <Badge
                      variant="outline"
                      className="rounded-sm text-[10px] px-1.5 py-0 gap-1 border-cyan-500/35 bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 tabular-nums"
                    >
                      <GitCompareArrows className="size-2.5" />
                      {a.relatedArticles!.length} related
                    </Badge>
                  )}
                </div>

                {a.linkedVictims.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1 pt-1.5 border-t">
                    <Link2 className="size-3 text-emerald-600 shrink-0" />
                    {a.linkedVictims.slice(0, 2).map((lv) => (
                      <div
                        key={`${lv.title}|${lv.group}`}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 rounded-sm px-1 py-0.5"
                      >
                        {lv.country && <CountryFlagBadge code={lv.country} />}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onExploreVictim(lv.title, lv.group);
                          }}
                          className="truncate max-w-[160px] px-0.5 hover:underline cursor-pointer"
                        >
                          {lv.title}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      ) : (
        <div className="border rounded-lg bg-card overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-24 text-xs">Date</TableHead>
                <TableHead className="w-32 text-xs">Source</TableHead>
                <TableHead className="text-xs">Title &amp; Summary</TableHead>
                <TableHead className="w-20 text-xs">Severity</TableHead>
                <TableHead className="w-44 text-xs">Groups / Tools</TableHead>
                <TableHead className="w-16 text-xs text-right">IOCs</TableHead>
                <TableHead className="w-40 text-xs">Linked Victims</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((a) => (
                <TableRow
                  key={a.id}
                  className="cursor-pointer hover:bg-muted/50"
                  onClick={() => setSelected(a)}
                >
                  <TableCell className="text-xs tabular-nums whitespace-nowrap">{fmtDate(a.date)}</TableCell>
                  <TableCell className="text-xs font-medium whitespace-nowrap">{a.source}</TableCell>
                  <TableCell className="max-w-[380px]">
                    <div className="text-xs font-semibold line-clamp-1">{a.title}</div>
                    <div className="text-[11px] text-muted-foreground line-clamp-1">{a.summary || a.excerpt}</div>
                    {(a.relatedArticles || []).length > 0 && (
                      <div className="inline-flex items-center gap-1 mt-0.5 text-[10px] font-medium text-cyan-700 dark:text-cyan-300">
                        <GitCompareArrows className="size-2.5" />
                        {a.relatedArticles!.length} related ({Array.from(new Set(a.relatedArticles!.map((r) => r.source))).slice(0, 2).join(', ')})
                      </div>
                    )}
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant="outline"
                      className={`rounded-sm text-[10px] px-1.5 py-0 uppercase font-semibold ${SEV_STYLE[a.severity] || SEV_STYLE.info}`}
                    >
                      {a.severity}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-1">
                      {a.ransomwareGroups.slice(0, 2).map((g) => (
                        <RansomGroupBadge key={g} name={g} />
                      ))}
                      {(a.threatActors || [])
                        .filter((act) => !a.ransomwareGroups.some((g) => g.toLowerCase() === act.toLowerCase()))
                        .slice(0, 1)
                        .map((act) => (
                          <Badge key={act} variant="outline" className="rounded-sm text-[10px] px-1 py-0 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border-indigo-500/30">
                            {act}
                          </Badge>
                        ))}
                      {a.tools.slice(0, 2).map((t) => (
                        <Badge key={t} variant="outline" className="rounded-sm text-[10px] px-1 py-0 bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/30">
                          {t}
                        </Badge>
                      ))}
                    </div>
                  </TableCell>
                  <TableCell className="text-right text-xs tabular-nums font-medium">{a.iocCount}</TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-1">
                      {a.linkedVictims.slice(0, 2).map((lv) => (
                        <Badge
                          key={`${lv.title}|${lv.group}`}
                          variant="outline"
                          className="rounded-sm text-[10px] px-1.5 py-0 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 bg-emerald-500/10"
                        >
                          {lv.title}
                        </Badge>
                      ))}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
        </>
      )}

      {/* Detail Sheet */}
      <Sheet open={Boolean(selected)} onOpenChange={(open) => !open && setSelected(null)}>
        <SheetContent side="right" className="w-full sm:max-w-xl overflow-y-auto p-5">
          {selected && (() => {
            const safeLink = safeHttpUrl(selected.url);
            const iocEntries: { key: keyof ThreatIocs; label: string }[] = [
              { key: 'cves', label: 'CVEs' },
              { key: 'urls', label: 'URLs' },
              { key: 'domains', label: 'Domains' },
              { key: 'ipv4', label: 'IPv4' },
              { key: 'sha256', label: 'SHA-256' },
              { key: 'sha1', label: 'SHA-1' },
              { key: 'md5', label: 'MD5' },
              { key: 'mitre', label: 'MITRE' },
              { key: 'emails', label: 'Emails' },
              { key: 'crypto', label: 'Crypto' }
            ];
            const nonEmpty = iocEntries.filter((e) => (selected.iocs?.[e.key] || []).length > 0);
            return (
              <div className="space-y-4">
                <SheetHeader className="p-0 space-y-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge variant="outline" className="rounded-sm text-[11px]">{selected.source}</Badge>
                    <Badge
                      variant="outline"
                      className={`rounded-sm text-[10px] uppercase font-semibold ${SEV_STYLE[selected.severity] || SEV_STYLE.info}`}
                    >
                      {selected.severity}
                    </Badge>
                    <Badge variant="secondary" className="rounded-sm text-[11px]">{selected.category}</Badge>
                    <span className="text-xs text-muted-foreground tabular-nums ml-auto">
                      {fmtDate(selected.date)}
                    </span>
                  </div>
                  <SheetTitle className="text-base leading-snug">{selected.title}</SheetTitle>
                  <SheetDescription className="text-xs text-muted-foreground">
                    Extracted via Python IOC parser{selected.summarized ? ' & summarized with Gemini Flash Lite' : ''}
                  </SheetDescription>
                </SheetHeader>

                {/* AI Summary */}
                <div className="bg-muted/40 border rounded-md p-3 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Executive Summary
                    </div>
                    {selected.role && ROLE_META[selected.role] && (
                      <Badge variant="outline" className={`rounded-sm text-[10px] px-1.5 py-0 gap-1 ${ROLE_META[selected.role].className}`}>
                        {selected.role === 'deep-dive' && <BookOpen className="size-2.5" />}
                        {ROLE_META[selected.role].label}
                        {selected.wordCount ? ` · ~${selected.wordCount}w` : ''}
                      </Badge>
                    )}
                  </div>
                  <p className="text-sm leading-relaxed text-foreground">
                    {selected.summary || selected.excerpt}
                  </p>
                  {safeLink && (
                    <a
                      href={safeLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline pt-1"
                    >
                      Read original advisory <ExternalLink className="size-3" />
                    </a>
                  )}
                </div>

                {/* Related / Similar Articles Across Sites */}
                {(selected.relatedArticles || []).length > 0 && (
                  <div className="space-y-2">
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      <GitCompareArrows className="size-3.5 text-cyan-600 dark:text-cyan-400" />
                      Related Coverage Across Sites ({selected.relatedArticles!.length})
                    </div>
                    <div className="space-y-1.5">
                      {selected.relatedArticles!.map((rel) => {
                        const relSafeUrl = safeHttpUrl(rel.url);
                        const relRole = ROLE_META[rel.role] || ROLE_META.news;
                        const targetArticle = articleById.get(rel.id);
                        return (
                          <div
                            key={rel.id}
                            className="border rounded-md p-2.5 bg-cyan-500/5 border-cyan-500/25 hover:bg-cyan-500/10 transition-colors space-y-1"
                          >
                            <div className="flex flex-wrap items-center gap-1.5">
                              <Badge variant="outline" className="rounded-sm text-[10px] px-1.5 py-0 font-medium bg-background">
                                {rel.source}
                              </Badge>
                              <Badge variant="outline" className={`rounded-sm text-[10px] px-1.5 py-0 gap-1 ${relRole.className}`}>
                                {rel.role === 'deep-dive' && <BookOpen className="size-2.5" />}
                                {relRole.label}
                                {rel.wordCount ? ` · ~${rel.wordCount}w` : ''}
                              </Badge>
                              <Badge variant="secondary" className="rounded-sm text-[10px] px-1.5 py-0 tabular-nums">
                                {Math.round(rel.score * 100)}% match
                              </Badge>
                              <span className="ml-auto text-[10px] text-muted-foreground tabular-nums">
                                {fmtDate(rel.date)}
                              </span>
                            </div>
                            <div className="flex items-start justify-between gap-2">
                              {targetArticle ? (
                                <button
                                  type="button"
                                  onClick={() => setSelected(targetArticle)}
                                  className="text-xs font-semibold text-foreground hover:text-primary hover:underline text-left leading-snug cursor-pointer"
                                >
                                  {rel.title}
                                </button>
                              ) : (
                                <span className="text-xs font-semibold text-foreground leading-snug">
                                  {rel.title}
                                </span>
                              )}
                              {relSafeUrl && (
                                <a
                                  href={relSafeUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  title={`Open on ${rel.source}`}
                                  aria-label={`Open related article on ${rel.source}`}
                                  className="shrink-0 p-1 rounded-sm text-muted-foreground hover:text-primary hover:bg-muted/60"
                                >
                                  <ExternalLink className="size-3.5" />
                                </a>
                              )}
                            </div>
                            {rel.reasons?.length > 0 && (
                              <div className="flex flex-wrap gap-1 pt-0.5">
                                {rel.reasons.map((reason) => (
                                  <span
                                    key={reason}
                                    className="text-[10px] text-muted-foreground bg-background/80 border rounded-sm px-1.5 py-0"
                                  >
                                    {reason}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Entities */}
                {(selected.ransomwareGroups.length > 0 ||
                  (selected.threatActors || []).length > 0 ||
                  selected.malware.length > 0 ||
                  selected.tools.length > 0) && (
                  <div className="space-y-2.5">
                    {selected.ransomwareGroups.length > 0 && (
                      <div>
                        <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-1.5">
                          Ransomware Groups
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {selected.ransomwareGroups.map((g) => (
                            <span
                              key={g}
                              onClick={() => {
                                setSelected(null);
                                onExploreGroup(g);
                              }}
                            >
                              <RansomGroupBadge name={g} className="cursor-pointer hover:opacity-90" />
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                    {(selected.threatActors || []).length > 0 && (
                      <div>
                        <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-1.5">
                          Threat Actors / APTs / Breach Groups
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {(selected.threatActors || []).map((act) => (
                            <Badge key={act} variant="outline" className="rounded-sm gap-1 text-xs border-indigo-500/30 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300">
                              <Crosshair className="size-3" /> {act}
                            </Badge>
                          ))}
                        </div>
                      </div>
                    )}
                    {selected.malware.length > 0 && (
                      <div>
                        <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-1.5">
                          Malware Families
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {selected.malware.map((m) => (
                            <Badge key={m} variant="outline" className="rounded-sm gap-1 text-xs border-purple-500/30 bg-purple-500/10 text-purple-700 dark:text-purple-300">
                              <Bug className="size-3" /> {m}
                            </Badge>
                          ))}
                        </div>
                      </div>
                    )}
                    {selected.tools.length > 0 && (
                      <div>
                        <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-1.5">
                          Tools &amp; Frameworks
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {selected.tools.map((t) => (
                            <Badge key={t} variant="outline" className="rounded-sm gap-1 text-xs border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300">
                              <Wrench className="size-3" /> {t}
                            </Badge>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Linked Victims */}
                {selected.linkedVictims.length > 0 && (
                  <div>
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-1.5">
                      Linked Victims in Ransomware Database
                    </div>
                    <div className="space-y-1.5">
                      {selected.linkedVictims.map((lv) => (
                        <div
                          key={`${lv.title}|${lv.group}`}
                          className="w-full text-left flex items-center justify-between gap-2 border rounded-md px-3 py-2 bg-emerald-500/5 border-emerald-500/30 hover:bg-emerald-500/15 transition-colors"
                        >
                          <div className="min-w-0">
                            <button
                              type="button"
                              onClick={() => {
                                setSelected(null);
                                onExploreVictim(lv.title, lv.group);
                              }}
                              className="text-xs font-semibold text-foreground truncate hover:underline text-left block max-w-full cursor-pointer"
                            >
                              {lv.title}
                            </button>
                            <div className="flex flex-wrap items-center gap-1.5 mt-1">
                              <RansomGroupBadge name={lv.group} />
                              {lv.country && <CountryFlagBadge code={lv.country} showName />}
                              <span className="text-[11px] text-muted-foreground tabular-nums">{fmtDate(lv.date)}</span>
                            </div>
                          </div>
                          <Badge variant="outline" className="rounded-sm text-[10px] shrink-0">
                            {lv.matchType === 'domain' ? 'Domain match' : 'Name match'}
                          </Badge>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Mentioned Victims (not yet linked) */}
                {selected.mentionedVictims.length > 0 && (
                  <div>
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-1.5">
                      Mentioned Organizations
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {selected.mentionedVictims.map((m) => (
                        <Badge key={m} variant="outline" className="rounded-sm text-xs">{m}</Badge>
                      ))}
                    </div>
                  </div>
                )}

                {/* Extracted IOCs */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Extracted IOCs ({selected.iocCount})
                    </div>
                    {nonEmpty.length > 0 && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-6 px-2 text-[11px] gap-1"
                        onClick={() => {
                          const allText = nonEmpty
                            .flatMap((e) => (selected.iocs[e.key] || []).map((v) => `${e.label}: ${v}`))
                            .join('\n');
                          handleCopy(allText, 'all');
                        }}
                      >
                        {copiedKey === 'all' ? <Check className="size-3" /> : <Copy className="size-3" />}
                        {copiedKey === 'all' ? 'Copied' : 'Copy all'}
                      </Button>
                    )}
                  </div>
                  {nonEmpty.length === 0 ? (
                    <div className="text-xs text-muted-foreground border rounded-md p-3">
                      No technical IOCs (URLs, domains, IPs, hashes, CVEs) were published in this briefing.
                    </div>
                  ) : (
                    <Tabs defaultValue={nonEmpty[0].key} className="w-full">
                      <TabsList className="flex flex-wrap h-auto gap-1 justify-start">
                        {nonEmpty.map((e) => (
                          <TabsTrigger key={e.key} value={e.key} className="text-[11px] h-7 px-2">
                            {e.label} ({(selected.iocs[e.key] || []).length})
                          </TabsTrigger>
                        ))}
                      </TabsList>
                      {nonEmpty.map((e) => (
                        <TabsContent key={e.key} value={e.key} className="mt-2 space-y-1">
                          {(selected.iocs[e.key] || []).map((val) => {
                            const ck = `${e.key}:${val}`;
                            return (
                              <div
                                key={ck}
                                className="flex items-center justify-between gap-2 bg-muted/50 border rounded-sm px-2.5 py-1.5 font-mono text-[11px]"
                              >
                                <span className="break-all">{val}</span>
                                <Button
                                  variant="ghost"
                                  size="icon-sm"
                                  className="size-6 shrink-0"
                                  title="Copy IOC"
                                  onClick={() => handleCopy(val, ck)}
                                >
                                  {copiedKey === ck ? <Check className="size-3 text-emerald-600" /> : <Copy className="size-3" />}
                                </Button>
                              </div>
                            );
                          })}
                        </TabsContent>
                      ))}
                    </Tabs>
                  )}
                </div>
              </div>
            );
          })()}
        </SheetContent>
      </Sheet>
    </div>
  );
}
