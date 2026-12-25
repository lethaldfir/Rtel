import React, { useState, useMemo, useRef } from 'react';
import {
  UnifiedData,
  VictimRecord,
  GroupRecord,
  BreachRecord,
  PAL,
  fmt,
  fmtDate,
  fmtShort,
  fmtMonth,
  monthIdx,
  cname,
  squarify,
  esc
} from '../services/rwData';
import { RansomGroupBadge, CountryFlagBadge } from './IntelBadges';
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
  CardDescription,
  CardAction,
  CardContent
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import {
  Popover,
  PopoverTrigger,
  PopoverContent
} from '@/components/ui/popover';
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
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import {
  Compass,
  Search,
  ChevronDown,
  X,
  ShieldAlert,
  ExternalLink,
  Copy,
  Check,
  LayoutGrid,
  Table2,
  Skull
} from 'lucide-react';

export type ExplorerTab = 'explore' | 'compare' | 'groups' | 'victims' | 'breaches';

export interface ExplorerFilters {
  group: string | null;
  sector: string | null;
  country: string | null;
  period: string;
  fromYm: string | null;
  toYm: string | null;
  q: string;
  breachOnly: boolean;
}

export type SheetState =
  | { type: 'group'; key: string; tab: 'overview' | 'victims' | 'infra' | 'about'; vq: string }
  | { type: 'victim'; key: number }
  | { type: 'breach'; key: number }
  | null;

interface ExplorerViewProps {
  data: UnifiedData;
  activeTab: ExplorerTab;
  onChangeTab: (tab: ExplorerTab) => void;
  filters: ExplorerFilters;
  onChangeFilters: React.Dispatch<React.SetStateAction<ExplorerFilters>>;
  sheet: SheetState;
  onChangeSheet: React.Dispatch<React.SetStateAction<SheetState>>;
  onOpenFieldGuideGroup: (groupName: string, targetSuite: 'ecosystem' | 'lineage') => void;
  showTip: (ev: React.MouseEvent, html: string) => void;
  moveTip: (ev: React.MouseEvent) => void;
  hideTip: () => void;
}

const PRESETS: { label: string; f: Partial<ExplorerFilters> }[] = [
  { label: 'Qilin in 2025', f: { group: 'qilin', sector: null, country: null, period: '2025', q: '', breachOnly: false } },
  { label: 'Healthcare in the US', f: { group: null, sector: 'Healthcare', country: 'US', period: 'all', q: '', breachOnly: false } },
  { label: 'Last 90 days', f: { group: null, sector: null, country: null, period: '90d', q: '', breachOnly: false } },
  { label: 'LockBit3 all-time', f: { group: 'lockbit3', sector: null, country: null, period: 'all', q: '', breachOnly: false } },
  { label: 'Technology in Germany', f: { group: null, sector: 'Technology', country: 'DE', period: 'all', q: '', breachOnly: false } },
  { label: 'Matched to a data breach', f: { group: null, sector: null, country: null, period: 'all', q: '', breachOnly: true } },
  { label: 'Akira in Manufacturing', f: { group: 'akira', sector: 'Manufacturing', country: null, period: 'all', q: '', breachOnly: false } },
  { label: 'Cl0p in 2023', f: { group: null, sector: null, country: null, period: '2023', q: '', breachOnly: false } }
];

const PERIOD_OPTS: [string, string][] = [
  ['all', 'all time (2020–2026)'],
  ['90d', 'the last 90 days'],
  ['12m', 'the last 12 months'],
  ['2026', '2026 YTD'],
  ['2025', '2025'],
  ['2024', '2024'],
  ['2023', '2023'],
  ['2022', '2022'],
  ['2021', '2021'],
  ['2020', '2020']
];

const DONUT_COLORS = [
  '#4f46e5',
  '#0ea5e9',
  '#10b981',
  '#f59e0b',
  '#ef4444',
  '#8b5cf6',
  '#ec4899',
  '#14b8a6'
];

interface DonutSliceItem {
  key: string;
  label: string;
  code?: string;
  value: number;
}

const DonutBreakdown: React.FC<{
  items: DonutSliceItem[];
  centerLabel: string;
  showTip: (ev: React.MouseEvent, html: string) => void;
  moveTip: (ev: React.MouseEvent) => void;
  hideTip: () => void;
}> = ({ items, centerLabel, showTip, moveTip, hideTip }) => {
  if (!items.length) {
    return <div className="empty">No data recorded</div>;
  }
  const total = items.reduce((s, d) => s + d.value, 0) || 1;
  const R = 48;
  const C = 2 * Math.PI * R;
  let acc = 0;

  return (
    <div className="flex flex-col sm:flex-row items-center gap-5">
      <div className="relative shrink-0">
        <svg viewBox="0 0 128 128" className="size-32">
          <circle
            cx="64"
            cy="64"
            r={R}
            fill="none"
            stroke="var(--border)"
            strokeWidth="16"
          />
          {items.map((item, idx) => {
            const frac = item.value / total;
            const dash = Math.max(0, frac * C);
            const offset = -acc * C;
            acc += frac;
            const color = DONUT_COLORS[idx % DONUT_COLORS.length];
            const pctStr = ((item.value / total) * 100).toFixed(1);
            return (
              <circle
                key={item.key}
                cx="64"
                cy="64"
                r={R}
                fill="none"
                stroke={color}
                strokeWidth="16"
                strokeDasharray={`${dash.toFixed(2)} ${C.toFixed(2)}`}
                strokeDashoffset={offset.toFixed(2)}
                transform="rotate(-90 64 64)"
                className="cursor-pointer transition-opacity hover:opacity-80"
                onMouseEnter={(ev) =>
                  showTip(
                    ev,
                    `<div class="t-title">${esc(item.label)}</div>` +
                      `<div class="t-row"><span>Victims</span><strong>${fmt(item.value)} (${pctStr}%)</strong></div>`
                  )
                }
                onMouseMove={moveTip}
                onMouseLeave={hideTip}
              />
            );
          })}
          <text
            x="64"
            y="61"
            textAnchor="middle"
            className="fill-foreground font-mono font-bold text-sm"
          >
            {fmt(total)}
          </text>
          <text
            x="64"
            y="76"
            textAnchor="middle"
            className="fill-muted-foreground text-[9.5px] uppercase tracking-wider"
          >
            {centerLabel}
          </text>
        </svg>
      </div>

      <div className="flex-1 w-full space-y-1.5 min-w-0">
        {items.map((item, idx) => {
          const color = DONUT_COLORS[idx % DONUT_COLORS.length];
          const pctStr = ((item.value / total) * 100).toFixed(0);
          return (
            <div
              key={item.key}
              className="flex items-center justify-between gap-2 text-xs py-0.5"
              onMouseEnter={(ev) =>
                showTip(
                  ev,
                  `<div class="t-title">${esc(item.label)}</div>` +
                    `<div class="t-row"><span>Victims</span><strong>${fmt(item.value)} (${pctStr}%)</strong></div>`
                )
              }
              onMouseMove={moveTip}
              onMouseLeave={hideTip}
            >
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="size-2.5 rounded-xs shrink-0"
                  style={{ backgroundColor: color }}
                />
                {item.code && (
                  <span className="font-mono text-[10px] text-muted-foreground shrink-0">
                    {item.code}
                  </span>
                )}
                <span className="truncate font-medium text-foreground">{item.label}</span>
              </div>
              <div className="flex items-center gap-2 shrink-0 font-mono text-xs">
                <span className="font-semibold text-foreground">{fmt(item.value)}</span>
                <span className="text-muted-foreground text-[11px] w-8 text-right">
                  {pctStr}%
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const ExplorerView: React.FC<ExplorerViewProps> = ({
  data,
  activeTab,
  onChangeTab,
  filters: f,
  onChangeFilters: setF,
  sheet,
  onChangeSheet: setSheet,
  onOpenFieldGuideGroup,
  showTip,
  moveTip,
  hideTip
}) => {
  const [recentMode, setRecentMode] = useState<'cards' | 'table'>('cards');
  const [tablePage, setTablePage] = useState<number>(0);

  // Popover open states for Question Bar slots
  const [groupPopOpen, setGroupPopOpen] = useState(false);
  const [sectorPopOpen, setSectorPopOpen] = useState(false);
  const [countryPopOpen, setCountryPopOpen] = useState(false);
  const [periodPopOpen, setPeriodPopOpen] = useState(false);
  const [popQuery, setPopQuery] = useState('');

  // Compare state
  const [compareGroups, setCompareGroups] = useState<string[]>(['lockbit3', 'qilin', 'akira']);
  const [compareAddOpen, setCompareAddOpen] = useState<boolean>(false);
  const [comparePopQuery, setComparePopQuery] = useState('');

  // Groups directory state
  const [gFilterRules, setGFilterRules] = useState<FilterRule[]>([]);
  const [gSortRules, setGSortRules] = useState<SortRule[]>([{ id: 'g-def', field: 'victimCount', dir: 'desc' }]);
  const [gQuery, setGQuery] = useState('');
  const [gLayout, setGLayout] = useState<'cards' | 'table'>('cards');

  // Victims directory state
  const [vQuery, setVQuery] = useState('');
  const [vFilterRules, setVFilterRules] = useState<FilterRule[]>([]);
  const [vSortRules, setVSortRules] = useState<SortRule[]>([{ id: 'v-def', field: 'date', dir: 'desc' }]);
  const [vLayout, setVLayout] = useState<'cards' | 'table'>('cards');
  const [vPage, setVPage] = useState<number>(0);

  // Breaches directory state
  const [bYear, setBYear] = useState<string | null>(null);
  const [bFilterRules, setBFilterRules] = useState<FilterRule[]>([]);
  const [bSortRules, setBSortRules] = useState<SortRule[]>([{ id: 'b-def', field: 'date', dir: 'desc' }]);
  const [bQuery, setBQuery] = useState('');

  const [copiedUrl, setCopiedUrl] = useState<boolean>(false);

  const timelineSvgRef = useRef<SVGSVGElement | null>(null);

  const periodRange = (filters: ExplorerFilters) => {
    const p = filters.period;
    if (p === 'all') return { minDn: 0, maxDn: Infinity, minMi: 0, maxMi: Infinity, label: 'all time (2020–2026)' };
    if (p === '90d') return { minDn: data.maxDn - 90, maxDn: Infinity, minMi: 0, maxMi: Infinity, label: 'the last 90 days' };
    if (p === '12m') return { minDn: data.maxDn - 365, maxDn: Infinity, minMi: 0, maxMi: Infinity, label: 'the last 12 months' };
    if (p === 'custom' && filters.fromYm && filters.toYm) {
      return {
        minDn: 0,
        maxDn: Infinity,
        minMi: monthIdx(filters.fromYm),
        maxMi: monthIdx(filters.toYm),
        label: `${fmtMonth(filters.fromYm)} – ${fmtMonth(filters.toYm)}`
      };
    }
    const yr = +p;
    if (yr >= 2019 && yr <= 2026) {
      return {
        minDn: 0,
        maxDn: Infinity,
        minMi: monthIdx(`${yr}-01`),
        maxMi: monthIdx(`${yr}-12`),
        label: yr === 2026 ? '2026 YTD' : String(yr)
      };
    }
    return { minDn: 0, maxDn: Infinity, minMi: 0, maxMi: Infinity, label: 'all time' };
  };

  const hasAnyFilter = () =>
    !!(f.group || f.sector || f.country || f.period !== 'all' || f.q || f.breachOnly);

  const resetFilters = () => {
    setF({
      group: null,
      sector: null,
      country: null,
      period: 'all',
      fromYm: null,
      toYm: null,
      q: '',
      breachOnly: false
    });
    setTablePage(0);
  };

  const exploreAgg = useMemo(() => {
    const pr = periodRange(f);
    const q = f.q.trim().toLowerCase();
    const list: VictimRecord[] = [];
    const byMonth = new Map<string, number>();
    const byGroup = new Map<string, number>();
    const bySector = new Map<string, number>();
    const byCountry = new Map<string, number>();
    const byQuarterGroup = new Map<string, Map<string, number>>();
    let withBreach = 0;
    const breachIds = new Set<number>();

    for (const v of data.victims) {
      if (f.group && v.group !== f.group) continue;
      if (f.sector && v.sector !== f.sector) continue;
      if (f.country && v.country !== f.country) continue;
      if (f.breachOnly && !v.breaches.length) continue;
      if (v.dn < pr.minDn || v.dn > pr.maxDn) continue;
      if (v.mi < pr.minMi || v.mi > pr.maxMi) continue;
      if (
        q &&
        !(
          v.title.toLowerCase().includes(q) ||
          v.group.toLowerCase().includes(q) ||
          (v.website && v.website.toLowerCase().includes(q)) ||
          (v.desc && v.desc.toLowerCase().includes(q))
        )
      ) {
        continue;
      }
      list.push(v);
      if (v.ym) byMonth.set(v.ym, (byMonth.get(v.ym) || 0) + 1);
      byGroup.set(v.group, (byGroup.get(v.group) || 0) + 1);
      const sec = v.sector && v.sector !== 'Not Found' ? v.sector : 'Unclassified';
      bySector.set(sec, (bySector.get(sec) || 0) + 1);
      if (v.country) byCountry.set(v.country, (byCountry.get(v.country) || 0) + 1);
      if (v.breaches.length) {
        withBreach++;
        for (const b of v.breaches) breachIds.add(b.id);
      }
      if (v.ym && v.year >= 2020) {
        const m = +v.ym.slice(5, 7);
        const qtr = `${v.year}-Q${Math.floor((m - 1) / 3) + 1}`;
        let gm = byQuarterGroup.get(qtr);
        if (!gm) {
          gm = new Map();
          byQuarterGroup.set(qtr, gm);
        }
        gm.set(v.group, (gm.get(v.group) || 0) + 1);
      }
    }

    list.sort((a, b) => (b.date < a.date ? -1 : b.date > a.date ? 1 : 0));

    return {
      list,
      byMonth,
      byGroup,
      bySector,
      byCountry,
      byQuarterGroup,
      withBreach,
      breachCount: breachIds.size,
      pr
    };
  }, [data, f]);

  const answerSummary = useMemo(() => {
    const n = exploreAgg.list.length;
    const gRank = [...exploreAgg.byGroup.entries()].sort((a, b) => b[1] - a[1]);
    const sRank = [...exploreAgg.bySector.entries()]
      .filter((d) => d[0] !== 'Unclassified')
      .sort((a, b) => b[1] - a[1]);
    const cRank = [...exploreAgg.byCountry.entries()].sort((a, b) => b[1] - a[1]);
    const mRank = [...exploreAgg.byMonth.entries()].sort((a, b) => b[1] - a[1]);

    const who = f.group || 'all ransomware groups';
    const what = f.sector ? `${f.sector} organizations` : 'organizations across all sectors';
    const where = f.country ? `in ${cname(f.country)}` : 'worldwide';
    const when = exploreAgg.pr.label;

    const topG = gRank[0];
    const topS = sRank[0];
    const topC = cRank[0];
    const peakM = mRank[0];

    const spanMonths = Math.max(1, exploreAgg.byMonth.size);
    const perMonth = Math.round(n / spanMonths);

    return {
      n,
      who,
      what,
      where,
      when,
      gRank,
      sRank,
      cRank,
      topG,
      topS,
      topC,
      peakM,
      perMonth
    };
  }, [exploreAgg, f]);

  const handleTimelineMouseDown = (ev: React.MouseEvent<SVGSVGElement>) => {
    const svg = timelineSvgRef.current;
    if (!svg) return;
    const months = data.months;
    const N = months.length;
    const W = 680;
    const padL = 36;
    const padR = 12;
    const cw = W - padL - padR;
    const step = cw / N;

    const idxFromEvent = (clientX: number) => {
      const r = svg.getBoundingClientRect();
      const x = ((clientX - r.left) / r.width) * W - padL;
      return Math.max(0, Math.min(N - 1, Math.floor(x / step)));
    };

    const startIdx = idxFromEvent(ev.clientX);
    let endIdx = startIdx;

    const onMove = (me: MouseEvent) => {
      endIdx = idxFromEvent(me.clientX);
    };

    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      const a = Math.min(startIdx, endIdx);
      const b = Math.max(startIdx, endIdx);
      if (b - a >= 1) {
        setF((prev) => ({
          ...prev,
          period: 'custom',
          fromYm: months[a],
          toYm: months[b]
        }));
      } else {
        const ym = months[a];
        setF((prev) => {
          if (prev.period === 'custom' && prev.fromYm === ym && prev.toYm === ym) {
            return { ...prev, period: 'all', fromYm: null, toYm: null };
          }
          return { ...prev, period: 'custom', fromYm: ym, toYm: ym };
        });
      }
      setTablePage(0);
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  return (
    <main className="wrap">
      {/* ==================== EXPLORE VIEW ==================== */}
      <section className={`view ${activeTab === 'explore' ? 'active' : ''}`} aria-label="Explore">
        {/* SHADCN CARD QUESTION BAR */}
        <Card className="mb-4 shadow-xs">
          <CardContent className="flex flex-col gap-3">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-primary shrink-0">
                <Compass className="size-4" />
                <span>Interactive Question</span>
              </div>

              <div className="grid grid-cols-2 sm:flex sm:items-center sm:flex-wrap gap-2 font-heading text-sm sm:text-base font-medium text-foreground/85 w-full lg:w-auto lg:flex-1">
                <span className="hidden sm:inline">Show</span>

                {/* GROUP POPOVER SLOT */}
                <Popover
                  open={groupPopOpen}
                  onOpenChange={(o) => {
                    setGroupPopOpen(o);
                    if (o) setPopQuery('');
                  }}
                >
                  <PopoverTrigger
                    render={
                      <Button
                        variant={f.group ? 'default' : 'outline'}
                        size="sm"
                        className="h-8 gap-1.5 font-semibold w-full sm:w-auto justify-between sm:justify-center px-2.5 max-w-full overflow-hidden"
                      />
                    }
                  >
                    <span className="text-[10px] uppercase tracking-wider opacity-70 font-normal shrink-0">
                      Group
                    </span>
                    <span className="truncate">{f.group || 'any group'}</span>
                    {f.group ? (
                      <span
                        role="button"
                        aria-label="Clear group"
                        className="ml-0.5 rounded-full hover:bg-black/15 p-0.5 shrink-0"
                        onClick={(e) => {
                          e.stopPropagation();
                          setF((prev) => ({ ...prev, group: null }));
                          setTablePage(0);
                        }}
                      >
                        <X className="size-3" />
                      </span>
                    ) : (
                      <ChevronDown className="size-3.5 opacity-60 shrink-0" />
                    )}
                  </PopoverTrigger>
                  <PopoverContent align="start" className="w-72 max-w-[calc(100vw-2rem)] p-2">
                    <Input
                      placeholder="Filter group…"
                      value={popQuery}
                      onChange={(e) => setPopQuery(e.target.value)}
                      className="mb-2 h-8 text-xs"
                    />
                    <ScrollArea className="h-64">
                      <div className="flex flex-col gap-0.5 pr-2">
                        <Button
                          variant={!f.group ? 'secondary' : 'ghost'}
                          size="sm"
                          className="justify-between font-normal"
                          onClick={() => {
                            setF((prev) => ({ ...prev, group: null }));
                            setGroupPopOpen(false);
                            setTablePage(0);
                          }}
                        >
                          <span>Any group</span>
                          <Badge variant="outline" className="text-[10px]">
                            {fmt(data.victims.length)}
                          </Badge>
                        </Button>
                        {[...data.counts.group.entries()]
                          .sort((a, b) => b[1] - a[1])
                          .filter(
                            ([name]) =>
                              !popQuery || name.toLowerCase().includes(popQuery.toLowerCase())
                          )
                          .slice(0, 80)
                          .map(([name, cnt]) => (
                            <Button
                              key={name}
                              variant={f.group === name ? 'secondary' : 'ghost'}
                              size="sm"
                              className="justify-between font-normal"
                              onClick={() => {
                                setF((prev) => ({ ...prev, group: name }));
                                setGroupPopOpen(false);
                                setTablePage(0);
                              }}
                            >
                              <span className="truncate">{name}</span>
                              <Badge variant="outline" className="text-[10px]">
                                {fmt(cnt)}
                              </Badge>
                            </Button>
                          ))}
                      </div>
                    </ScrollArea>
                  </PopoverContent>
                </Popover>

                <span className="hidden sm:inline">targeting</span>

                {/* SECTOR POPOVER SLOT */}
                <Popover
                  open={sectorPopOpen}
                  onOpenChange={(o) => {
                    setSectorPopOpen(o);
                    if (o) setPopQuery('');
                  }}
                >
                  <PopoverTrigger
                    render={
                      <Button
                        variant={f.sector ? 'default' : 'outline'}
                        size="sm"
                        className="h-8 gap-1.5 font-semibold w-full sm:w-auto justify-between sm:justify-center px-2.5 max-w-full overflow-hidden"
                      />
                    }
                  >
                    <span className="text-[10px] uppercase tracking-wider opacity-70 font-normal shrink-0">
                      Sector
                    </span>
                    <span className="truncate">{f.sector || 'any sector'}</span>
                    {f.sector ? (
                      <span
                        role="button"
                        aria-label="Clear sector"
                        className="ml-0.5 rounded-full hover:bg-black/15 p-0.5 shrink-0"
                        onClick={(e) => {
                          e.stopPropagation();
                          setF((prev) => ({ ...prev, sector: null }));
                          setTablePage(0);
                        }}
                      >
                        <X className="size-3" />
                      </span>
                    ) : (
                      <ChevronDown className="size-3.5 opacity-60 shrink-0" />
                    )}
                  </PopoverTrigger>
                  <PopoverContent align="start" className="w-72 max-w-[calc(100vw-2rem)] p-2">
                    <Input
                      placeholder="Filter sector…"
                      value={popQuery}
                      onChange={(e) => setPopQuery(e.target.value)}
                      className="mb-2 h-8 text-xs"
                    />
                    <ScrollArea className="h-64">
                      <div className="flex flex-col gap-0.5 pr-2">
                        <Button
                          variant={!f.sector ? 'secondary' : 'ghost'}
                          size="sm"
                          className="justify-between font-normal"
                          onClick={() => {
                            setF((prev) => ({ ...prev, sector: null }));
                            setSectorPopOpen(false);
                            setTablePage(0);
                          }}
                        >
                          <span>Any sector</span>
                          <Badge variant="outline" className="text-[10px]">
                            {fmt(data.victims.length)}
                          </Badge>
                        </Button>
                        {[...data.counts.sector.entries()]
                          .sort((a, b) => b[1] - a[1])
                          .filter(
                            ([name]) =>
                              !popQuery || name.toLowerCase().includes(popQuery.toLowerCase())
                          )
                          .map(([name, cnt]) => (
                            <Button
                              key={name}
                              variant={f.sector === name ? 'secondary' : 'ghost'}
                              size="sm"
                              className="justify-between font-normal"
                              onClick={() => {
                                setF((prev) => ({ ...prev, sector: name }));
                                setSectorPopOpen(false);
                                setTablePage(0);
                              }}
                            >
                              <span className="truncate">{name}</span>
                              <Badge variant="outline" className="text-[10px]">
                                {fmt(cnt)}
                              </Badge>
                            </Button>
                          ))}
                      </div>
                    </ScrollArea>
                  </PopoverContent>
                </Popover>

                <span className="hidden sm:inline">in</span>

                {/* COUNTRY POPOVER SLOT */}
                <Popover
                  open={countryPopOpen}
                  onOpenChange={(o) => {
                    setCountryPopOpen(o);
                    if (o) setPopQuery('');
                  }}
                >
                  <PopoverTrigger
                    render={
                      <Button
                        variant={f.country ? 'default' : 'outline'}
                        size="sm"
                        className="h-8 gap-1.5 font-semibold w-full sm:w-auto justify-between sm:justify-center px-2.5 max-w-full overflow-hidden"
                      />
                    }
                  >
                    <span className="text-[10px] uppercase tracking-wider opacity-70 font-normal shrink-0">
                      Country
                    </span>
                    <span className="truncate">
                      {f.country ? `${cname(f.country)} (${f.country})` : 'any country'}
                    </span>
                    {f.country ? (
                      <span
                        role="button"
                        aria-label="Clear country"
                        className="ml-0.5 rounded-full hover:bg-black/15 p-0.5 shrink-0"
                        onClick={(e) => {
                          e.stopPropagation();
                          setF((prev) => ({ ...prev, country: null }));
                          setTablePage(0);
                        }}
                      >
                        <X className="size-3" />
                      </span>
                    ) : (
                      <ChevronDown className="size-3.5 opacity-60 shrink-0" />
                    )}
                  </PopoverTrigger>
                  <PopoverContent align="start" className="w-72 max-w-[calc(100vw-2rem)] p-2">
                    <Input
                      placeholder="Filter country…"
                      value={popQuery}
                      onChange={(e) => setPopQuery(e.target.value)}
                      className="mb-2 h-8 text-xs"
                    />
                    <ScrollArea className="h-64">
                      <div className="flex flex-col gap-0.5 pr-2">
                        <Button
                          variant={!f.country ? 'secondary' : 'ghost'}
                          size="sm"
                          className="justify-between font-normal"
                          onClick={() => {
                            setF((prev) => ({ ...prev, country: null }));
                            setCountryPopOpen(false);
                            setTablePage(0);
                          }}
                        >
                          <span>Any country</span>
                          <Badge variant="outline" className="text-[10px]">
                            {fmt(data.victims.length)}
                          </Badge>
                        </Button>
                        {[...data.counts.country.entries()]
                          .sort((a, b) => b[1] - a[1])
                          .filter(
                            ([code]) =>
                              !popQuery ||
                              code.toLowerCase().includes(popQuery.toLowerCase()) ||
                              cname(code).toLowerCase().includes(popQuery.toLowerCase())
                          )
                          .slice(0, 80)
                          .map(([code, cnt]) => (
                            <Button
                              key={code}
                              variant={f.country === code ? 'secondary' : 'ghost'}
                              size="sm"
                              className="justify-between font-normal"
                              onClick={() => {
                                setF((prev) => ({ ...prev, country: code }));
                                setCountryPopOpen(false);
                                setTablePage(0);
                              }}
                            >
                              <span className="truncate">
                                {cname(code)} ({code})
                              </span>
                              <Badge variant="outline" className="text-[10px]">
                                {fmt(cnt)}
                              </Badge>
                            </Button>
                          ))}
                      </div>
                    </ScrollArea>
                  </PopoverContent>
                </Popover>

                <span className="hidden sm:inline">during</span>

                {/* PERIOD POPOVER SLOT */}
                <Popover open={periodPopOpen} onOpenChange={setPeriodPopOpen}>
                  <PopoverTrigger
                    render={
                      <Button
                        variant={f.period !== 'all' ? 'default' : 'outline'}
                        size="sm"
                        className="h-8 gap-1.5 font-semibold w-full sm:w-auto justify-between sm:justify-center px-2.5 max-w-full overflow-hidden"
                      />
                    }
                  >
                    <span className="text-[10px] uppercase tracking-wider opacity-70 font-normal shrink-0">
                      Period
                    </span>
                    <span className="truncate">{exploreAgg.pr.label}</span>
                    {f.period !== 'all' ? (
                      <span
                        role="button"
                        aria-label="Reset period"
                        className="ml-0.5 rounded-full hover:bg-black/15 p-0.5 shrink-0"
                        onClick={(e) => {
                          e.stopPropagation();
                          setF((prev) => ({ ...prev, period: 'all', fromYm: null, toYm: null }));
                          setTablePage(0);
                        }}
                      >
                        <X className="size-3" />
                      </span>
                    ) : (
                      <ChevronDown className="size-3.5 opacity-60 shrink-0" />
                    )}
                  </PopoverTrigger>
                  <PopoverContent align="start" className="w-60 max-w-[calc(100vw-2rem)] p-1.5">
                    <div className="flex flex-col gap-0.5">
                      {PERIOD_OPTS.map(([val, label]) => (
                        <Button
                          key={val}
                          variant={f.period === val ? 'secondary' : 'ghost'}
                          size="sm"
                          className="justify-start font-normal"
                          onClick={() => {
                            setF((prev) => ({ ...prev, period: val, fromYm: null, toYm: null }));
                            setPeriodPopOpen(false);
                            setTablePage(0);
                          }}
                        >
                          {label}
                        </Button>
                      ))}
                    </div>
                  </PopoverContent>
                </Popover>
              </div>

              <div className="flex items-center gap-2 w-full lg:w-auto">
                <div className="relative flex-1 lg:w-56">
                  <Search className="size-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <Input
                    type="search"
                    placeholder="Search victim or domain…"
                    aria-label="Search victim name or domain"
                    value={f.q}
                    onChange={(e) => {
                      setF((prev) => ({ ...prev, q: e.target.value }));
                      setTablePage(0);
                    }}
                    className="pl-8 h-8 text-xs w-full"
                  />
                </div>
                {hasAnyFilter() && (
                  <Button variant="destructive" size="sm" className="shrink-0" onClick={resetFilters}>
                    Reset
                  </Button>
                )}
              </div>
            </div>

            <Separator />

            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 sm:pb-0 sm:flex-wrap">
              <span className="text-xs text-muted-foreground font-medium mr-1 shrink-0">Try:</span>
              {PRESETS.map((p, i) => {
                const active =
                  (p.f.group ?? null) === f.group &&
                  (p.f.sector ?? null) === f.sector &&
                  (p.f.country ?? null) === f.country &&
                  (p.f.period ?? 'all') === f.period &&
                  !!p.f.breachOnly === f.breachOnly;
                return (
                  <Button
                    key={i}
                    variant={active ? 'default' : 'outline'}
                    size="xs"
                    className="rounded-full shrink-0"
                    onClick={() => {
                      setF((prev) => ({
                        ...prev,
                        group: p.f.group ?? null,
                        sector: p.f.sector ?? null,
                        country: p.f.country ?? null,
                        period: p.f.period ?? 'all',
                        fromYm: null,
                        toYm: null,
                        q: p.f.q ?? '',
                        breachOnly: !!p.f.breachOnly
                      }));
                      setTablePage(0);
                    }}
                  >
                    {p.label}
                  </Button>
                );
              })}
            </div>
          </CardContent>
        </Card>

        {/* BENTO GRID */}
        <div className="bento">
          {/* TILE 1: THE ANSWER */}
          <Card className="span-5 answer-tile">
            <CardContent className="flex flex-col justify-between h-full gap-4">
              <div>
                <div className="tile-eyebrow mb-1">The Answer</div>
                <div className="answer-prose">
                  <strong>{fmt(answerSummary.n)}</strong> reported victims from{' '}
                  <span className="hl">{answerSummary.who}</span> targeting{' '}
                  <span className="hl">{answerSummary.what}</span> {answerSummary.where} during{' '}
                  <b>{answerSummary.when}</b>
                  {f.breachOnly ? ' with a matched data breach' : ''}
                  {f.q ? ` matching “${f.q}”` : ''}.
                </div>
                <div className="answer-sub mt-2">
                  {answerSummary.n === 0
                    ? 'No victims match this combination — click Reset or loosen one of the filters above.'
                    : `${
                        answerSummary.topG
                          ? `Most active group: ${answerSummary.topG[0]} (${fmt(
                              answerSummary.topG[1]
                            )}, ${Math.round((answerSummary.topG[1] / answerSummary.n) * 100)}%). `
                          : ''
                      }${
                        answerSummary.topS
                          ? `Top sector: ${answerSummary.topS[0]} (${fmt(answerSummary.topS[1])}). `
                          : ''
                      }${
                        answerSummary.peakM
                          ? `Peak month: ${fmtMonth(answerSummary.peakM[0])} (${fmt(
                              answerSummary.peakM[1]
                            )}).`
                          : ''
                      }`}
                </div>
              </div>

              <div className="answer-kpis">
                <div className="akpi">
                  <div className="v">{fmt(answerSummary.n)}</div>
                  <div className="k">Victims</div>
                  <div className="d">
                    {((answerSummary.n / data.victims.length) * 100).toFixed(1)}% of dataset
                  </div>
                </div>
                <div className="akpi">
                  <div className="v">{fmt(exploreAgg.byGroup.size)}</div>
                  <div className="k">Active Groups</div>
                  <div className="d">
                    {answerSummary.topG ? `Led by ${answerSummary.topG[0]}` : '—'}
                  </div>
                </div>
                <div className="akpi">
                  <div className="v">{fmt(exploreAgg.byCountry.size)}</div>
                  <div className="k">Countries</div>
                  <div className="d">
                    {answerSummary.topC
                      ? `${cname(answerSummary.topC[0])} (${Math.round(
                          (answerSummary.topC[1] / Math.max(1, answerSummary.n)) * 100
                        )}%)`
                      : '—'}
                  </div>
                </div>
                <div className="akpi">
                  <div className="v">{fmt(answerSummary.perMonth)}</div>
                  <div className="k">Avg / Month</div>
                  <div className="d">{fmt(exploreAgg.withBreach)} linked to breaches</div>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* TILE 2: VICTIMS OVER TIME */}
          <Card className="span-7">
            <CardHeader>
              <div className="tile-eyebrow">Cadence · Monthly Volume</div>
              <CardTitle>Victims Over Time</CardTitle>
              <CardAction className="flex items-center gap-2">
                <span className="tile-meta">
                  {f.period === 'custom' && f.fromYm
                    ? `${fmtMonth(f.fromYm)} – ${fmtMonth(f.toYm)} · `
                    : 'Drag across bars to zoom · '}
                  Peak:{' '}
                  {answerSummary.peakM
                    ? `${fmtMonth(answerSummary.peakM[0])} (${fmt(answerSummary.peakM[1])})`
                    : '—'}
                </span>
                {f.period !== 'all' && (
                  <Button
                    variant="ghost"
                    size="xs"
                    onClick={() =>
                      setF((prev) => ({ ...prev, period: 'all', fromYm: null, toYm: null }))
                    }
                  >
                    Clear range
                  </Button>
                )}
              </CardAction>
            </CardHeader>
            <CardContent>
              <div className="timeline-wrap">
                {(() => {
                  const months = data.months;
                  const vals = months.map((ym) => exploreAgg.byMonth.get(ym) || 0);
                  const max = Math.max(1, ...vals);
                  const W = 680;
                  const H = 195;
                  const padL = 36;
                  const padR = 12;
                  const padT = 14;
                  const padB = 26;
                  const cw = W - padL - padR;
                  const ch = H - padT - padB;
                  const N = months.length;
                  const step = cw / N;
                  const bw = Math.max(2, step - 1.6);

                  const ma = vals.map((_, i) => {
                    const s = Math.max(0, i - 2);
                    const slice = vals.slice(s, i + 1);
                    return slice.reduce((a, b) => a + b, 0) / slice.length;
                  });

                  const annos: [string, string][] = [
                    ['2022-09', 'LockBit3 surge'],
                    ['2023-07', 'Cl0p MOVEit'],
                    ['2024-02', 'Op. Cronos'],
                    ['2025-02', '2025 record']
                  ];

                  let dPath = '';
                  for (let i = 0; i < N; i++) {
                    const x = padL + i * step + bw / 2;
                    const y = padT + ch - (ma[i] / max) * ch;
                    dPath += (i === 0 ? 'M' : 'L') + x.toFixed(1) + ',' + y.toFixed(1);
                  }

                  return (
                    <svg
                      ref={timelineSvgRef}
                      className="timeline-svg"
                      viewBox={`0 0 ${W} ${H}`}
                      onMouseDown={handleTimelineMouseDown}
                    >
                      {[0, 0.5, 1].map((t) => {
                        const y = Math.round(padT + ch * (1 - t));
                        const v = Math.round(max * t);
                        return (
                          <g key={t}>
                            <line
                              x1={padL}
                              x2={W - padR}
                              y1={y}
                              y2={y}
                              stroke="var(--border)"
                              strokeDasharray={t === 0 ? undefined : '2,3'}
                            />
                            <text
                              x={padL - 6}
                              y={y + 3}
                              textAnchor="end"
                              fontSize={10}
                              fill="var(--ink-3)"
                            >
                              {fmt(v)}
                            </text>
                          </g>
                        );
                      })}

                      {months.map((ym, i) => {
                        const v = vals[i];
                        const h = (v / max) * ch;
                        const x = padL + i * step;
                        const y = padT + ch - h;
                        return (
                          <g key={ym}>
                            <rect
                              className="tl-bar"
                              x={x.toFixed(1)}
                              y={y.toFixed(1)}
                              width={bw.toFixed(1)}
                              height={Math.max(1, h).toFixed(1)}
                              rx={1.5}
                              fill="var(--rw-accent)"
                              opacity={v === 0 ? 0.15 : 0.78}
                              onMouseEnter={(ev) =>
                                showTip(ev, `<b>${fmtMonth(ym)}</b><br>${fmt(v)} victims`)
                              }
                              onMouseMove={moveTip}
                              onMouseLeave={hideTip}
                            />
                            {ym.endsWith('-01') && (
                              <text
                                x={x + bw / 2}
                                y={H - 8}
                                textAnchor="middle"
                                fontSize={10}
                                fill="var(--ink-3)"
                              >
                                {ym.slice(0, 4)}
                              </text>
                            )}
                          </g>
                        );
                      })}

                      <path
                        d={dPath}
                        fill="none"
                        stroke="var(--teal)"
                        strokeWidth={1.75}
                        pointerEvents="none"
                      />

                      {annos.map(([ym, label]) => {
                        const idx = months.indexOf(ym);
                        if (idx < 0) return null;
                        const x = padL + idx * step + bw / 2;
                        return (
                          <g key={ym}>
                            <line
                              x1={x}
                              x2={x}
                              y1={padT + 2}
                              y2={padT + ch}
                              stroke="var(--ink-3)"
                              strokeWidth={0.8}
                              strokeDasharray="2,2"
                              pointerEvents="none"
                            />
                            <text
                              x={x + 3}
                              y={padT + 10}
                              fontSize={9.5}
                              fill="var(--ink-2)"
                              pointerEvents="none"
                            >
                              {label}
                            </text>
                          </g>
                        );
                      })}
                    </svg>
                  );
                })()}
              </div>
            </CardContent>
          </Card>

          {/* TILE 3: SECTORS TREEMAP */}
          <Card className="span-4">
            <CardHeader>
              <div className="tile-eyebrow">Victimology · Industry</div>
              <CardTitle>Sectors Targeted</CardTitle>
              <CardAction>
                <span className="tile-meta">
                  {(() => {
                    const unclass = exploreAgg.bySector.get('Unclassified') || 0;
                    return unclass ? `+${fmt(unclass)} unclassified` : 'Click to filter';
                  })()}
                </span>
              </CardAction>
            </CardHeader>
            <CardContent>
              <div className="treemap-box">
                {(() => {
                  const entries = [...exploreAgg.bySector.entries()]
                    .filter((d) => d[0] !== 'Unclassified')
                    .sort((a, b) => b[1] - a[1]);
                  const top = entries.slice(0, 11);
                  const otherSum = entries.slice(11).reduce((s, d) => s + d[1], 0);
                  if (otherSum > 0) top.push(['Other sectors', otherSum]);
                  const total = top.reduce((s, d) => s + d[1], 0);

                  if (total === 0) {
                    return <div className="empty">No classified sectors in selection</div>;
                  }

                  const W = 380;
                  const H = 228;
                  const rects = squarify(
                    top.map(([name, v]) => ({ name, v })),
                    0,
                    0,
                    W,
                    H
                  );

                  return (
                    <svg viewBox={`0 0 ${W} ${H}`} width="100%" height="228">
                      {rects.map((r, i) => {
                        const col = PAL[i % PAL.length];
                        const isSel = f.sector === r.name;
                        const pct = ((r.v / total) * 100).toFixed(1);
                        const w = Math.max(0, r.w - 2);
                        const h = Math.max(0, r.h - 2);
                        return (
                          <g
                            key={r.name}
                            className="tm-cell"
                            transform={`translate(${r.x + 1},${r.y + 1})`}
                            onClick={() => {
                              if (r.name === 'Other sectors') return;
                              setF((prev) => ({
                                ...prev,
                                sector: prev.sector === r.name ? null : r.name
                              }));
                              setTablePage(0);
                            }}
                            onMouseEnter={(ev) =>
                              showTip(
                                ev,
                                `<b>${r.name}</b><br>${fmt(r.v)} victims (${pct}% of classified)`
                              )
                            }
                            onMouseMove={moveTip}
                            onMouseLeave={hideTip}
                          >
                            <rect
                              width={w}
                              height={h}
                              rx={5}
                              fill={col}
                              opacity={f.sector && !isSel ? 0.35 : 0.86}
                            />
                            {w > 54 && h > 28 && (
                              <text
                                x={7}
                                y={16}
                                fontSize={w > 95 ? 11.5 : 10}
                                fontWeight={600}
                                fill="#fff"
                                pointerEvents="none"
                              >
                                {r.name.length > Math.floor(w / 6.5)
                                  ? r.name.slice(0, Math.floor(w / 6.5) - 1) + '…'
                                  : r.name}
                              </text>
                            )}
                            {w > 54 && h > 42 && (
                              <text
                                x={7}
                                y={30}
                                fontSize={10}
                                fill="rgba(255,255,255,.86)"
                                pointerEvents="none"
                              >
                                {fmt(r.v)} · {pct}%
                              </text>
                            )}
                          </g>
                        );
                      })}
                    </svg>
                  );
                })()}
              </div>
            </CardContent>
          </Card>

          {/* TILE 4: GROUP RANK SHIFT (BUMP CHART) */}
          <Card className="span-4">
            <CardHeader>
              <div className="tile-eyebrow">Momentum · 6 Quarters</div>
              <CardTitle>Group Rank Shift</CardTitle>
              <CardAction>
                <Button variant="ghost" size="xs" onClick={() => onChangeTab('compare')}>
                  Compare →
                </Button>
              </CardAction>
            </CardHeader>
            <CardContent>
              <div className="bump-wrap">
                {(() => {
                  const refDate = data.asOfDate || '2026-11-18';
                  const refYear = Number(refDate.slice(0, 4)) || 2026;
                  const refMonth = Number(refDate.slice(5, 7)) || 11;
                  let curQ = Math.ceil(refMonth / 3);
                  let curY = refYear;
                  const qtrs: string[] = [];
                  for (let qi = 0; qi < 6; qi++) {
                    qtrs.unshift(`${curY}-Q${curQ}`);
                    curQ--;
                    if (curQ < 1) {
                      curQ = 4;
                      curY--;
                    }
                  }
                  const qMaps = qtrs.map((q) => exploreAgg.byQuarterGroup.get(q) || new Map<string, number>());
                  const recentTotals = new Map<string, number>();
                  qMaps.forEach((m) => {
                    for (const [g, c] of m) recentTotals.set(g, (recentTotals.get(g) || 0) + c);
                  });
                  const topGroups = [...recentTotals.entries()]
                    .sort((a, b) => b[1] - a[1])
                    .slice(0, 6)
                    .map((d) => d[0]);

                  if (!topGroups.length) {
                    return <div className="empty">Not enough recent quarterly activity</div>;
                  }

                  const ranksByQ = qMaps.map((m) => {
                    const sorted = [...topGroups].sort((a, b) => (m.get(b) || 0) - (m.get(a) || 0));
                    const r = new Map<string, number>();
                    sorted.forEach((g, i) => r.set(g, i + 1));
                    return r;
                  });

                  const W = 380;
                  const H = 228;
                  const padL = 12;
                  const padR = 78;
                  const padT = 16;
                  const padB = 24;
                  const cw = W - padL - padR;
                  const ch = H - padT - padB;
                  const K = topGroups.length;
                  const xAt = (i: number) => padL + (i / (qtrs.length - 1)) * cw;
                  const yAt = (rk: number) => padT + ((rk - 1) / Math.max(1, K - 1)) * ch;

                  return (
                    <svg viewBox={`0 0 ${W} ${H}`} width="100%" height="228">
                      {qtrs.map((q, i) => (
                        <text
                          key={q}
                          x={xAt(i)}
                          y={H - 6}
                          textAnchor="middle"
                          fontSize={9.5}
                          fill="var(--ink-3)"
                        >
                          {q.replace('20', "'")}
                        </text>
                      ))}
                      {topGroups.map((g, gi) => {
                        const col = PAL[gi % PAL.length];
                        const pts = qtrs.map((_, qi) => [xAt(qi), yAt(ranksByQ[qi].get(g)!)]);
                        const d = pts
                          .map((p, i) => (i === 0 ? 'M' : 'L') + p[0].toFixed(1) + ',' + p[1].toFixed(1))
                          .join('');
                        const lastP = pts[pts.length - 1];

                        return (
                          <g
                            key={g}
                            style={{ cursor: 'pointer' }}
                            onClick={() =>
                              setSheet({ type: 'group', key: g, tab: 'overview', vq: '' })
                            }
                          >
                            <path
                              d={d}
                              fill="none"
                              stroke={col}
                              strokeWidth={2.4}
                              strokeLinecap="round"
                              opacity={0.9}
                            />
                            {pts.map((p, qi) => {
                              const cnt = qMaps[qi].get(g) || 0;
                              const rk = ranksByQ[qi].get(g)!;
                              return (
                                <circle
                                  key={qi}
                                  cx={p[0]}
                                  cy={p[1]}
                                  r={4}
                                  fill={col}
                                  stroke="var(--surface)"
                                  strokeWidth={1.5}
                                  onMouseEnter={(ev) =>
                                    showTip(ev, `<b>${g}</b> · ${qtrs[qi]}<br>Rank #${rk} · ${fmt(cnt)} victims`)
                                  }
                                  onMouseMove={moveTip}
                                  onMouseLeave={hideTip}
                                />
                              );
                            })}
                            <text
                              x={lastP[0] + 8}
                              y={lastP[1] + 4}
                              fontSize={11}
                              fontWeight={600}
                              fill={col}
                            >
                              #{ranksByQ[qtrs.length - 1].get(g)} {g}
                            </text>
                          </g>
                        );
                      })}
                    </svg>
                  );
                })()}
              </div>
            </CardContent>
          </Card>

          {/* TILE 5: GEOGRAPHY BARS */}
          <Card className="span-4">
            <CardHeader>
              <div className="tile-eyebrow">Geography · Top 8</div>
              <CardTitle>Countries Hit</CardTitle>
              <CardAction>
                <span className="tile-meta">{fmt(exploreAgg.byCountry.size)} countries</span>
              </CardAction>
            </CardHeader>
            <CardContent>
              <div className="hbar-list">
                {(() => {
                  const top = answerSummary.cRank.slice(0, 8);
                  if (!top.length) return <div className="empty">No country data</div>;
                  const max = top[0][1];
                  return top.map(([code, cnt]) => {
                    const pct = ((cnt / Math.max(1, answerSummary.n)) * 100).toFixed(1);
                    const active = f.country === code;
                    return (
                      <div
                        key={code}
                        className={`hbar ${active ? 'active' : ''}`}
                        onClick={() => {
                          setF((prev) => ({
                            ...prev,
                            country: prev.country === code ? null : code
                          }));
                          setTablePage(0);
                        }}
                        title={`${cname(code)}: ${fmt(cnt)} victims (${pct}%)`}
                      >
                        <div className="lbl">
                          <span className="code">{code}</span>
                          <span className="truncate">{cname(code)}</span>
                        </div>
                        <div className="track">
                          <div
                            className="fill"
                            style={{ width: `${((cnt / max) * 100).toFixed(1)}%` }}
                          />
                        </div>
                        <div className="val">{fmt(cnt)}</div>
                      </div>
                    );
                  });
                })()}
              </div>
            </CardContent>
          </Card>

          {/* TILE 6: 10x10 WAFFLE */}
          <Card className="span-4">
            <CardHeader>
              <div className="tile-eyebrow">Concentration · 10×10 Grid</div>
              <CardTitle>Share by Group</CardTitle>
              <CardAction>
                <span className="tile-meta">1 square = 1%</span>
              </CardAction>
            </CardHeader>
            <CardContent>
              {(() => {
                const total = Math.max(1, answerSummary.n);
                const top = answerSummary.gRank.slice(0, 6);
                const cells: { g: string; col: string }[] = [];
                top.forEach(([g, c], i) => {
                  const count = Math.round((c / total) * 100);
                  for (let k = 0; k < count && cells.length < 100; k++) {
                    cells.push({ g, col: PAL[i % PAL.length] });
                  }
                });
                while (cells.length < 100) {
                  cells.push({ g: 'Other groups', col: 'var(--border-strong)' });
                }

                return (
                  <div className="waffle-wrap">
                    <div className="waffle">
                      {cells.map((c, idx) => (
                        <div
                          key={idx}
                          className="waffle-cell"
                          style={{ background: c.col }}
                          title={c.g}
                          onClick={() => {
                            if (c.g !== 'Other groups') {
                              setF((prev) => ({
                                ...prev,
                                group: prev.group === c.g ? null : c.g
                              }));
                              setTablePage(0);
                            }
                          }}
                        />
                      ))}
                    </div>
                    <div className="waffle-legend">
                      {top.map(([g, c], i) => {
                        const pct = ((c / total) * 100).toFixed(1);
                        return (
                          <div
                            key={g}
                            className="wleg"
                            onClick={() => {
                              setF((prev) => ({
                                ...prev,
                                group: prev.group === g ? null : g
                              }));
                              setTablePage(0);
                            }}
                          >
                            <span className="sw" style={{ background: PAL[i % PAL.length] }} />
                            <span className="name truncate">{g}</span>
                            <span className="pct">{pct}%</span>
                          </div>
                        );
                      })}
                      <div className="wleg" style={{ cursor: 'default' }}>
                        <span className="sw" style={{ background: 'var(--border-strong)' }} />
                        <span className="name">All other groups</span>
                        <span className="pct">
                          {Math.max(
                            0,
                            100 -
                              top.reduce((s, d) => s + Math.round((d[1] / total) * 100), 0)
                          )}
                          %
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })()}
            </CardContent>
          </Card>

          {/* TILE 7: BREACH OVERLAP */}
          <Card className="span-4">
            <CardHeader>
              <div className="tile-eyebrow">Cross-Signal · HaveIBeenPwned</div>
              <CardTitle>Breach Overlap</CardTitle>
              <CardAction>
                <Button
                  variant="ghost"
                  size="xs"
                  onClick={() => {
                    setF((prev) => ({ ...prev, breachOnly: !prev.breachOnly }));
                    setTablePage(0);
                  }}
                >
                  {f.breachOnly ? 'Show all' : 'Filter matched →'}
                </Button>
              </CardAction>
            </CardHeader>
            <CardContent>
              {(() => {
                const bCounts = new Map<BreachRecord, number>();
                for (const v of exploreAgg.list) {
                  for (const b of v.breaches) {
                    bCounts.set(b, (bCounts.get(b) || 0) + 1);
                  }
                }
                const topB = [...bCounts.entries()]
                  .sort((a, b) => (b[0].rows || 0) - (a[0].rows || 0))
                  .slice(0, 3);

                return (
                  <div className="breach-callout">
                    <div className="breach-stat">
                      <div>
                        <div className="big">{fmt(exploreAgg.withBreach)}</div>
                        <div className="text-[11.5px] text-muted-foreground font-medium">
                          victims cross-linked to {fmt(exploreAgg.breachCount)} public breaches
                        </div>
                      </div>
                      <Badge variant="secondary">
                        {((exploreAgg.withBreach / Math.max(1, answerSummary.n)) * 100).toFixed(1)}% of view
                      </Badge>
                    </div>
                    <div className="breach-mini-list">
                      {topB.length ? (
                        topB.map(([b]) => (
                          <div
                            key={b.id}
                            className="bmini"
                            onClick={() => setSheet({ type: 'breach', key: b.id })}
                          >
                            <div className="min-w-0">
                              <div className="bname truncate">{b.name}</div>
                              <div className="bmeta">
                                {fmtDate(b.date)}
                                {b.actor ? ` · ${b.actor}` : ''}
                              </div>
                            </div>
                            <Badge variant="outline">{fmt(b.rows)} rows</Badge>
                          </div>
                        ))
                      ) : (
                        <div className="empty p-3.5">No linked breaches in this slice</div>
                      )}
                    </div>
                  </div>
                );
              })()}
            </CardContent>
          </Card>

          {/* TILE 8: TRY A QUESTION */}
          <Card className="span-4">
            <CardHeader>
              <div className="tile-eyebrow">Guided Pivots</div>
              <CardTitle>Try a Question</CardTitle>
              <CardAction>
                <span className="tile-meta">1-click slices</span>
              </CardAction>
            </CardHeader>
            <CardContent className="flex flex-col gap-2">
              {[
                {
                  q: 'Which groups surged in the last 90 days?',
                  sub: 'Recent momentum across active leak sites',
                  apply: () =>
                    setF({
                      group: null,
                      sector: null,
                      country: null,
                      period: '90d',
                      fromYm: null,
                      toYm: null,
                      q: '',
                      breachOnly: false
                    })
                },
                {
                  q: 'Who targets US Healthcare most heavily?',
                  sub: 'Hospital & clinical extortion claims',
                  apply: () =>
                    setF({
                      group: null,
                      sector: 'Healthcare',
                      country: 'US',
                      period: 'all',
                      fromYm: null,
                      toYm: null,
                      q: '',
                      breachOnly: false
                    })
                },
                {
                  q: 'How did Qilin overtake LockBit3 in 2025?',
                  sub: 'Open side-by-side group comparison',
                  apply: () => {
                    setCompareGroups(['lockbit3', 'qilin', 'ransomhub']);
                    onChangeTab('compare');
                  }
                },
                {
                  q: 'Which victims also had a public HIBP breach?',
                  sub: 'Cross-referenced credential & data dumps',
                  apply: () =>
                    setF({
                      group: null,
                      sector: null,
                      country: null,
                      period: 'all',
                      fromYm: null,
                      toYm: null,
                      q: '',
                      breachOnly: true
                    })
                }
              ].map((c, idx) => (
                <Button
                  key={idx}
                  variant="outline"
                  className="h-auto py-2 px-3 justify-between text-left font-normal"
                  onClick={() => {
                    c.apply();
                    setTablePage(0);
                  }}
                >
                  <div>
                    <div className="text-xs font-semibold text-foreground">{c.q}</div>
                    <div className="text-[11px] text-muted-foreground">{c.sub}</div>
                  </div>
                  <span className="text-primary font-semibold">→</span>
                </Button>
              ))}
            </CardContent>
          </Card>

          {/* TILE 9: RECENT VICTIMS / SHADCN TABLE */}
          <Card className="span-12">
            <CardHeader>
              <div>
                <div className="tile-eyebrow">Victim Feed · Click any record for full dossier</div>
                <CardTitle>Most Recent Matches</CardTitle>
              </div>
              <CardAction className="flex items-center gap-3">
                <span className="tile-meta">
                  {recentMode === 'cards'
                    ? `Showing latest ${Math.min(12, exploreAgg.list.length)} of ${fmt(
                        exploreAgg.list.length
                      )}`
                    : `Showing ${fmt(tablePage * 50 + 1)}–${fmt(
                        Math.min(exploreAgg.list.length, (tablePage + 1) * 50)
                      )} of ${fmt(exploreAgg.list.length)}`}
                </span>
                <Tabs
                  value={recentMode}
                  onValueChange={(val) => setRecentMode(val as 'cards' | 'table')}
                >
                  <TabsList>
                    <TabsTrigger value="cards" aria-label="Cards view" title="Cards view">
                      <LayoutGrid className="size-3.5" />
                    </TabsTrigger>
                    <TabsTrigger value="table" aria-label="Table view" title="Table view">
                      <Table2 className="size-3.5" />
                    </TabsTrigger>
                  </TabsList>
                </Tabs>
              </CardAction>
            </CardHeader>
            <CardContent>
              {exploreAgg.list.length === 0 ? (
                <div className="empty">No matching victims</div>
              ) : recentMode === 'cards' ? (
                <div className="vfeed">
                  {exploreAgg.list.slice(0, 12).map((v) => (
                    <Card
                      key={v.id}
                      size="sm"
                      className="cursor-pointer hover:ring-primary/40 transition-all"
                      onClick={() => setSheet({ type: 'victim', key: v.id })}
                    >
                      <CardContent className="flex flex-col gap-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="font-semibold text-[13.5px] leading-snug">{v.title}</div>
                          <div className="text-[11px] text-muted-foreground whitespace-nowrap num">
                            {fmtShort(v.date)}
                          </div>
                        </div>
                        {v.desc && (
                          <div className="text-xs text-muted-foreground line-clamp-2">{v.desc}</div>
                        )}
                        <div className="flex items-center gap-1.5 flex-wrap pt-1">
                          <RansomGroupBadge
                            name={v.group}
                            onClick={(e) => {
                              e.stopPropagation();
                              setSheet({ type: 'group', key: v.group, tab: 'overview', vq: '' });
                            }}
                          />
                          {v.country && <CountryFlagBadge code={v.country} />}
                          {v.sector && v.sector !== 'Unclassified' && (
                            <Badge variant="outline">{v.sector}</Badge>
                          )}
                          {v.dataSize && <Badge variant="secondary">{v.dataSize}</Badge>}
                          {v.breaches.length > 0 && (
                            <Badge variant="destructive">
                              {v.breaches.length} breach{v.breaches.length > 1 ? 'es' : ''}
                            </Badge>
                          )}
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              ) : (
                <div>
                  <div className="rounded-lg border">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Date</TableHead>
                          <TableHead>Victim</TableHead>
                          <TableHead>Group</TableHead>
                          <TableHead>Sector</TableHead>
                          <TableHead>Country</TableHead>
                          <TableHead>Data / Notes</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {exploreAgg.list.slice(tablePage * 50, (tablePage + 1) * 50).map((v) => (
                          <TableRow
                            key={v.id}
                            className="cursor-pointer"
                            onClick={() => setSheet({ type: 'victim', key: v.id })}
                          >
                            <TableCell className="num text-muted-foreground">
                              {fmtDate(v.date)}
                            </TableCell>
                            <TableCell className="font-semibold">
                              {v.title}{' '}
                              {v.website && (
                                <span className="text-muted-foreground font-normal text-xs">
                                  · {v.website}
                                </span>
                              )}
                            </TableCell>
                            <TableCell>
                              <RansomGroupBadge name={v.group} />
                            </TableCell>
                            <TableCell>{v.sector || '—'}</TableCell>
                            <TableCell>
                              {v.country ? <CountryFlagBadge code={v.country} /> : '—'}
                            </TableCell>
                            <TableCell className="space-x-1">
                              {v.dataSize && <Badge variant="secondary">{v.dataSize}</Badge>}
                              {v.ransom && <Badge variant="destructive">{v.ransom}</Badge>}
                              {v.breaches.length > 0 && (
                                <Badge variant="outline">
                                  {v.breaches.length} breach{v.breaches.length > 1 ? 'es' : ''}
                                </Badge>
                              )}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                  <div className="flex justify-between items-center mt-3">
                    <span className="tile-meta">
                      Page {tablePage + 1} of {Math.max(1, Math.ceil(exploreAgg.list.length / 50))}
                    </span>
                    <div className="flex gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={tablePage === 0}
                        onClick={() => setTablePage(Math.max(0, tablePage - 1))}
                      >
                        ← Previous
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={tablePage >= Math.ceil(exploreAgg.list.length / 50) - 1}
                        onClick={() => setTablePage(tablePage + 1)}
                      >
                        Next →
                      </Button>
                    </div>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </section>

      {/* ==================== COMPARE VIEW ==================== */}
      <section className={`view ${activeTab === 'compare' ? 'active' : ''}`} aria-label="Compare groups">
        <Card className="mb-4">
          <CardContent className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="tile-eyebrow mr-1">Comparing</span>
              {compareGroups.map((gName, i) => {
                const g = data.groupByName.get(gName);
                if (!g) return null;
                return (
                  <Badge
                    key={g.name}
                    variant="outline"
                    className="h-8 px-3 gap-2 text-sm font-semibold"
                  >
                    <span
                      className="size-2.5 rounded-full"
                      style={{ background: PAL[i % PAL.length] }}
                    />
                    <span>{g.name}</span>
                    <span className="text-xs text-muted-foreground font-normal">
                      ({fmt(g.victimCount)})
                    </span>
                    {compareGroups.length > 2 && (
                      <button
                        type="button"
                        className="ml-1 text-muted-foreground hover:text-destructive"
                        onClick={() =>
                          setCompareGroups(compareGroups.filter((_, idx) => idx !== i))
                        }
                      >
                        <X className="size-3.5" />
                      </button>
                    )}
                  </Badge>
                );
              })}

              {compareGroups.length < 3 && (
                <Popover open={compareAddOpen} onOpenChange={setCompareAddOpen}>
                  <PopoverTrigger
                    render={<Button variant="outline" size="sm" />}
                  >
                    + Add 3rd group
                  </PopoverTrigger>
                  <PopoverContent align="start" className="w-72 p-2">
                    <Input
                      placeholder="Filter groups…"
                      value={comparePopQuery}
                      onChange={(e) => setComparePopQuery(e.target.value)}
                      className="mb-2 h-8 text-xs"
                    />
                    <ScrollArea className="h-60">
                      <div className="flex flex-col gap-0.5 pr-2">
                        {data.groups
                          .filter(
                            (g) =>
                              !compareGroups.includes(g.name) &&
                              (!comparePopQuery ||
                                g.name.toLowerCase().includes(comparePopQuery.toLowerCase()))
                          )
                          .slice(0, 60)
                          .map((g) => (
                            <Button
                              key={g.name}
                              variant="ghost"
                              size="sm"
                              className="justify-between font-normal"
                              onClick={() => {
                                setCompareGroups([...compareGroups, g.name]);
                                setCompareAddOpen(false);
                              }}
                            >
                              <span>{g.name}</span>
                              <Badge variant="outline" className="text-[10px]">
                                {fmt(g.victimCount)}
                              </Badge>
                            </Button>
                          ))}
                      </div>
                    </ScrollArea>
                  </PopoverContent>
                </Popover>
              )}
            </div>

            <div className="flex items-center gap-2">
              <span className="tile-meta">Compare 2 or 3 ransomware groups side-by-side</span>
              <Button variant="outline" size="sm" onClick={() => onChangeTab('explore')}>
                ← Back to Explore
              </Button>
            </div>
          </CardContent>
        </Card>

        {(() => {
          const gs = compareGroups.map((n) => data.groupByName.get(n)).filter(Boolean) as GroupRecord[];
          if (!gs.length) return null;
          const byTotal = [...gs].sort((a, b) => b.victimCount - a.victimCount);
          const by90 = [...gs].sort((a, b) => b.last90 - a.last90);
          const earliest = [...gs]
            .filter((g) => g.firstSeen)
            .sort((a, b) => (a.firstSeen < b.firstSeen ? -1 : 1))[0];

          return (
            <div className="bento">
              <Card className="span-5">
                <CardHeader>
                  <div className="tile-eyebrow">Key Differences</div>
                  <CardTitle>How They Compare</CardTitle>
                </CardHeader>
                <CardContent>
                  <ul className="diff-bullets">
                    <li>
                      <strong>{byTotal[0].name}</strong> leads all-time volume with{' '}
                      <strong>{fmt(byTotal[0].victimCount)}</strong> victims ({fmt(byTotal[0].last365)} in the last 12 months).
                    </li>
                    <li>
                      In the last 90 days, <strong>{by90[0].name}</strong> is most active with{' '}
                      <strong>{fmt(by90[0].last90)}</strong> victims vs.{' '}
                      {by90
                        .slice(1)
                        .map((g) => `${g.name} (${fmt(g.last90)})`)
                        .join(' and ')}
                      .
                    </li>
                    {earliest && (
                      <li>
                        <strong>{earliest.name}</strong> has the longest track record (first seen{' '}
                        {fmtDate(earliest.firstSeen)}, last post {fmtDate(earliest.lastSeen)}).
                      </li>
                    )}
                    <li>
                      Primary sector focus:{' '}
                      {gs
                        .map((g) => {
                          const ts = g.topSectors.find((d) => d[0] !== 'Unclassified');
                          return `${g.name} → ${ts ? ts[0] : 'Unclassified'}`;
                        })
                        .join(' · ')}
                      .
                    </li>
                  </ul>
                </CardContent>
              </Card>

              <Card className="span-7">
                <CardHeader>
                  <div className="tile-eyebrow">Monthly Cadence · Last 24 Complete Months</div>
                  <CardTitle>Activity Head-to-Head</CardTitle>
                  <CardAction className="flex gap-3">
                    {gs.map((g, i) => (
                      <span
                        key={g.name}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold"
                      >
                        <span
                          className="size-2.5 rounded-xs"
                          style={{ background: PAL[i] }}
                        />
                        {g.name}
                      </span>
                    ))}
                  </CardAction>
                </CardHeader>
                <CardContent>
                  {(() => {
                    const months = data.months.slice(-25, -1);
                    const series = gs.map((g) => months.map((ym) => g.months.get(ym) || 0));
                    const max = Math.max(1, ...series.flat());
                    const W = 660;
                    const H = 185;
                    const padL = 34;
                    const padR = 12;
                    const padT = 12;
                    const padB = 24;
                    const cw = W - padL - padR;
                    const ch = H - padT - padB;
                    const xAt = (i: number) => padL + (i / (months.length - 1)) * cw;
                    const yAt = (v: number) => padT + ch - (v / max) * ch;

                    return (
                      <svg viewBox={`0 0 ${W} ${H}`} width="100%" height="185">
                        {[0, 0.5, 1].map((t) => {
                          const y = Math.round(padT + ch * (1 - t));
                          return (
                            <g key={t}>
                              <line
                                x1={padL}
                                x2={W - padR}
                                y1={y}
                                y2={y}
                                stroke="var(--border)"
                                strokeDasharray={t === 0 ? undefined : '2,3'}
                              />
                              <text
                                x={padL - 6}
                                y={y + 3}
                                textAnchor="end"
                                fontSize={10}
                                fill="var(--ink-3)"
                              >
                                {fmt(Math.round(max * t))}
                              </text>
                            </g>
                          );
                        })}
                        {months.map((ym, i) =>
                          i % 4 === 0 ? (
                            <text
                              key={ym}
                              x={xAt(i)}
                              y={H - 6}
                              textAnchor="middle"
                              fontSize={10}
                              fill="var(--ink-3)"
                            >
                              {fmtMonth(ym)}
                            </text>
                          ) : null
                        )}
                        {series.map((vals, gi) => {
                          const col = PAL[gi];
                          const d = vals
                            .map((v, i) => `${i === 0 ? 'M' : 'L'}${xAt(i).toFixed(1)},${yAt(v).toFixed(1)}`)
                            .join('');
                          return (
                            <g key={gs[gi].name}>
                              <path d={d} fill="none" stroke={col} strokeWidth={2.2} />
                              {vals.map((v, i) => (
                                <circle
                                  key={i}
                                  cx={xAt(i)}
                                  cy={yAt(v)}
                                  r={3}
                                  fill={col}
                                  onMouseEnter={(ev) =>
                                    showTip(
                                      ev,
                                      `<b>${gs[gi].name}</b> · ${fmtMonth(months[i])}<br>${fmt(v)} victims`
                                    )
                                  }
                                  onMouseMove={moveTip}
                                  onMouseLeave={hideTip}
                                />
                              ))}
                            </g>
                          );
                        })}
                      </svg>
                    );
                  })()}
                </CardContent>
              </Card>

              <div className="span-12 cmp-cols">
                {gs.map((g, i) => {
                  const col = PAL[i];
                  const topS = g.topSectors.filter((d) => d[0] !== 'Unclassified').slice(0, 5);
                  const topC = g.topCountries.slice(0, 5);
                  const maxS = topS[0]?.[1] || 1;
                  const maxC = topC[0]?.[1] || 1;

                  return (
                    <Card
                      key={g.name}
                      style={{ borderTop: `3px solid ${col}` }}
                    >
                      <CardHeader>
                        <CardTitle
                          className="text-lg font-bold cursor-pointer hover:underline"
                          onClick={() =>
                            setSheet({ type: 'group', key: g.name, tab: 'overview', vq: '' })
                          }
                        >
                          {g.name}
                        </CardTitle>
                        <CardAction>
                          <Badge
                            variant={
                              g.status === 'Active'
                                ? 'default'
                                : g.status === 'Seized'
                                ? 'destructive'
                                : 'secondary'
                            }
                          >
                            {g.status}
                          </Badge>
                        </CardAction>
                      </CardHeader>
                      <CardContent className="flex flex-col gap-4">
                        <div className="answer-kpis grid-cols-3 pt-0 border-t-0">
                          <div className="akpi">
                            <div className="v">{fmt(g.victimCount)}</div>
                            <div className="k">All-Time</div>
                          </div>
                          <div className="akpi">
                            <div className="v">{fmt(g.last90)}</div>
                            <div className="k">Last 90d</div>
                          </div>
                          <div className="akpi">
                            <div className="v">
                              {g.sitesUp}/{g.sites.length}
                            </div>
                            <div className="k">Sites Up</div>
                          </div>
                        </div>

                        <div className="flex justify-between text-xs text-muted-foreground">
                          <span>First: {fmtDate(g.firstSeen)}</span>
                          <span>Last: {fmtDate(g.lastSeen)}</span>
                        </div>

                        <div>
                          <div className="tile-eyebrow mb-1.5">Top Sectors</div>
                          <div className="hbar-list">
                            {topS.map(([s, c]) => (
                              <div
                                key={s}
                                className="hbar"
                                style={{ gridTemplateColumns: '110px 1fr 44px' }}
                              >
                                <div className="lbl truncate">{s}</div>
                                <div className="track">
                                  <div
                                    className="fill"
                                    style={{
                                      width: `${((c / maxS) * 100).toFixed(1)}%`,
                                      background: col
                                    }}
                                  />
                                </div>
                                <div className="val">{fmt(c)}</div>
                              </div>
                            ))}
                          </div>
                        </div>

                        <div>
                          <div className="tile-eyebrow mb-1.5">Top Countries</div>
                          <div className="hbar-list">
                            {topC.map(([c, n]) => (
                              <div
                                key={c}
                                className="hbar"
                                style={{ gridTemplateColumns: '110px 1fr 44px' }}
                              >
                                <div className="lbl truncate">
                                  <span className="code">{c}</span>
                                  {cname(c)}
                                </div>
                                <div className="track">
                                  <div
                                    className="fill"
                                    style={{
                                      width: `${((n / maxC) * 100).toFixed(1)}%`,
                                      background: col
                                    }}
                                  />
                                </div>
                                <div className="val">{fmt(n)}</div>
                              </div>
                            ))}
                          </div>
                        </div>

                        <div className="flex gap-2 pt-2">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setF({
                                group: g.name,
                                sector: null,
                                country: null,
                                period: 'all',
                                fromYm: null,
                                toYm: null,
                                q: '',
                                breachOnly: false
                              });
                              onChangeTab('explore');
                            }}
                          >
                            Filter in Explore →
                          </Button>
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() =>
                              setSheet({ type: 'group', key: g.name, tab: 'overview', vq: '' })
                            }
                          >
                            Full profile
                          </Button>
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            </div>
          );
        })()}
      </section>

      {/* ==================== GROUPS DIRECTORY VIEW ==================== */}
      <section className={`view ${activeTab === 'groups' ? 'active' : ''}`} aria-label="Groups directory">
        <div className="mb-3">
          <div className="tile-eyebrow">Threat Actor Directory</div>
          <h1 className="tile-title text-xl">{fmt(data.groups.length)} Ransomware Groups</h1>
        </div>

        {(() => {
          const groupDefaultSorts: SortRule[] = [{ id: 'g-def', field: 'victimCount', dir: 'desc' }];
          const statusOpts = Array.from(new Set(data.groups.map((g) => g.status))).sort().map((s) => ({ value: s, label: s }));
          const sectorOpts = data.sectors.map((s) => ({ value: s, label: s }));
          const countryOpts = [...data.counts.country.keys()].sort((a, b) => cname(a).localeCompare(cname(b))).map((c) => ({ value: c, label: cname(c) }));

          const groupFilterFields: FilterFieldDef<GroupRecord>[] = [
            { key: 'name', label: 'Group Name', type: 'text', getValue: (g) => g.name, placeholder: 'e.g. Akira, Qilin…' },
            { key: 'status', label: 'Status', type: 'select', getValue: (g) => g.status, options: statusOpts },
            { key: 'victimCount', label: 'Total Victims', type: 'number', getValue: (g) => g.victimCount },
            { key: 'last90', label: 'Last 90d Victims', type: 'number', getValue: (g) => g.last90 },
            { key: 'last30', label: 'Last 30d Victims', type: 'number', getValue: (g) => g.last30 },
            { key: 'firstSeen', label: 'First Seen', type: 'date', getValue: (g) => g.firstSeen },
            { key: 'lastSeen', label: 'Last Seen', type: 'date', getValue: (g) => g.lastSeen },
            { key: 'topCountry', label: 'Top Country', type: 'select', getValue: (g) => g.topCountries?.[0]?.[0] || '', options: countryOpts },
            { key: 'topSector', label: 'Top Sector', type: 'select', getValue: (g) => g.topSectors?.[0]?.[0] || '', options: sectorOpts },
            { key: 'sitesUp', label: 'Sites Online', type: 'number', getValue: (g) => g.sitesUp },
            { key: 'seized', label: 'Seized', type: 'boolean', getValue: (g) => g.seized },
            { key: 'desc', label: 'Description', type: 'text', getValue: (g) => g.desc }
          ];

          const groupSortFields: SortFieldDef<GroupRecord>[] = [
            { key: 'victimCount', label: 'Total Victims', type: 'number', getValue: (g) => g.victimCount, defaultDir: 'desc' },
            { key: 'last90', label: '90d Momentum', type: 'number', getValue: (g) => g.last90, defaultDir: 'desc' },
            { key: 'lastSeen', label: 'Last Seen', type: 'date', getValue: (g) => g.lastSeen, defaultDir: 'desc' },
            { key: 'firstSeen', label: 'First Seen', type: 'date', getValue: (g) => g.firstSeen, defaultDir: 'desc' },
            { key: 'name', label: 'Group Name', type: 'text', getValue: (g) => g.name, defaultDir: 'asc' },
            { key: 'status', label: 'Status', type: 'text', getValue: (g) => g.status, defaultDir: 'asc' }
          ];

          const q = gQuery.trim().toLowerCase();
          const searched = q
            ? data.groups.filter((g) => g.name.toLowerCase().includes(q) || (g.desc && g.desc.toLowerCase().includes(q)))
            : data.groups;
          const list = applySorts(evaluateFilters(searched, gFilterRules, groupFilterFields), gSortRules, groupSortFields);
          const activeCnt = list.filter((g) => g.status === 'Active').length;

          return (
            <>
              <div className="mb-3">
                <FilterSortBar
                  fields={groupFilterFields}
                  sortFields={groupSortFields}
                  filters={gFilterRules}
                  onChangeFilters={setGFilterRules}
                  sorts={gSortRules}
                  onChangeSorts={setGSortRules}
                  defaultSorts={groupDefaultSorts}
                  searchValue={gQuery}
                  onChangeSearch={setGQuery}
                  searchPlaceholder="Search group name…"
                  totalCount={data.groups.length}
                  filteredCount={list.length}
                  rightSlot={
                    <Tabs value={gLayout} onValueChange={(v) => setGLayout(v as 'cards' | 'table')}>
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
              </div>
              <div className="mb-3 text-xs text-muted-foreground">
                Showing <strong>{fmt(list.length)}</strong> of {fmt(data.groups.length)} groups ({fmt(activeCnt)} active in last 90d or with online leak site). Click any {gLayout === 'cards' ? 'card' : 'row'} for full dossier.
              </div>
              {gLayout === 'cards' ? (
                <div className="ggrid">
                  {list.map((g) => {
                    const topS = g.topSectors.find((d) => d[0] !== 'Unclassified');

                    const weeks = 26;
                    const bins = new Array(weeks).fill(0);
                    for (const v of g.victims) {
                      const age = data.maxDn - v.dn;
                      if (age >= 0 && age < weeks * 7) {
                        const bi = weeks - 1 - Math.floor(age / 7);
                        bins[bi]++;
                      }
                    }
                    const maxB = Math.max(1, ...bins);
                    const W = 240;
                    const H = 34;
                    const pts = bins
                      .map(
                        (v, i) =>
                          `${((i / (weeks - 1)) * W).toFixed(1)},${(
                            H -
                            3 -
                            (v / maxB) * (H - 8)
                          ).toFixed(1)}`
                      )
                      .join(' ');

                    return (
                      <Card
                        key={g.name}
                        size="sm"
                        className="cursor-pointer hover:ring-primary/40 transition-all"
                        onClick={() =>
                          setSheet({ type: 'group', key: g.name, tab: 'overview', vq: '' })
                        }
                      >
                        <CardHeader>
                          <div>
                            <CardTitle className="font-bold">{g.name}</CardTitle>
                            <CardDescription className="text-[11.5px]">
                              {g.firstSeen
                                ? `${fmtDate(g.firstSeen)} → ${fmtDate(g.lastSeen)}`
                                : 'No dated victims'}
                            </CardDescription>
                          </div>
                          <CardAction>
                            <Badge
                              variant={
                                g.status === 'Active'
                                  ? 'default'
                                  : g.status === 'Seized'
                                  ? 'destructive'
                                  : 'secondary'
                              }
                            >
                              {g.status}
                            </Badge>
                          </CardAction>
                        </CardHeader>
                        <CardContent className="flex flex-col gap-2.5">
                          <svg className="gcard-spark" viewBox={`0 0 ${W} ${H}`}>
                            <polyline
                              fill="none"
                              stroke={g.last90 > 0 ? 'var(--rw-accent)' : 'var(--ink-3)'}
                              strokeWidth={1.6}
                              points={pts}
                            />
                          </svg>
                          <div className="gcard-stats">
                            <div className="gs">
                              <div className="v">{fmt(g.victimCount)}</div>
                              <div className="k">Victims</div>
                            </div>
                            <div className="gs">
                              <div className="v">{fmt(g.last90)}</div>
                              <div className="k">Last 90d</div>
                            </div>
                            <div className="gs">
                              <div className="v">
                                {g.sitesUp}/{g.sites.length}
                              </div>
                              <div className="k">Sites Up</div>
                            </div>
                          </div>
                          {topS && (
                            <div className="text-[11.5px] text-muted-foreground">
                              Top sector: <strong className="text-foreground">{topS[0]}</strong> ({fmt(topS[1])})
                            </div>
                          )}
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>
              ) : (
                <Card>
                  <CardContent>
                    <div className="rounded-lg border">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Group</TableHead>
                            <TableHead>Status</TableHead>
                            <TableHead className="text-right">Total Victims</TableHead>
                            <TableHead className="text-right">Last 90d</TableHead>
                            <TableHead className="text-right">Last 12m</TableHead>
                            <TableHead>First Seen</TableHead>
                            <TableHead>Last Seen</TableHead>
                            <TableHead>Top Sector</TableHead>
                            <TableHead className="text-right">Sites Online</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {list.map((g) => {
                            const topS = g.topSectors.find((d) => d[0] !== 'Unclassified');
                            return (
                              <TableRow
                                key={g.name}
                                className="cursor-pointer"
                                onClick={() =>
                                  setSheet({ type: 'group', key: g.name, tab: 'overview', vq: '' })
                                }
                              >
                                <TableCell className="font-semibold">{g.name}</TableCell>
                                <TableCell>
                                  <Badge
                                    variant={
                                      g.status === 'Active'
                                        ? 'default'
                                        : g.status === 'Seized'
                                        ? 'destructive'
                                        : 'secondary'
                                    }
                                  >
                                    {g.status}
                                  </Badge>
                                </TableCell>
                                <TableCell className="num text-right font-semibold">
                                  {fmt(g.victimCount)}
                                </TableCell>
                                <TableCell className="num text-right">
                                  {fmt(g.last90)}
                                </TableCell>
                                <TableCell className="num text-right text-muted-foreground">
                                  {fmt(g.last365)}
                                </TableCell>
                                <TableCell className="num text-muted-foreground">
                                  {fmtDate(g.firstSeen)}
                                </TableCell>
                                <TableCell className="num text-muted-foreground">
                                  {fmtDate(g.lastSeen)}
                                </TableCell>
                                <TableCell>
                                  {topS ? (
                                    <span>
                                      {topS[0]}{' '}
                                      <span className="text-muted-foreground num text-xs">
                                        ({fmt(topS[1])})
                                      </span>
                                    </span>
                                  ) : (
                                    <span className="text-muted-foreground">—</span>
                                  )}
                                </TableCell>
                                <TableCell className="num text-right">
                                  {g.sitesUp}/{g.sites.length}
                                </TableCell>
                              </TableRow>
                            );
                          })}
                        </TableBody>
                      </Table>
                    </div>
                  </CardContent>
                </Card>
              )}
            </>
          );
        })()}
      </section>

      {/* ==================== VICTIMS DIRECTORY VIEW ==================== */}
      <section className={`view ${activeTab === 'victims' ? 'active' : ''}`} aria-label="Victims directory">
        <div className="mb-3">
          <div className="tile-eyebrow">Victim Incident Directory</div>
          <h1 className="tile-title text-xl">{fmt(data.victims.length)} Reported Ransomware Victims</h1>
        </div>

        {(() => {
          const victimDefaultSorts: SortRule[] = [{ id: 'v-def', field: 'date', dir: 'desc' }];
          const groupNames = data.groups.map((g) => g.name).sort();
          const sectorOpts = data.sectors.map((s) => ({ value: s, label: s }));
          const countryOpts = [...data.counts.country.keys()].sort((a, b) => cname(a).localeCompare(cname(b))).map((c) => ({ value: c, label: cname(c) }));

          const victimFilterFields: FilterFieldDef<VictimRecord>[] = [
            { key: 'title', label: 'Victim Name', type: 'text', getValue: (v) => v.title, placeholder: 'Organization name…' },
            { key: 'group', label: 'Group', type: 'text', getValue: (v) => v.group, suggestions: groupNames, placeholder: 'e.g. qilin, akira…' },
            { key: 'date', label: 'Date', type: 'date', getValue: (v) => v.date },
            { key: 'country', label: 'Country', type: 'select', getValue: (v) => v.country, options: countryOpts },
            { key: 'sector', label: 'Sector', type: 'select', getValue: (v) => v.sector, options: sectorOpts },
            { key: 'website', label: 'Website / Domain', type: 'text', getValue: (v) => v.website, placeholder: 'e.g. company.com' },
            { key: 'hasBreach', label: 'Has Breach Match', type: 'boolean', getValue: (v) => v.breaches.length > 0 },
            { key: 'breachNames', label: 'Matched Breach', type: 'multi', getValue: (v) => v.breaches.map((b) => b.name) },
            { key: 'dataSize', label: 'Data Size', type: 'text', getValue: (v) => v.dataSize },
            { key: 'ransom', label: 'Ransom Demand', type: 'text', getValue: (v) => v.ransom },
            { key: 'desc', label: 'Description', type: 'text', getValue: (v) => v.desc }
          ];

          const victimSortFields: SortFieldDef<VictimRecord>[] = [
            { key: 'date', label: 'Date', type: 'number', getValue: (v) => v.dn, defaultDir: 'desc' },
            { key: 'title', label: 'Victim Name', type: 'text', getValue: (v) => v.title, defaultDir: 'asc' },
            { key: 'group', label: 'Group', type: 'text', getValue: (v) => v.group, defaultDir: 'asc' },
            { key: 'country', label: 'Country', type: 'text', getValue: (v) => (v.country ? cname(v.country) : ''), defaultDir: 'asc' },
            { key: 'sector', label: 'Sector', type: 'text', getValue: (v) => v.sector, defaultDir: 'asc' },
            { key: 'breachCount', label: 'Breach Matches', type: 'number', getValue: (v) => v.breaches.length, defaultDir: 'desc' }
          ];

          const q = vQuery.trim().toLowerCase();
          const searched = q
            ? data.victims.filter(
                (v) =>
                  v.title.toLowerCase().includes(q) ||
                  v.group.toLowerCase().includes(q) ||
                  (v.website && v.website.toLowerCase().includes(q)) ||
                  (v.country && (v.country.toLowerCase().includes(q) || cname(v.country).toLowerCase().includes(q))) ||
                  (v.sector && v.sector.toLowerCase().includes(q))
              )
            : data.victims;

          const sorted = applySorts(evaluateFilters(searched, vFilterRules, victimFilterFields), vSortRules, victimSortFields);
          const perPage = vLayout === 'cards' ? 48 : 80;
          const maxPage = Math.max(0, Math.ceil(sorted.length / perPage) - 1);
          const safePage = Math.min(vPage, maxPage);
          const slice = sorted.slice(safePage * perPage, (safePage + 1) * perPage);

          return (
            <>
              <div className="mb-3">
                <FilterSortBar
                  fields={victimFilterFields}
                  sortFields={victimSortFields}
                  filters={vFilterRules}
                  onChangeFilters={(next) => {
                    setVFilterRules(next);
                    setVPage(0);
                  }}
                  sorts={vSortRules}
                  onChangeSorts={(next) => {
                    setVSortRules(next);
                    setVPage(0);
                  }}
                  defaultSorts={victimDefaultSorts}
                  searchValue={vQuery}
                  onChangeSearch={(val) => {
                    setVQuery(val);
                    setVPage(0);
                  }}
                  searchPlaceholder="Search victim, domain, group, country…"
                  totalCount={data.victims.length}
                  filteredCount={sorted.length}
                  rightSlot={
                    <Tabs value={vLayout} onValueChange={(v) => setVLayout(v as 'cards' | 'table')}>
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
              </div>
              <div className="flex items-center justify-between gap-2 flex-wrap mb-3 text-xs text-muted-foreground">
                <div>
                  Showing{' '}
                  <strong>
                    {sorted.length ? fmt(safePage * perPage + 1) : 0}–
                    {fmt(Math.min(sorted.length, (safePage + 1) * perPage))}
                  </strong>{' '}
                  of <strong>{fmt(sorted.length)}</strong> matching victims. Click any {vLayout === 'cards' ? 'card' : 'row'} for incident details.
                </div>
                {sorted.length > perPage && (
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="xs"
                      disabled={safePage === 0}
                      onClick={() => setVPage(Math.max(0, safePage - 1))}
                    >
                      ← Prev
                    </Button>
                    <span className="num text-xs">
                      Page {safePage + 1} / {maxPage + 1}
                    </span>
                    <Button
                      variant="outline"
                      size="xs"
                      disabled={safePage >= maxPage}
                      onClick={() => setVPage(Math.min(maxPage, safePage + 1))}
                    >
                      Next →
                    </Button>
                  </div>
                )}
              </div>

              {vLayout === 'cards' ? (
                <div className="vcards">
                  {slice.map((v) => (
                    <Card
                      key={v.id}
                      size="sm"
                      className="cursor-pointer hover:ring-primary/40 transition-all"
                      onClick={() => setSheet({ type: 'victim', key: v.id })}
                    >
                      <CardHeader className="pb-1">
                        <CardTitle className="text-[13.5px] font-bold leading-snug line-clamp-1">
                          {v.title}
                        </CardTitle>
                        <CardAction>
                          <span className="num text-[11px] text-muted-foreground whitespace-nowrap">
                            {fmtDate(v.date)}
                          </span>
                        </CardAction>
                        {v.website && (
                          <CardDescription className="text-[11px] font-mono truncate">
                            {v.website}
                          </CardDescription>
                        )}
                      </CardHeader>
                      <CardContent className="flex flex-col gap-2">
                        {v.desc && (
                          <p className="text-xs text-muted-foreground line-clamp-2 leading-relaxed">
                            {v.desc}
                          </p>
                        )}
                        <div className="flex flex-wrap gap-1 mt-auto pt-1">
                          <RansomGroupBadge
                            name={v.group}
                            onClick={(ev) => {
                              ev.stopPropagation();
                              setSheet({ type: 'group', key: v.group, tab: 'overview', vq: '' });
                            }}
                          />
                          {v.country && <CountryFlagBadge code={v.country} />}
                          {v.sector && v.sector !== 'Not Found' && (
                            <Badge variant="outline">{v.sector}</Badge>
                          )}
                          {v.dataSize && <Badge variant="secondary">{v.dataSize}</Badge>}
                          {v.breaches.length > 0 && (
                            <Badge variant="destructive">
                              {v.breaches.length} breach{v.breaches.length > 1 ? 'es' : ''}
                            </Badge>
                          )}
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              ) : (
                <Card>
                  <CardContent>
                    <div className="rounded-lg border">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Date</TableHead>
                            <TableHead>Victim</TableHead>
                            <TableHead>Group</TableHead>
                            <TableHead>Sector</TableHead>
                            <TableHead>Country</TableHead>
                            <TableHead>Data Size</TableHead>
                            <TableHead>Breach Match</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {slice.map((v) => (
                            <TableRow
                              key={v.id}
                              className="cursor-pointer"
                              onClick={() => setSheet({ type: 'victim', key: v.id })}
                            >
                              <TableCell className="num text-muted-foreground">
                                {fmtDate(v.date)}
                              </TableCell>
                              <TableCell>
                                <div className="font-semibold">{v.title}</div>
                                {v.website && (
                                  <div className="text-[11px] font-mono text-muted-foreground">
                                    {v.website}
                                  </div>
                                )}
                              </TableCell>
                              <TableCell>
                                <RansomGroupBadge
                                  name={v.group}
                                  onClick={(ev) => {
                                    ev.stopPropagation();
                                    setSheet({ type: 'group', key: v.group, tab: 'overview', vq: '' });
                                  }}
                                />
                              </TableCell>
                              <TableCell>{v.sector || '—'}</TableCell>
                              <TableCell>
                                {v.country ? <CountryFlagBadge code={v.country} /> : '—'}
                              </TableCell>
                              <TableCell>
                                {v.dataSize ? (
                                  <Badge variant="secondary">{v.dataSize}</Badge>
                                ) : (
                                  <span className="text-muted-foreground">—</span>
                                )}
                              </TableCell>
                              <TableCell>
                                {v.breaches.length ? (
                                  <Badge variant="destructive">
                                    {v.breaches[0].name} ({fmt(v.breaches[0].rows)})
                                  </Badge>
                                ) : (
                                  <span className="text-muted-foreground">—</span>
                                )}
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                  </CardContent>
                </Card>
              )}
            </>
          );
        })()}
      </section>

      {/* ==================== BREACHES VIEW ==================== */}
      <section className={`view ${activeTab === 'breaches' ? 'active' : ''}`} aria-label="Data breaches">
        <div className="mb-3">
          <div className="tile-eyebrow">HaveIBeenPwned Cross-Reference</div>
          <h1 className="tile-title text-xl">{fmt(data.breaches.length)} Public Data Breaches</h1>
        </div>

        <div className="bento mb-4">
          <Card className="span-5">
            <CardHeader>
              <div className="tile-eyebrow">Corpus Summary</div>
              <CardTitle>Breach Overview</CardTitle>
            </CardHeader>
            <CardContent>
              {(() => {
                const totalRows = data.breaches.reduce((s, b) => s + (b.rows || 0), 0);
                const verifiedCnt = data.breaches.filter((b) => b.verified).length;
                const withActor = data.breaches.filter((b) => b.actor).length;
                const linkedVictims = data.victims.filter((v) => v.breaches.length).length;
                return (
                  <div className="answer-kpis grid-cols-2 sm:grid-cols-4 pt-0 border-t-0">
                    <div className="akpi">
                      <div className="v">{fmt(data.breaches.length)}</div>
                      <div className="k">Breaches</div>
                      <div className="d">{fmt(verifiedCnt)} verified</div>
                    </div>
                    <div className="akpi">
                      <div className="v">{(totalRows / 1e9).toFixed(2)}B</div>
                      <div className="k">Rows Exposed</div>
                      <div className="d">Across all dumps</div>
                    </div>
                    <div className="akpi">
                      <div className="v">{fmt(linkedVictims)}</div>
                      <div className="k">Linked Victims</div>
                      <div className="d">Matched to ransomware</div>
                    </div>
                    <div className="akpi">
                      <div className="v">{fmt(withActor)}</div>
                      <div className="k">Named Actor</div>
                      <div className="d">Attributed in HIBP</div>
                    </div>
                  </div>
                );
              })()}
            </CardContent>
          </Card>

          <Card className="span-7">
            <CardHeader>
              <div className="tile-eyebrow">Breach Dates by Year</div>
              <CardTitle>Breaches by Year</CardTitle>
              <CardAction>
                <span className="tile-meta">Click a year bar to filter table</span>
              </CardAction>
            </CardHeader>
            <CardContent>
              {(() => {
                const byYear = new Map<number, number>();
                for (const b of data.breaches) {
                  const y = b.date ? +b.date.slice(0, 4) : 0;
                  if (y >= 2007 && y <= 2026) byYear.set(y, (byYear.get(y) || 0) + 1);
                }
                const yrs = [...byYear.entries()].sort((a, b) => a[0] - b[0]);
                const max = Math.max(1, ...yrs.map((d) => d[1]));
                const W = 640;
                const H = 130;
                const padL = 28;
                const padR = 10;
                const padT = 10;
                const padB = 22;
                const cw = W - padL - padR;
                const ch = H - padT - padB;
                const step = cw / yrs.length;
                const bw = Math.max(6, step - 4);

                return (
                  <svg viewBox={`0 0 ${W} ${H}`} width="100%" height="130">
                    {yrs.map(([y, c], i) => {
                      const h = (c / max) * ch;
                      const x = padL + i * step;
                      const yy = padT + ch - h;
                      const sel = bYear === String(y);
                      return (
                        <g
                          key={y}
                          style={{ cursor: 'pointer' }}
                          onClick={() => setBYear(bYear === String(y) ? null : String(y))}
                          onMouseEnter={(ev) => showTip(ev, `<b>${y}</b> · ${fmt(c)} breaches`)}
                          onMouseMove={moveTip}
                          onMouseLeave={hideTip}
                        >
                          <rect
                            x={x.toFixed(1)}
                            y={yy.toFixed(1)}
                            width={bw.toFixed(1)}
                            height={Math.max(2, h).toFixed(1)}
                            rx={2}
                            fill={sel ? 'var(--amber)' : 'var(--rw-accent)'}
                            opacity={bYear && !sel ? 0.35 : 0.85}
                          />
                          <text
                            x={x + bw / 2}
                            y={H - 6}
                            textAnchor="middle"
                            fontSize={9.5}
                            fill="var(--ink-3)"
                          >
                            {String(y).slice(2)}
                          </text>
                        </g>
                      );
                    })}
                  </svg>
                );
              })()}
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardContent>
            {(() => {
              const breachDefaultSorts: SortRule[] = [{ id: 'b-def', field: 'date', dir: 'desc' }];
              const dataClassSuggestions = Array.from(new Set(data.breaches.flatMap((b) => b.types || []))).sort();
              const breachFilterFields: FilterFieldDef<BreachRecord>[] = [
                { key: 'name', label: 'Breach Name', type: 'text', getValue: (b) => b.name, placeholder: 'e.g. Yazio, Adobe…' },
                { key: 'date', label: 'Breach Date', type: 'date', getValue: (b) => b.date },
                { key: 'rows', label: 'Records Exposed', type: 'number', getValue: (b) => b.rows || 0 },
                { key: 'actor', label: 'Attributed Actor', type: 'text', getValue: (b) => b.actor, placeholder: 'e.g. ShinyHunters…' },
                { key: 'verified', label: 'Verified', type: 'boolean', getValue: (b) => b.verified },
                { key: 'types', label: 'Data Classes', type: 'multi', getValue: (b) => b.types || [], suggestions: dataClassSuggestions },
                { key: 'linkedCount', label: 'Linked Victims', type: 'number', getValue: (b) => b.victims.length },
                { key: 'linkedVictims', label: 'Victim Names', type: 'multi', getValue: (b) => b.victims.map((v) => v.title) }
              ];
              const breachSortFields: SortFieldDef<BreachRecord>[] = [
                { key: 'date', label: 'Breach Date', type: 'date', getValue: (b) => b.date, defaultDir: 'desc' },
                { key: 'rows', label: 'Records Exposed', type: 'number', getValue: (b) => b.rows || 0, defaultDir: 'desc' },
                { key: 'victims', label: 'Linked Victims', type: 'number', getValue: (b) => b.victims.length, defaultDir: 'desc' },
                { key: 'name', label: 'Breach Name', type: 'text', getValue: (b) => b.name, defaultDir: 'asc' },
                { key: 'verified', label: 'Verified', type: 'boolean', getValue: (b) => b.verified, defaultDir: 'desc' }
              ];

              const q = bQuery.trim().toLowerCase();
              const searched = data.breaches.filter((b) => {
                if (bYear && (!b.date || !b.date.startsWith(bYear))) return false;
                if (
                  q &&
                  !(
                    b.name.toLowerCase().includes(q) ||
                    b.slug.toLowerCase().includes(q) ||
                    (b.actor && b.actor.toLowerCase().includes(q))
                  )
                ) {
                  return false;
                }
                return true;
              });
              const list = applySorts(evaluateFilters(searched, bFilterRules, breachFilterFields), bSortRules, breachSortFields);

              return (
                <div className="space-y-3">
                  <FilterSortBar
                    fields={breachFilterFields}
                    sortFields={breachSortFields}
                    filters={bFilterRules}
                    onChangeFilters={setBFilterRules}
                    sorts={bSortRules}
                    onChangeSorts={setBSortRules}
                    defaultSorts={breachDefaultSorts}
                    searchValue={bQuery}
                    onChangeSearch={setBQuery}
                    searchPlaceholder="Search breach or actor…"
                    totalCount={data.breaches.length}
                    filteredCount={list.length}
                    rightSlot={
                      bYear ? (
                        <Button variant="secondary" size="sm" className="h-8 px-2 text-xs gap-1 shrink-0" onClick={() => setBYear(null)}>
                          Year: {bYear} <X className="size-3" />
                        </Button>
                      ) : undefined
                    }
                  />
                  <div className="rounded-lg border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Breach</TableHead>
                        <TableHead>Date</TableHead>
                        <TableHead className="text-right">Rows Exposed</TableHead>
                        <TableHead>Attributed Actor</TableHead>
                        <TableHead>Verified</TableHead>
                        <TableHead>Data Classes Exposed</TableHead>
                        <TableHead className="text-right">Linked Victims</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {list.slice(0, 150).map((b) => (
                        <TableRow
                          key={b.id}
                          className="cursor-pointer"
                          onClick={() => setSheet({ type: 'breach', key: b.id })}
                        >
                          <TableCell className="font-semibold">{b.name}</TableCell>
                          <TableCell className="num text-muted-foreground">
                            {fmtDate(b.date)}
                          </TableCell>
                          <TableCell className="num text-right font-semibold">
                            {fmt(b.rows)}
                          </TableCell>
                          <TableCell>
                            {b.actor ? (
                              <Badge variant="destructive">{b.actor}</Badge>
                            ) : (
                              <span className="text-muted-foreground">—</span>
                            )}
                          </TableCell>
                          <TableCell>
                            {b.verified ? (
                              <Badge variant="secondary">Verified</Badge>
                            ) : (
                              <Badge variant="outline">Unverified</Badge>
                            )}
                          </TableCell>
                          <TableCell className="space-x-1">
                            {b.types.slice(0, 3).map((t) => (
                              <Badge key={t} variant="outline">
                                {t}
                              </Badge>
                            ))}
                            {b.types.length > 3 && (
                              <Badge variant="outline">+{b.types.length - 3}</Badge>
                            )}
                          </TableCell>
                          <TableCell className="num text-right">
                            {b.victims.length ? (
                              <Badge variant="default">{fmt(b.victims.length)}</Badge>
                            ) : (
                              '0'
                            )}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                  </div>
                </div>
              );
            })()}
          </CardContent>
        </Card>
      </section>

      {/* ==================== SHADCN SHEET DOSSIER ==================== */}
      <Sheet open={!!sheet} onOpenChange={(open) => !open && setSheet(null)}>
        <SheetContent
          side="bottom"
          className="max-h-[90vh] sm:max-h-[86vh] w-[min(1080px,100vw)] mx-auto rounded-t-2xl p-0 flex flex-col gap-0"
        >
          <SheetHeader className="px-4 sm:px-6 py-3.5 sm:py-4 border-b flex-col sm:flex-row sm:items-start justify-between gap-3 sm:gap-4 pr-12 sm:pr-14">
            <div className="min-w-0">
              {sheet?.type === 'group' && (() => {
                const g = data.groupByName.get(sheet.key);
                if (!g) return null;
                return (
                  <>
                    <div className="flex items-center gap-2 flex-wrap mb-1">
                      <span className="tile-eyebrow">Ransomware Group Dossier</span>
                      <Badge
                        variant={
                          g.status === 'Active'
                            ? 'default'
                            : g.status === 'Seized'
                            ? 'destructive'
                            : 'secondary'
                        }
                      >
                        {g.status}
                      </Badge>
                      {g.meta && <Badge variant="destructive">{g.meta}</Badge>}
                    </div>
                    <SheetTitle className="text-xl sm:text-2xl font-bold truncate">{g.name}</SheetTitle>
                    <SheetDescription className="text-xs sm:text-sm">
                      {fmt(g.victimCount)} reported victims · First seen {fmtDate(g.firstSeen)} · Last seen{' '}
                      {fmtDate(g.lastSeen)}
                    </SheetDescription>
                  </>
                );
              })()}

              {sheet?.type === 'victim' && (() => {
                const v = data.victims[sheet.key];
                if (!v) return null;
                return (
                  <>
                    <div className="flex items-center gap-2 flex-wrap mb-1">
                      <span className="tile-eyebrow">Victim Incident Record</span>
                      <RansomGroupBadge name={v.group} />
                      {v.country && <CountryFlagBadge code={v.country} showName />}
                      {v.sector && <Badge variant="outline">{v.sector}</Badge>}
                    </div>
                    <SheetTitle className="text-xl sm:text-2xl font-bold break-words">{v.title}</SheetTitle>
                    <SheetDescription className="text-xs sm:text-sm">
                      Discovered {fmtDate(v.date)}
                      {v.website ? ` · ${v.website}` : ''}
                    </SheetDescription>
                  </>
                );
              })()}

              {sheet?.type === 'breach' && (() => {
                const b = data.breaches[sheet.key];
                if (!b) return null;
                return (
                  <>
                    <div className="flex items-center gap-2 flex-wrap mb-1">
                      <span className="tile-eyebrow">Data Breach Record · HaveIBeenPwned</span>
                      <Badge variant={b.verified ? 'default' : 'outline'}>
                        {b.verified ? 'Verified' : 'Unverified'}
                      </Badge>
                      {b.actor && <Badge variant="destructive">{b.actor}</Badge>}
                    </div>
                    <SheetTitle className="text-xl sm:text-2xl font-bold break-words">{b.name}</SheetTitle>
                    <SheetDescription className="text-xs sm:text-sm">
                      Breach date {fmtDate(b.date)} · {fmt(b.rows)} records exposed
                    </SheetDescription>
                  </>
                );
              })()}
            </div>

            {sheet?.type === 'group' && (
              <div className="flex items-center gap-2 flex-wrap shrink-0">
                <Button
                  variant="outline"
                  size="sm"
                  className="text-xs h-7 px-2.5"
                  onClick={() => {
                    const gName = sheet.key;
                    setSheet(null);
                    setF({
                      group: gName,
                      sector: null,
                      country: null,
                      period: 'all',
                      fromYm: null,
                      toYm: null,
                      q: '',
                      breachOnly: false
                    });
                    onChangeTab('explore');
                  }}
                >
                  Filter in Explore →
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  className="text-xs h-7 px-2.5"
                  onClick={() => {
                    const gName = sheet.key;
                    setSheet(null);
                    onOpenFieldGuideGroup(gName, 'lineage');
                  }}
                >
                  Inspect Kinship →
                </Button>
              </div>
            )}
          </SheetHeader>

          <div className="flex-1 overflow-y-auto px-4 sm:px-6 pb-6 pt-0">
            {/* GROUP SHEET BODY */}
            {sheet?.type === 'group' && (() => {
              const g = data.groupByName.get(sheet.key);
              if (!g) return null;

              const activeMonths = [...g.months.entries()]
                .filter(([, cnt]) => cnt > 0)
                .sort((a, b) => (a[0] < b[0] ? -1 : 1));
              const max = Math.max(1, ...activeMonths.map(([, cnt]) => cnt));
              const W = 520;
              const H = 150;
              const padL = 28;
              const padR = 10;
              const padT = 12;
              const padB = 24;
              const cw = W - padL - padR;
              const ch = H - padT - padB;
              const step = activeMonths.length > 0 ? cw / activeMonths.length : cw;
              const bw = Math.min(28, Math.max(4, step - 3));

              const DONUT_PAL = [
                'var(--rw-accent)',
                'var(--teal)',
                'var(--amber)',
                'var(--purple)',
                'var(--green)',
                'var(--red)'
              ];
              const topS = g.topSectors.filter((d) => d[0] !== 'Unclassified').slice(0, 6);
              const topC = g.topCountries.slice(0, 6);
              const totalS = Math.max(1, topS.reduce((s, [, c]) => s + c, 0));
              const totalC = Math.max(1, topC.reduce((s, [, c]) => s + c, 0));

              const renderDonut = (
                items: [string, number][],
                total: number,
                formatLabel?: (k: string) => string
              ) => {
                if (!items.length) {
                  return <div className="empty">No classified data</div>;
                }
                const R = 48;
                const C = 2 * Math.PI * R;
                let acc = 0;
                return (
                  <div className="flex flex-col sm:flex-row items-center gap-5">
                    <svg viewBox="0 0 128 128" className="w-28 h-28 sm:w-32 sm:h-32 shrink-0">
                      <circle
                        cx={64}
                        cy={64}
                        r={R}
                        fill="none"
                        stroke="var(--bg-subtle)"
                        strokeWidth={18}
                      />
                      {items.map(([label, val], idx) => {
                        const frac = val / total;
                        const dash = frac * C;
                        const offset = -acc * C;
                        acc += frac;
                        const col = DONUT_PAL[idx % DONUT_PAL.length];
                        const fullLabel = formatLabel ? formatLabel(label) : label;
                        return (
                          <circle
                            key={label}
                            cx={64}
                            cy={64}
                            r={R}
                            fill="none"
                            stroke={col}
                            strokeWidth={18}
                            strokeDasharray={`${dash.toFixed(2)} ${C.toFixed(2)}`}
                            strokeDashoffset={offset.toFixed(2)}
                            transform="rotate(-90 64 64)"
                            style={{ cursor: 'pointer', transition: 'opacity 0.15s' }}
                            onMouseEnter={(ev) =>
                              showTip(
                                ev,
                                `<b>${fullLabel}</b><br>${fmt(val)} victims (${(frac * 100).toFixed(1)}%)`
                              )
                            }
                            onMouseMove={moveTip}
                            onMouseLeave={hideTip}
                          />
                        );
                      })}
                      <text
                        x={64}
                        y={61}
                        textAnchor="middle"
                        fontSize={15}
                        fontWeight={700}
                        fill="var(--ink)"
                      >
                        {fmt(total)}
                      </text>
                      <text
                        x={64}
                        y={76}
                        textAnchor="middle"
                        fontSize={9.5}
                        fill="var(--ink-3)"
                      >
                        top {items.length}
                      </text>
                    </svg>
                    <div className="flex-1 w-full space-y-1.5 min-w-0">
                      {items.map(([label, val], idx) => {
                        const pct = ((val / total) * 100).toFixed(1);
                        const col = DONUT_PAL[idx % DONUT_PAL.length];
                        const fullLabel = formatLabel ? formatLabel(label) : label;
                        return (
                          <div
                            key={label}
                            className="flex items-center justify-between gap-2 text-xs py-0.5"
                            onMouseEnter={(ev) =>
                              showTip(
                                ev,
                                `<b>${fullLabel}</b><br>${fmt(val)} victims (${pct}%)`
                              )
                            }
                            onMouseMove={moveTip}
                            onMouseLeave={hideTip}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className="size-2.5 rounded-xs shrink-0"
                                style={{ background: col }}
                              />
                              <span className="truncate text-foreground font-medium">
                                {fullLabel}
                              </span>
                            </div>
                            <div className="num text-muted-foreground whitespace-nowrap shrink-0">
                              <strong className="text-foreground">{fmt(val)}</strong> ({pct}%)
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              };

              const q = sheet.vq.trim().toLowerCase();
              const vlist = q
                ? g.victims.filter(
                    (v) =>
                      v.title.toLowerCase().includes(q) ||
                      v.sector.toLowerCase().includes(q) ||
                      v.country.toLowerCase().includes(q)
                  )
                : g.victims;

              const labelStride = Math.max(1, Math.ceil(activeMonths.length / 6));

              return (
                <Tabs
                  value={sheet.tab}
                  onValueChange={(val) => setSheet({ ...sheet, tab: val as any })}
                >
                  <div className="sticky top-0 z-20 bg-card/95 backdrop-blur-sm py-3 mb-4 border-b overflow-x-auto no-scrollbar">
                    <TabsList className="w-max sm:w-auto">
                      <TabsTrigger value="overview">Overview</TabsTrigger>
                      <TabsTrigger value="victims">Victims ({fmt(g.victimCount)})</TabsTrigger>
                      <TabsTrigger value="infra">Infrastructure ({g.sites.length})</TabsTrigger>
                      <TabsTrigger value="about">About &amp; Links</TabsTrigger>
                    </TabsList>
                  </div>

                  <TabsContent value="overview">
                    <div className="bento">
                      <Card className="span-7">
                        <CardHeader>
                          <div className="tile-eyebrow">Monthly Activity (Active Months Only)</div>
                          <CardTitle>Victims Claimed per Month</CardTitle>
                          <CardAction>
                            <span className="tile-meta">
                              {activeMonths.length} active month{activeMonths.length === 1 ? '' : 's'}
                            </span>
                          </CardAction>
                        </CardHeader>
                        <CardContent>
                          {activeMonths.length > 0 ? (
                            <svg viewBox={`0 0 ${W} ${H}`} width="100%" height="150">
                              {[0, 0.5, 1].map((t) => {
                                const y = padT + ch * (1 - t);
                                const val = Math.round(max * t);
                                return (
                                  <g key={t}>
                                    <line
                                      x1={padL}
                                      x2={W - padR}
                                      y1={y}
                                      y2={y}
                                      stroke="var(--border)"
                                      strokeDasharray="2 3"
                                    />
                                    <text
                                      x={padL - 5}
                                      y={y + 3}
                                      textAnchor="end"
                                      fontSize={9}
                                      fill="var(--ink-3)"
                                    >
                                      {val}
                                    </text>
                                  </g>
                                );
                              })}
                              {activeMonths.map(([ym, v], i) => {
                                const h = (v / max) * ch;
                                const x = padL + i * step + (step - bw) / 2;
                                const y = padT + ch - h;
                                const showLbl =
                                  i % labelStride === 0 || i === activeMonths.length - 1;
                                return (
                                  <g
                                    key={ym}
                                    style={{ cursor: 'pointer' }}
                                    onMouseEnter={(ev) =>
                                      showTip(
                                        ev,
                                        `<b>${fmtMonth(ym)}</b> (${ym})<br>${fmt(v)} victim${
                                          v === 1 ? '' : 's'
                                        } claimed`
                                      )
                                    }
                                    onMouseMove={moveTip}
                                    onMouseLeave={hideTip}
                                  >
                                    <rect
                                      x={x.toFixed(1)}
                                      y={padT}
                                      width={bw.toFixed(1)}
                                      height={ch}
                                      fill="transparent"
                                    />
                                    <rect
                                      x={x.toFixed(1)}
                                      y={y.toFixed(1)}
                                      width={bw.toFixed(1)}
                                      height={Math.max(2, h).toFixed(1)}
                                      rx={2}
                                      fill="var(--rw-accent)"
                                      opacity={0.9}
                                    />
                                    {showLbl && (
                                      <text
                                        x={x + bw / 2}
                                        y={H - 6}
                                        textAnchor="middle"
                                        fontSize={9}
                                        fill="var(--ink-3)"
                                      >
                                        {ym}
                                      </text>
                                    )}
                                  </g>
                                );
                              })}
                            </svg>
                          ) : (
                            <div className="empty">No dated monthly activity recorded</div>
                          )}
                        </CardContent>
                      </Card>

                      <Card className="span-5">
                        <CardHeader>
                          <div className="tile-eyebrow">Key Metrics</div>
                          <CardTitle>Operational Snapshot</CardTitle>
                        </CardHeader>
                        <CardContent>
                          <div className="answer-kpis grid-cols-2 pt-0 border-t-0">
                            <div className="akpi">
                              <div className="v">{fmt(g.victimCount)}</div>
                              <div className="k">All-Time Victims</div>
                            </div>
                            <div className="akpi">
                              <div className="v">{fmt(g.last90)}</div>
                              <div className="k">Last 90 Days</div>
                            </div>
                            <div className="akpi">
                              <div className="v">{fmt(g.last365)}</div>
                              <div className="k">Last 12 Months</div>
                            </div>
                            <div className="akpi">
                              <div className="v">
                                {g.sitesUp}/{g.sites.length}
                              </div>
                              <div className="k">Endpoints Online</div>
                            </div>
                          </div>
                        </CardContent>
                      </Card>

                      <Card className="span-6">
                        <CardHeader>
                          <div className="tile-eyebrow">Industry Breakdown</div>
                          <CardTitle>Top Sectors</CardTitle>
                        </CardHeader>
                        <CardContent>{renderDonut(topS, totalS)}</CardContent>
                      </Card>

                      <Card className="span-6">
                        <CardHeader>
                          <div className="tile-eyebrow">Geographic Breakdown</div>
                          <CardTitle>Top Countries</CardTitle>
                        </CardHeader>
                        <CardContent>
                          {renderDonut(topC, totalC, (c) => `${cname(c)} (${c})`)}
                        </CardContent>
                      </Card>
                    </div>
                  </TabsContent>

                  <TabsContent value="victims">
                    <div className="flex flex-wrap justify-between items-center gap-2 mb-3">
                      <div className="relative w-full sm:w-72">
                        <Search className="size-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <Input
                          type="search"
                          placeholder={`Filter ${g.name} victims…`}
                          value={sheet.vq}
                          onChange={(e) => setSheet({ ...sheet, vq: e.target.value })}
                          className="pl-8 h-8 text-xs w-full"
                        />
                      </div>
                      <span className="tile-meta">
                        Showing {Math.min(100, vlist.length)} of {fmt(vlist.length)}
                      </span>
                    </div>
                    <div className="rounded-lg border">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Date</TableHead>
                            <TableHead>Victim</TableHead>
                            <TableHead>Sector</TableHead>
                            <TableHead>Country</TableHead>
                            <TableHead>Data</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {vlist.slice(0, 100).map((v) => (
                            <TableRow
                              key={v.id}
                              className="cursor-pointer"
                              onClick={() => setSheet({ type: 'victim', key: v.id })}
                            >
                              <TableCell className="num text-muted-foreground">
                                {fmtDate(v.date)}
                              </TableCell>
                              <TableCell className="font-semibold">{v.title}</TableCell>
                              <TableCell>{v.sector}</TableCell>
                              <TableCell>
                                {v.country ? <CountryFlagBadge code={v.country} /> : '—'}
                              </TableCell>
                              <TableCell>
                                {v.dataSize && <Badge variant="secondary">{v.dataSize}</Badge>}
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                  </TabsContent>

                  <TabsContent value="infra">
                    <Alert className="mb-3 border-destructive/40 bg-destructive/10 text-destructive">
                      <ShieldAlert className="size-4" />
                      <AlertDescription>
                        Safety notice: Onion &amp; leak-site addresses are rendered as non-clickable text to prevent accidental navigation to active threat actor infrastructure.
                      </AlertDescription>
                    </Alert>
                    <div className="rounded-lg border">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Status</TableHead>
                            <TableHead>Type</TableHead>
                            <TableHead>Endpoint (defanged)</TableHead>
                            <TableHead>Last Scrape</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {g.sites.map((s, idx) => (
                            <TableRow key={idx}>
                              <TableCell>
                                <Badge variant={s.up ? 'default' : 'secondary'}>
                                  {s.up ? 'Online' : 'Offline'}
                                </Badge>
                              </TableCell>
                              <TableCell>
                                <Badge variant="outline">{s.type || 'DLS'}</Badge>
                              </TableCell>
                              <TableCell className="font-mono text-xs break-all">
                                {s.fqdn}
                              </TableCell>
                              <TableCell className="num text-muted-foreground">
                                {fmtDate(s.last)}
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                  </TabsContent>

                  <TabsContent value="about">
                    <div className="bento">
                      <Card className="span-7">
                        <CardHeader>
                          <div className="tile-eyebrow">Group Description</div>
                        </CardHeader>
                        <CardContent>
                          <p className="text-sm text-muted-foreground leading-relaxed">
                            {g.desc || 'No narrative description recorded for this group.'}
                          </p>
                        </CardContent>
                      </Card>
                      <Card className="span-5">
                        <CardHeader>
                          <div className="tile-eyebrow">External Advisories &amp; Research</div>
                        </CardHeader>
                        <CardContent>
                          {g.links.length ? (
                            <ul className="space-y-1.5 text-xs">
                              {g.links.map(([t, u], idx) => (
                                <li key={idx}>
                                  <a
                                    href={u}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-primary hover:underline inline-flex items-center gap-1"
                                  >
                                    <span>{t || u}</span>
                                    <ExternalLink className="size-3" />
                                  </a>
                                </li>
                              ))}
                            </ul>
                          ) : (
                            <div className="empty">No external profile links</div>
                          )}
                        </CardContent>
                      </Card>
                    </div>
                  </TabsContent>
                </Tabs>
              );
            })()}

            {/* VICTIM SHEET BODY */}
            {sheet?.type === 'victim' && (() => {
              const v = data.victims[sheet.key];
              if (!v) return null;
              const related = data.victims
                .filter(
                  (o) =>
                    o.id !== v.id &&
                    o.group === v.group &&
                    o.sector === v.sector &&
                    v.sector !== 'Unclassified'
                )
                .slice(0, 6);

              return (
                <div className="bento">
                  <Card className="span-7">
                    <CardHeader>
                      <div className="tile-eyebrow">Incident Summary</div>
                    </CardHeader>
                    <CardContent className="flex flex-col gap-4">
                      <p className="text-sm text-muted-foreground leading-relaxed">
                        {v.desc || 'No additional description published on the leak site.'}
                      </p>

                      <div className="answer-kpis grid-cols-2 sm:grid-cols-3 pt-0 border-t-0">
                        <div
                          className="akpi cursor-pointer"
                          onClick={() =>
                            setSheet({ type: 'group', key: v.group, tab: 'overview', vq: '' })
                          }
                        >
                          <div className="v text-red-600 dark:text-red-400 text-[15px] inline-flex items-center gap-1.5">
                            <Skull className="size-4 shrink-0" />
                            <span>{v.group} →</span>
                          </div>
                          <div className="k">Ransomware Group</div>
                        </div>
                        <div className="akpi">
                          <div className="v text-[14px]">
                            {v.country ? <CountryFlagBadge code={v.country} showName /> : '—'}
                          </div>
                          <div className="k">Country</div>
                        </div>
                        <div className="akpi">
                          <div className="v text-[15px]">{v.sector || 'Unclassified'}</div>
                          <div className="k">Sector</div>
                        </div>
                        <div className="akpi">
                          <div className="v text-[13.5px] font-mono break-all">
                            {v.website || '—'}
                          </div>
                          <div className="k">Website</div>
                        </div>
                        <div className="akpi">
                          <div className="v text-[15px]">{v.dataSize || '—'}</div>
                          <div className="k">Exfiltrated Data</div>
                        </div>
                        <div className="akpi">
                          <div className="v text-[15px]">{v.ransom || '—'}</div>
                          <div className="k">Ransom Note</div>
                        </div>
                      </div>
                      {v.postUrl && (
                        <div>
                          <div className="tile-eyebrow mb-1.5">
                            Defanged Leak Post Reference (non-clickable)
                          </div>
                          <div className="defang">
                            <span className="flex-1">{v.postUrl}</span>
                            <Button
                              variant="outline"
                              size="xs"
                              onClick={() => {
                                navigator.clipboard?.writeText(v.postUrl);
                                setCopiedUrl(true);
                                setTimeout(() => setCopiedUrl(false), 1500);
                              }}
                            >
                              {copiedUrl ? <Check className="size-3" /> : <Copy className="size-3" />}
                              <span>{copiedUrl ? 'Copied' : 'Copy'}</span>
                            </Button>
                          </div>
                        </div>
                      )}
                    </CardContent>
                  </Card>

                  <Card className="span-5">
                    <CardHeader>
                      <div className="tile-eyebrow">
                        Linked Public Data Breaches ({v.breaches.length})
                      </div>
                    </CardHeader>
                    <CardContent className="flex flex-col gap-3">
                      {v.breaches.length ? (
                        <div className="breach-mini-list">
                          {v.breaches.map((b) => (
                            <div
                              key={b.id}
                              className="bmini"
                              onClick={() => setSheet({ type: 'breach', key: b.id })}
                            >
                              <div>
                                <div className="bname">{b.name}</div>
                                <div className="bmeta">
                                  {fmtDate(b.date)} · {b.types.slice(0, 3).join(', ')}
                                </div>
                              </div>
                              <Badge variant="secondary">{fmt(b.rows)} rows</Badge>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="empty">No HaveIBeenPwned breach linked to this victim</div>
                      )}
                      {related.length > 0 && (
                        <>
                          <div className="tile-eyebrow mt-2">
                            Other {v.sector} victims by {v.group}
                          </div>
                          <div className="breach-mini-list">
                            {related.map((r) => (
                              <div
                                key={r.id}
                                className="bmini"
                                onClick={() => setSheet({ type: 'victim', key: r.id })}
                              >
                                <div className="bname truncate">{r.title}</div>
                                <span className="bmeta">{fmtShort(r.date)}</span>
                              </div>
                            ))}
                          </div>
                        </>
                      )}
                    </CardContent>
                  </Card>
                </div>
              );
            })()}

            {/* BREACH SHEET BODY */}
            {sheet?.type === 'breach' && (() => {
              const b = data.breaches[sheet.key];
              if (!b) return null;
              return (
                <div className="bento">
                  <Card className="span-5">
                    <CardHeader>
                      <div className="tile-eyebrow">Exposed Data Classes</div>
                    </CardHeader>
                    <CardContent className="flex flex-col gap-4">
                      <div className="flex flex-wrap gap-1.5">
                        {b.types.map((t) => (
                          <Badge key={t} variant="secondary">
                            {t}
                          </Badge>
                        ))}
                      </div>
                      {b.url && (
                        <div>
                          <Button
                            variant="outline"
                            size="sm"
                            render={
                              <a
                                href={b.url}
                                target="_blank"
                                rel="noopener noreferrer"
                              />
                            }
                          >
                            <span>View on HaveIBeenPwned</span>
                            <ExternalLink className="size-3.5" />
                          </Button>
                        </div>
                      )}
                    </CardContent>
                  </Card>

                  <Card className="span-7">
                    <CardHeader>
                      <div className="tile-eyebrow">
                        Linked Ransomware Victims ({fmt(b.victims.length)})
                      </div>
                    </CardHeader>
                    <CardContent>
                      {b.victims.length ? (
                        <div className="rounded-lg border">
                          <Table>
                            <TableHeader>
                              <TableRow>
                                <TableHead>Date</TableHead>
                                <TableHead>Victim</TableHead>
                                <TableHead>Group</TableHead>
                                <TableHead>Sector</TableHead>
                                <TableHead>Country</TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {b.victims.map((v) => (
                                <TableRow
                                  key={v.id}
                                  className="cursor-pointer"
                                  onClick={() => setSheet({ type: 'victim', key: v.id })}
                                >
                                  <TableCell className="num text-muted-foreground">
                                    {fmtDate(v.date)}
                                  </TableCell>
                                  <TableCell className="font-semibold">{v.title}</TableCell>
                                  <TableCell>
                                    <RansomGroupBadge name={v.group} />
                                  </TableCell>
                                  <TableCell>{v.sector}</TableCell>
                                  <TableCell>
                                    {v.country ? <CountryFlagBadge code={v.country} /> : '—'}
                                  </TableCell>
                                </TableRow>
                              ))}
                            </TableBody>
                          </Table>
                        </div>
                      ) : (
                        <div className="empty">No ransomware victims linked</div>
                      )}
                    </CardContent>
                  </Card>
                </div>
              );
            })()}
          </div>
        </SheetContent>
      </Sheet>
    </main>
  );
};
