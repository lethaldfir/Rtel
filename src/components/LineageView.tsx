import React, { useState, useMemo } from 'react';
import {
  UnifiedData,
  OrgRecord,
  GroupRecord,
  PairRecord,
  STATUS_COLOR,
  CLAN_SWATCH,
  fmt,
  fmtMonth,
  esc
} from '../services/rwData';
import { DrawerCardItem } from './FieldGuideDrawer';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Search, ArrowRight } from 'lucide-react';

interface LineageViewProps {
  data: UnifiedData;
  onOpenCard: (item: DrawerCardItem) => void;
  showTip: (ev: React.MouseEvent, html: string) => void;
  moveTip: (ev: React.MouseEvent) => void;
  hideTip: () => void;
}

function daysBetween(d1: string, d2: string): number {
  const t1 = Date.parse(d1);
  const t2 = Date.parse(d2);
  if (isNaN(t1) || isNaN(t2)) return 0;
  return Math.round((t2 - t1) / 86400000);
}

export const LineageView: React.FC<LineageViewProps> = ({
  data,
  onOpenCard,
  showTip,
  moveTip,
  hideTip
}) => {
  const MONTHS = data.MONTHS;
  const PAIRS = data.PAIRS;
  const MULTI = data.MULTI;
  const FAM = data.FAM;

  const firstMonth = MONTHS[0] || '2020-01';
  const lastMonth = MONTHS[MONTHS.length - 1] || '2026-11';
  const firstYear = firstMonth.slice(0, 4);
  const lastYear = lastMonth.slice(0, 4);
  const yearSpan = Math.max(1, Number(lastYear) - Number(firstYear) + 1);

  // Date bounds for continuous timelines (Second Bites)
  const { tMin, tMax, dateYearTicks } = useMemo(() => {
    const startMs = Date.parse(`${firstMonth}-01T00:00:00Z`) || Date.parse('2020-01-01T00:00:00Z');
    const ly = Number(lastYear) || 2026;
    const lm = Number(lastMonth.slice(5, 7)) || 12;
    // End of lastMonth (UTC start of following month)
    const endMs = Date.UTC(ly, lm, 1);
    const span = Math.max(1, endMs - startMs);
    const ticks: { year: string; pct: number }[] = [];
    for (let y = Number(firstYear); y <= ly; y++) {
      const ymMs = Date.UTC(y, 0, 1);
      const pct = Math.max(0, Math.min(100, ((ymMs - startMs) / span) * 100));
      ticks.push({ year: String(y), pct });
    }
    return { tMin: startMs, tMax: endMs, dateYearTicks: ticks };
  }, [firstMonth, firstYear, lastMonth, lastYear]);

  // Month index map and annual ticks for Name Lines
  const { monthIndexMap, monthYearTicks } = useMemo(() => {
    const map = new Map<string, number>();
    const N = Math.max(2, MONTHS.length);
    const ticks: { year: string; pct: number }[] = [];
    MONTHS.forEach((ym, i) => {
      map.set(ym, i);
      if (ym.endsWith('-01')) {
        ticks.push({ year: ym.slice(0, 4), pct: (i / (N - 1)) * 100 });
      }
    });
    return { monthIndexMap: map, monthYearTicks: ticks };
  }, [MONTHS]);

  // Second Bites state
  const [sbMode, setSbMode] = useState<'top' | 'simultaneous' | 'delayed' | 'three'>('top');
  const [sbSector, setSbSector] = useState<string>('all');
  const [sbSearch, setSbSearch] = useState<string>('');

  // Name Lines (Brand Family) state
  const [activeFamId, setActiveFamId] = useState<string>(FAM[0]?.id || 'lockbit');

  // Kinship Pairs state
  const [pairMinShared, setPairMinShared] = useState<number>(2);
  const [pairSort, setPairSort] = useState<'shared' | 'jaccard' | 'gap'>('shared');
  const [pairSearch, setPairSearch] = useState<string>('');

  const scrollToSection = (e: React.MouseEvent, id: string) => {
    e.preventDefault();
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const clanColor = (name: string) => {
    const idx = data.CLAN.get(name);
    return idx != null ? CLAN_SWATCH[idx % CLAN_SWATCH.length] : '#4f46e5';
  };

  // Hero derived KPIs & gap distribution
  const heroStats = useMemo(() => {
    const totalVictims = data.victims.length;
    const totalMultiOrgs = MULTI.length;
    const threePlus = MULTI.filter((m) => m.groups.length >= 3).length;
    const maxGroupsOnOne = MULTI.reduce((mx, m) => Math.max(mx, m.groups.length), 0);

    let sameWeek = 0;
    let totalLinks = 0;
    const gapBuckets = [
      { label: 'Same day (0d)', count: 0 },
      { label: '1–7 days', count: 0 },
      { label: '8–30 days', count: 0 },
      { label: '1–3 months', count: 0 },
      { label: '3–12 months', count: 0 },
      { label: '1+ years', count: 0 }
    ];

    MULTI.forEach((m) => {
      for (let i = 1; i < m.hits.length; i++) {
        const d = Math.abs(daysBetween(m.hits[0].d, m.hits[i].d));
        totalLinks++;
        if (d <= 7) sameWeek++;
        if (d === 0) gapBuckets[0].count++;
        else if (d <= 7) gapBuckets[1].count++;
        else if (d <= 30) gapBuckets[2].count++;
        else if (d <= 90) gapBuckets[3].count++;
        else if (d <= 365) gapBuckets[4].count++;
        else gapBuckets[5].count++;
      }
    });

    const topPair = [...PAIRS].sort((a, b) => b.shared - a.shared)[0] || {
      a: 'lockbit3',
      b: 'qilin',
      shared: 22
    };

    return {
      totalVictims,
      totalMultiOrgs,
      threePlus,
      maxGroupsOnOne,
      sameWeek,
      totalLinks: Math.max(1, totalLinks),
      gapBuckets,
      topPair
    };
  }, [data.victims.length, MULTI, PAIRS]);

  // Second Bites list
  const sbSectors = useMemo(() => {
    const sCounts: Record<string, number> = {};
    MULTI.forEach((m) => {
      if (m.sector && m.sector !== 'Unknown' && m.sector !== 'Unclassified') {
        sCounts[m.sector] = (sCounts[m.sector] || 0) + 1;
      }
    });
    return Object.entries(sCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);
  }, [MULTI]);

  const secondBitesData = useMemo(() => {
    const q = sbSearch.trim().toLowerCase();

    let list = MULTI.filter((m) => {
      if (sbSector !== 'all' && m.sector !== sbSector) return false;
      if (q) {
        const hitName = m.name.toLowerCase().includes(q);
        const hitGroup = m.groups.some((gName) => gName.toLowerCase().includes(q));
        if (!hitName && !hitGroup) return false;
      }
      if (sbMode === 'simultaneous') return m.spanDays <= 14;
      if (sbMode === 'delayed') return m.spanDays >= 180;
      if (sbMode === 'three') return m.groups.length >= 3;
      return true;
    });

    list = [...list].sort((a, b) => {
      if (sbMode === 'simultaneous') return a.spanDays - b.spanDays || b.groups.length - a.groups.length;
      if (sbMode === 'delayed') return b.spanDays - a.spanDays;
      return b.groups.length - a.groups.length || b.spanDays - a.spanDays;
    });

    return {
      shown: list,
      totalMatching: list.length
    };
  }, [MULTI, sbMode, sbSector, sbSearch]);

  const selectedFamily = useMemo(
    () => FAM.find((f) => f.id === activeFamId) || FAM[0],
    [FAM, activeFamId]
  );

  const pairsData = useMemo(() => {
    const q = pairSearch.trim().toLowerCase();
    const min2Count = PAIRS.filter((p) => p.shared >= 2).length;
    const min5Count = PAIRS.filter((p) => p.shared >= 5).length;
    const min10Count = PAIRS.filter((p) => p.shared >= 10).length;

    let list = PAIRS.filter((p) => {
      if (p.shared < pairMinShared) return false;
      if (q && !p.a.toLowerCase().includes(q) && !p.b.toLowerCase().includes(q)) return false;
      return true;
    });

    list = [...list].sort((a, b) => {
      if (pairSort === 'jaccard') return b.jaccard - a.jaccard || b.shared - a.shared;
      if (pairSort === 'gap') return a.medGap - b.medGap || b.shared - a.shared;
      return b.shared - a.shared || b.jaccard - a.jaccard;
    });

    return {
      shown: list.slice(0, 200),
      totalMatching: list.length,
      min2Count,
      min5Count,
      min10Count
    };
  }, [PAIRS, pairMinShared, pairSort, pairSearch]);

  const pctOfDate = (d: string) => {
    const t = Date.parse(d);
    if (isNaN(t)) return 0;
    return Math.max(0, Math.min(100, ((t - tMin) / Math.max(1, tMax - tMin)) * 100));
  };

  return (
    <div className="fg-scope">
      {/* Sub-masthead */}
      <div className="mast">
        <div className="mast-inner">
          <div className="brand">
            <span>Kinship &amp; Lineage Field Guide</span>
            <small>Vol. IV · Second Bites, Name Lines &amp; Kinship Pairs</small>
          </div>
          <nav className="plate-nav" aria-label="Lineage plates">
            <a href="#lin-secondbites" onClick={(e) => scrollToSection(e, 'lin-secondbites')}>
              <span className="rn">I</span>Second Bites
            </a>
            <a href="#lin-lineages" onClick={(e) => scrollToSection(e, 'lin-lineages')}>
              <span className="rn">II</span>Name Lines
            </a>
            <a href="#lin-pairs" onClick={(e) => scrollToSection(e, 'lin-pairs')}>
              <span className="rn">III</span>Kinship Pairs
            </a>
          </nav>
        </div>
      </div>

      <div className="page">
        {/* HERO */}
        <section className="hero">
          <div>
            <div className="kicker">
              Ransomware Kinship &amp; Rebrands · {firstYear} — {lastYear}
            </div>
            <h1>
              Kinship, rebrands, and the {fmt(MULTI.length)} organizations struck more than once.
            </h1>
            <p className="dek">
              Ransomware brands look separate on a leak site, yet the same affiliate crews, brokers, and
              exfiltrated corpora flow underneath them. Across <strong>{fmt(heroStats.totalVictims)}</strong>{' '}
              victim postings from {firstYear} to {lastYear}, <strong>{fmt(heroStats.totalMultiOrgs)}</strong>{' '}
              distinct organizations were claimed by two or more different groups — up to{' '}
              <strong>{heroStats.maxGroupsOnOne} groups on a single victim</strong> — exposing a living map of
              double-extortion handoffs, rebrands, and recycled breaches.
            </p>

            <div className="ledger">
              <div className="cell">
                <div className="lbl">Twice-Struck Orgs</div>
                <div className="val">{fmt(heroStats.totalMultiOrgs)}</div>
                <div className="sub">{fmt(heroStats.threePlus)} claimed by ≥3 groups</div>
              </div>
              <div className="cell">
                <div className="lbl">Kinship Links</div>
                <div className="val">{fmt(PAIRS.length)}</div>
                <div className="sub">Shared-victim co-claim pairs</div>
              </div>
              <div className="cell">
                <div className="lbl">Strongest Tie</div>
                <div className="val">{fmt(heroStats.topPair.shared)}</div>
                <div className="sub">
                  {heroStats.topPair.a} × {heroStats.topPair.b}
                </div>
              </div>
              <div className="cell">
                <div className="lbl">Same-Week Claims</div>
                <div className="val">{fmt(heroStats.sameWeek)}</div>
                <div className="sub">Posted within 7 days of 1st claim</div>
              </div>
            </div>
          </div>

          <div className="census-card">
            <div className="census-head">
              <h3>Time Elapsed Between 1st &amp; Subsequent Claims</h3>
              <span>{fmt(MULTI.length)} multi-claimed orgs</span>
            </div>
            {(() => {
              const buckets = heroStats.gapBuckets;
              const maxB = Math.max(1, ...buckets.map((b) => b.count));
              const W = 460;
              const H = 152;
              const padL = 98;
              const padR = 72;
              const padT = 8;
              const rowH = 23;
              const barMaxW = W - padL - padR;

              return (
                <svg id="gapSvg" viewBox={`0 0 ${W} ${H}`}>
                  {buckets.map((b, i) => {
                    const y = padT + i * rowH;
                    const bw = Math.max(3, (b.count / maxB) * barMaxW);
                    const pct = Math.round((b.count / heroStats.totalLinks) * 100);
                    return (
                      <g
                        key={b.label}
                        style={{ cursor: 'default' }}
                        onMouseEnter={(ev) =>
                          showTip(
                            ev,
                            `<div class="t-title">${esc(b.label)}</div>` +
                              `<div class="t-row"><span>Co-claim transitions</span><strong>${fmt(b.count)} (${pct}%)</strong></div>`
                          )
                        }
                        onMouseMove={moveTip}
                        onMouseLeave={hideTip}
                      >
                        <text
                          x={padL - 8}
                          y={y + 13}
                          textAnchor="end"
                          className="ax"
                          style={{ fill: 'var(--ink-2)', fontSize: 10.5 }}
                        >
                          {b.label}
                        </text>
                        <rect
                          x={padL}
                          y={y + 3}
                          width={barMaxW}
                          height={13}
                          rx={3}
                          fill="var(--border)"
                          opacity={0.45}
                        />
                        <rect
                          x={padL}
                          y={y + 3}
                          width={bw.toFixed(1)}
                          height={13}
                          rx={3}
                          fill={i <= 1 ? 'var(--teal)' : i >= 4 ? 'var(--red)' : 'var(--rw-accent)'}
                          opacity={0.88}
                        />
                        <text
                          x={padL + barMaxW + 6}
                          y={y + 13}
                          className="ax"
                          style={{ fontWeight: 600, fill: 'var(--ink)' }}
                        >
                          {fmt(b.count)} ({pct}%)
                        </text>
                      </g>
                    );
                  })}
                </svg>
              );
            })()}
            <div className="census-foot">
              <span>Tight clusters = dual affiliate posting</span>
              <span>Long gaps = repeat intrusion or recycled dump</span>
            </div>
          </div>
        </section>

        {/* ==================== PLATE I: SECOND BITES ==================== */}
        <section className="plate" id="lin-secondbites">
          <div className="plate-head">
            <div>
              <div className="plate-no">Plate I · Second Bites</div>
              <h2 className="plate-title">
                {fmt(MULTI.length)} organizations claimed by two to {heroStats.maxGroupsOnOne} different leak sites.
              </h2>
              <p className="plate-deck">
                Each horizontal thread below is one organization on a shared {firstYear}–{lastYear} timeline,
                with a colored dot for every ransomware group that claimed it. Same-day or overlapping claims
                are vertically staggered so every group stays visible.
              </p>
            </div>

            <div className="plate-controls">
              <div className="seg" role="group" aria-label="Filter pattern">
                <button
                  type="button"
                  className={sbMode === 'top' ? 'on' : ''}
                  onClick={() => setSbMode('top')}
                >
                  Most groups
                </button>
                <button
                  type="button"
                  className={sbMode === 'simultaneous' ? 'on' : ''}
                  onClick={() => setSbMode('simultaneous')}
                >
                  ≤14d apart
                </button>
                <button
                  type="button"
                  className={sbMode === 'delayed' ? 'on' : ''}
                  onClick={() => setSbMode('delayed')}
                >
                  ≥6mo apart
                </button>
                <button
                  type="button"
                  className={sbMode === 'three' ? 'on' : ''}
                  onClick={() => setSbMode('three')}
                >
                  3+ groups ({heroStats.threePlus})
                </button>
              </div>

              <div className="seg" role="group" aria-label="Sector filter">
                <button
                  type="button"
                  className={sbSector === 'all' ? 'on' : ''}
                  onClick={() => setSbSector('all')}
                >
                  All sectors
                </button>
                {sbSectors.slice(0, 4).map(([s, cnt]) => (
                  <button
                    key={s}
                    type="button"
                    className={sbSector === s ? 'on' : ''}
                    onClick={() => setSbSector(s)}
                  >
                    {s} ({cnt})
                  </button>
                ))}
              </div>

              <div className="relative w-full sm:w-56">
                <Search className="size-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <Input
                  type="search"
                  className="pl-8 h-8 text-xs w-full"
                  placeholder="Search victim or group…"
                  value={sbSearch}
                  onChange={(e) => setSbSearch(e.target.value)}
                />
              </div>
            </div>
          </div>

          <div className="plate-frame">
            <div className="bites-wrap">
              <div className="bites-scroll">
                <div className="bites-head-row">
                  <div>Organization ({fmt(secondBitesData.shown.length)})</div>
                  <div className="relative h-4 mx-1.5">
                    {dateYearTicks.map((t, ti) => (
                      <span
                        key={t.year}
                        className="absolute top-0 leading-4 text-[10px] font-semibold"
                        style={{
                          left: `${t.pct}%`,
                          transform:
                            ti === 0
                              ? 'translateX(0)'
                              : ti === dateYearTicks.length - 1
                              ? 'translateX(-80%)'
                              : 'translateX(-50%)'
                        }}
                      >
                        {t.year}
                      </span>
                    ))}
                  </div>
                  <div className="text-right">Groups</div>
                  <div className="text-right">Claim Span</div>
                </div>

                {secondBitesData.shown.length === 0 ? (
                  <div className="fg-empty">
                    <span>No multi-claimed organizations match your current filters.</span>
                    <Button
                      variant="outline"
                      size="xs"
                      onClick={() => {
                        setSbMode('top');
                        setSbSector('all');
                        setSbSearch('');
                      }}
                    >
                      Clear filters
                    </Button>
                  </div>
                ) : (
                  secondBitesData.shown.map((m: OrgRecord) => {
                    const x0 = pctOfDate(m.first);
                    const x1 = pctOfDate(m.last);
                    const gap = m.spanDays;
                    const gapLabel =
                      gap === 0
                        ? 'Same day'
                        : gap < 30
                        ? `${gap}d span`
                        : gap < 365
                        ? `${Math.round(gap / 30)}mo span`
                        : `${(gap / 365).toFixed(1)}yr span`;
                    const lineCol =
                      gap <= 14 ? 'var(--teal)' : gap >= 180 ? 'var(--red)' : 'var(--rw-accent)';

                    // Compute horizontal positions & deterministic vertical stagger for overlapping dots
                    const dotOffsets: number[] = [];
                    const dotPcts = m.hits.map((cl) => pctOfDate(cl.d));
                    const staggerPattern = [0, -4.5, 4.5, -7, 7];
                    for (let i = 0; i < dotPcts.length; i++) {
                      let clusterIdx = 0;
                      for (let j = i - 1; j >= 0; j--) {
                        if (Math.abs(dotPcts[i] - dotPcts[j]) < 1.8) {
                          clusterIdx++;
                        } else {
                          break;
                        }
                      }
                      dotOffsets.push(staggerPattern[clusterIdx % staggerPattern.length]);
                    }

                    return (
                      <div
                        key={m.key}
                        className="bite-row"
                        onClick={() => onOpenCard({ type: 'org', org: m })}
                        onMouseEnter={(ev) => {
                          const claimsHtml = m.hits
                            .map(
                              (c) =>
                                `<div class="t-row"><span>${esc(c.g)}</span><strong>${c.d}</strong></div>`
                            )
                            .join('');
                          showTip(
                            ev,
                            `<div class="t-title">${esc(m.name)}</div>` +
                              `<div class="t-sub">${esc(m.sector || 'Unclassified')}${
                                m.country ? ' · ' + esc(m.country) : ''
                              } · ${m.groups.length} groups (${gapLabel})</div>` +
                              claimsHtml
                          );
                        }}
                        onMouseMove={moveTip}
                        onMouseLeave={hideTip}
                      >
                        <div className="oname">
                          <strong>{m.name}</strong>
                          <span className="sub truncate">
                            {m.groups.join(' → ')}
                          </span>
                        </div>

                        <div className="relative h-7 mx-1.5">
                          <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 h-px bg-border" />
                          {dateYearTicks.map((t) => (
                            <div
                              key={t.year}
                              className="absolute top-1 bottom-1 w-px bg-border/60 pointer-events-none"
                              style={{ left: `${t.pct}%` }}
                            />
                          ))}
                          <div
                            className="absolute top-1/2 -translate-y-1/2 h-[2.5px] rounded-full opacity-75"
                            style={{
                              left: `${x0}%`,
                              width: `max(3px, ${Math.max(0, x1 - x0)}%)`,
                              background: lineCol
                            }}
                          />
                          {m.hits.map((cl, k) => {
                            const col = clanColor(cl.g);
                            const dy = dotOffsets[k];
                            return (
                              <div
                                key={`${cl.g}-${cl.d}-${k}`}
                                className="absolute size-2.5 rounded-full border-[1.5px] border-card shadow-xs"
                                style={{
                                  left: `${dotPcts[k]}%`,
                                  top: `calc(50% + ${dy}px)`,
                                  transform: 'translate(-50%, -50%)',
                                  background: col
                                }}
                              />
                            );
                          })}
                        </div>

                        <div className="gcnt">{m.groups.length} groups</div>
                        <div className="gspan">{gapLabel}</div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </section>

        {/* ==================== PLATE II: NAME LINES (LINEAGES) ==================== */}
        <section className="plate" id="lin-lineages">
          <div className="plate-head">
            <div>
              <div className="plate-no">Plate II · Name Lines</div>
              <h2 className="plate-title">
                How one cartel becomes multiple leak sites over {yearSpan} years.
              </h2>
              <p className="plate-deck">
                Select any brand family below to inspect how successor leak sites ignite as predecessor
                operations wind down or splinter. Click any strain row to open its full dossier.
              </p>
            </div>
          </div>

          <div className="plate-frame">
            <div className="rule-box">
              {FAM.map((fam) => (
                <div
                  key={fam.id}
                  className={`rule-card ${selectedFamily?.id === fam.id ? 'on' : ''}`}
                  onClick={() => setActiveFamId(fam.id)}
                >
                  <div className="rk">
                    {fam.members.length} strains · {fam.active} active
                  </div>
                  <h4>{fam.title}</h4>
                  <p>{fam.blurb}</p>
                  <div className="rmeta">
                    <span>{fmt(fam.total)} victims</span>
                    <span>{fam.internalShared} internal co-claims</span>
                  </div>
                </div>
              ))}
            </div>

            {selectedFamily && (
              <>
                <div className="mb-3 px-3.5 py-2.5 rounded-lg border bg-muted/40 text-xs text-muted-foreground flex flex-wrap items-center justify-between gap-2">
                  <span className="text-foreground font-medium">{selectedFamily.note}</span>
                  <span className="tabular-nums shrink-0">
                    Span: {fmtMonth(selectedFamily.first.slice(0, 7))} →{' '}
                    {fmtMonth(selectedFamily.last.slice(0, 7))} · {selectedFamily.internalPairs.length} cross-strain
                    links
                  </span>
                </div>

                <div className="lifelines-wrap">
                  <div className="ll-scroll">
                    <div className="ll-head-row">
                      <div>
                        {selectedFamily.title} ({selectedFamily.members.length} strains)
                      </div>
                      <div className="relative h-4 mx-1.5">
                        {monthYearTicks.map((t, ti) => (
                          <span
                            key={t.year}
                            className="absolute top-0 leading-4 text-[10px] font-semibold"
                            style={{
                              left: `${t.pct}%`,
                              transform:
                                ti === 0
                                  ? 'translateX(0)'
                                  : ti === monthYearTicks.length - 1
                                  ? 'translateX(-80%)'
                                  : 'translateX(-50%)'
                            }}
                          >
                            {t.year}
                          </span>
                        ))}
                      </div>
                      <div className="text-right">Victims</div>
                      <div className="text-right">First → Last</div>
                    </div>

                    {selectedFamily.members.map((g: GroupRecord) => {
                      const N = Math.max(2, MONTHS.length);
                      const fYm = (g.firstSeen || firstMonth).slice(0, 7);
                      const lYm = (g.lastSeen || fYm).slice(0, 7);
                      const i0 = Math.max(0, monthIndexMap.get(fYm) ?? 0);
                      const i1 = Math.max(i0, monthIndexMap.get(lYm) ?? i0);
                      const pctOf = (idx: number) => (idx / (N - 1)) * 100;
                      const x0 = pctOf(i0);
                      const x1 = pctOf(i1);
                      const dotCol = STATUS_COLOR[g.fgStatus] || '#64748b';
                      const col = clanColor(g.name);
                      const maxM = Math.max(1, ...Array.from(g.months.values()));

                      return (
                        <div
                          key={g.name}
                          className="ll-row"
                          onClick={() => onOpenCard({ type: 'group', name: g.name })}
                          onMouseEnter={(ev) =>
                            showTip(
                              ev,
                              `<div class="t-title">${esc(g.name)}</div>` +
                                `<div class="t-sub">${esc(g.fgStatus)} · ${fmt(g.victimCount)} claims</div>` +
                                `<div class="t-row"><span>Active span</span><strong>${fmtMonth(fYm)} → ${fmtMonth(lYm)}</strong></div>`
                            )
                          }
                          onMouseMove={moveTip}
                          onMouseLeave={hideTip}
                        >
                          <div className="gname">
                            <span className="dot" style={{ background: dotCol }} />
                            <span className="truncate">{g.name}</span>
                          </div>

                          <div className="relative h-6 mx-1.5">
                            <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 h-px bg-border" />
                            {monthYearTicks.map((t) => (
                              <div
                                key={t.year}
                                className="absolute top-0.5 bottom-0.5 w-px bg-border/60 pointer-events-none"
                                style={{ left: `${t.pct}%` }}
                              />
                            ))}
                            <div
                              className="absolute top-1/2 -translate-y-1/2 h-[2.5px] rounded-full opacity-55"
                              style={{
                                left: `${x0}%`,
                                width: `max(2px, ${Math.max(0, x1 - x0)}%)`,
                                background: col
                              }}
                            />
                            {Array.from(g.months.entries()).map(([ym, cnt]) => {
                              if (cnt <= 0) return null;
                              const idx = monthIndexMap.get(ym);
                              if (idx === undefined) return null;
                              const h = Math.min(20, 4 + Math.sqrt(cnt) * 1.4);
                              const op = Math.min(0.95, 0.38 + (cnt / maxM) * 0.6);
                              return (
                                <div
                                  key={ym}
                                  className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-[1px]"
                                  style={{
                                    left: `${pctOf(idx)}%`,
                                    width: '3.5px',
                                    height: `${h.toFixed(1)}px`,
                                    background: col,
                                    opacity: op
                                  }}
                                />
                              );
                            })}
                          </div>

                          <div className="gcount">{fmt(g.victimCount)}</div>
                          <div className="gspan text-muted-foreground">
                            {fYm.slice(0, 4)}–{lYm.slice(0, 4)}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </>
            )}
          </div>
        </section>

        {/* ==================== PLATE III: CO-CLAIM KINSHIP PAIRS ==================== */}
        <section className="plate" id="lin-pairs">
          <div className="plate-head">
            <div>
              <div className="plate-no">Plate III · Co-Claim Kinship Pairs</div>
              <h2 className="plate-title">
                {fmt(PAIRS.length)} group pairs linked by shared victims and posting order.
              </h2>
              <p className="plate-deck">
                Pairs are ordered by shared victim count or Jaccard similarity. Directional precedence tracks
                which leak site claims organizations first before the partner posts them. Click any pair to
                inspect shared victims in the dossier drawer.
              </p>
            </div>

            <div className="plate-controls">
              <div className="seg" role="group" aria-label="Minimum shared victims">
                <button
                  type="button"
                  className={pairMinShared === 1 ? 'on' : ''}
                  onClick={() => setPairMinShared(1)}
                >
                  All ({fmt(PAIRS.length)})
                </button>
                <button
                  type="button"
                  className={pairMinShared === 2 ? 'on' : ''}
                  onClick={() => setPairMinShared(2)}
                >
                  ≥2 shared ({fmt(pairsData.min2Count)})
                </button>
                <button
                  type="button"
                  className={pairMinShared === 5 ? 'on' : ''}
                  onClick={() => setPairMinShared(5)}
                >
                  ≥5 shared ({fmt(pairsData.min5Count)})
                </button>
                <button
                  type="button"
                  className={pairMinShared === 10 ? 'on' : ''}
                  onClick={() => setPairMinShared(10)}
                >
                  ≥10 shared ({fmt(pairsData.min10Count)})
                </button>
              </div>

              <div className="seg" role="group" aria-label="Sort pairs">
                <button
                  type="button"
                  className={pairSort === 'shared' ? 'on' : ''}
                  onClick={() => setPairSort('shared')}
                >
                  Most shared
                </button>
                <button
                  type="button"
                  className={pairSort === 'jaccard' ? 'on' : ''}
                  onClick={() => setPairSort('jaccard')}
                >
                  Jaccard %
                </button>
                <button
                  type="button"
                  className={pairSort === 'gap' ? 'on' : ''}
                  onClick={() => setPairSort('gap')}
                >
                  Tightest gap
                </button>
              </div>

              <div className="relative w-full sm:w-56">
                <Search className="size-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <Input
                  type="search"
                  className="pl-8 h-8 text-xs w-full"
                  placeholder="Filter group name…"
                  value={pairSearch}
                  onChange={(e) => setPairSearch(e.target.value)}
                />
              </div>
            </div>
          </div>

          <div className="plate-frame">
            <div className="lifelines-wrap">
              <div className="ll-scroll">
                <div className="kinship-head-row">
                  <div>
                    Pair ({fmt(pairsData.shown.length)}
                    {pairsData.totalMatching > pairsData.shown.length ? ` of ${fmt(pairsData.totalMatching)}` : ''})
                  </div>
                  <div className="text-right">Shared</div>
                  <div className="text-right">Jaccard</div>
                  <div>Precedence (1st → 2nd)</div>
                  <div className="text-right">Median Gap</div>
                </div>

                {pairsData.shown.length === 0 ? (
                  <div className="fg-empty">
                    <span>No co-claim pairs match your current filter.</span>
                    <Button
                      variant="outline"
                      size="xs"
                      onClick={() => {
                        setPairMinShared(1);
                        setPairSearch('');
                      }}
                    >
                      Reset filters
                    </Button>
                  </div>
                ) : (
                  pairsData.shown.map((p: PairRecord) => {
                    const leadPct = Math.round(p.leadRatio * 100);
                    return (
                      <div
                        key={`${p.a}|${p.b}`}
                        className="kinship-row"
                        onClick={() => onOpenCard({ type: 'pair', pair: p })}
                        onMouseEnter={(ev) =>
                          showTip(
                            ev,
                            `<div class="t-title">${esc(p.leadGroup)} → ${esc(p.followGroup)}</div>` +
                              `<div class="t-sub">${fmt(p.shared)} shared organizations</div>` +
                              `<div class="t-row"><span>${esc(p.leadGroup)} first</span><strong>${p.leadCount} (${leadPct}%)</strong></div>` +
                              `<div class="t-row"><span>${esc(p.followGroup)} first</span><strong>${p.followCount}</strong></div>` +
                              `<div class="t-row"><span>Same day</span><strong>${p.sameDay}</strong></div>` +
                              `<div class="t-row"><span>Jaccard similarity</span><strong>${(p.jaccard * 100).toFixed(1)}%</strong></div>`
                          )
                        }
                        onMouseMove={moveTip}
                        onMouseLeave={hideTip}
                      >
                        <div className="flex items-center gap-1.5 min-w-0 font-semibold">
                          <span
                            className="size-2 rounded-full shrink-0"
                            style={{ background: clanColor(p.leadGroup) }}
                          />
                          <span className="truncate text-foreground">{p.leadGroup}</span>
                          <ArrowRight className="size-3 text-muted-foreground shrink-0" />
                          <span
                            className="size-2 rounded-full shrink-0"
                            style={{ background: clanColor(p.followGroup) }}
                          />
                          <span className="truncate text-foreground">{p.followGroup}</span>
                        </div>

                        <div className="text-right font-semibold tabular-nums">{fmt(p.shared)}</div>

                        <div className="text-right tabular-nums text-muted-foreground">
                          {(p.jaccard * 100).toFixed(1)}%
                        </div>

                        <div className="flex items-center gap-2 min-w-0">
                          <div className="flex-1 h-1.5 rounded-full bg-muted overflow-hidden">
                            <div
                              className="h-full rounded-full"
                              style={{
                                width: `${leadPct}%`,
                                background: clanColor(p.leadGroup)
                              }}
                            />
                          </div>
                          <span className="text-[11px] tabular-nums text-muted-foreground whitespace-nowrap">
                            {leadPct}% 1st
                          </span>
                        </div>

                        <div className="text-right tabular-nums text-muted-foreground">
                          {p.medGap === 0 ? 'Same day' : `${fmt(p.medGap)}d`}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
