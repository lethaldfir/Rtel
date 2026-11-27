import React, { useState, useMemo } from 'react';
import {
  UnifiedData,
  GroupRecord,
  STATUS_COLOR,
  fmt,
  fmtMonth,
  esc
} from '../services/rwData';
import { DrawerCardItem } from './FieldGuideDrawer';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Search } from 'lucide-react';

interface EcosystemViewProps {
  data: UnifiedData;
  onOpenCard: (item: DrawerCardItem) => void;
  showTip: (ev: React.MouseEvent, html: string) => void;
  moveTip: (ev: React.MouseEvent) => void;
  hideTip: () => void;
}

type LifeStatusFilter = 'all' | 'active' | 'quiet' | 'defunct';
type LifeSortBy = 'v' | 'f' | 'span' | 'peak' | 'name';

interface EcoStrain {
  n: string;
  v: number;
  f: string;
  l: string;
  mc: number;
  pm: string;
  pv: number;
  ts: string;
  fgStatus: GroupRecord['fgStatus'];
  status: 'active' | 'quiet' | 'defunct';
  m: Record<string, number>;
}

function toEcoStrain(g: GroupRecord): EcoStrain {
  const mObj: Record<string, number> = {};
  let f = '';
  let l = '';
  let pm = '';
  let pv = 0;
  let mc = 0;
  for (const [ym, cnt] of g.months.entries()) {
    if (cnt > 0) {
      mObj[ym] = cnt;
      mc++;
      if (!f || ym < f) f = ym;
      if (!l || ym > l) l = ym;
      if (cnt > pv) {
        pv = cnt;
        pm = ym;
      }
    }
  }
  if (!f && g.firstSeen) f = g.firstSeen.slice(0, 7);
  if (!l && g.lastSeen) l = g.lastSeen.slice(0, 7);
  const topS = g.topSectors.find((d) => d[0] !== 'Unclassified');
  const status: 'active' | 'quiet' | 'defunct' =
    g.fgStatus === 'Active'
      ? 'active'
      : g.fgStatus === 'Quiet'
      ? 'quiet'
      : 'defunct';
  return {
    n: g.name,
    v: g.victimCount,
    f: f || '2020-01',
    l: l || '2020-01',
    mc,
    pm: pm || l || '2020-01',
    pv,
    ts: topS ? topS[0] : 'Unclassified',
    fgStatus: g.fgStatus,
    status,
    m: mObj
  };
}

export const EcosystemView: React.FC<EcosystemViewProps> = ({
  data,
  onOpenCard,
  showTip,
  moveTip,
  hideTip
}) => {
  const MONTHS = data.MONTHS;
  const GROUPS = useMemo(() => data.groups.map(toEcoStrain), [data.groups]);

  // Year tick positions aligned with MONTHS
  const yearTicks = useMemo(() => {
    const N = Math.max(2, MONTHS.length);
    const ticks: { year: string; pct: number }[] = [];
    MONTHS.forEach((ym, i) => {
      if (ym.endsWith('-01')) {
        ticks.push({ year: ym.slice(0, 4), pct: (i / (N - 1)) * 100 });
      }
    });
    return ticks;
  }, [MONTHS]);

  // Lifelines state
  const [lifeStatus, setLifeStatus] = useState<LifeStatusFilter>('all');
  const [lifeSort, setLifeSort] = useState<LifeSortBy>('v');
  const [lifeSearch, setLifeSearch] = useState('');

  const scrollToSection = (e: React.MouseEvent, id: string) => {
    e.preventDefault();
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  // Hero & Census derived stats
  const heroStats = useMemo(() => {
    const totalVictims = GROUPS.reduce((s, g) => s + g.v, 0);
    const activeCount = GROUPS.filter((g) => g.status === 'active').length;
    const quietCount = GROUPS.filter((g) => g.status === 'quiet').length;
    const defunctCount = GROUPS.filter((g) => g.status === 'defunct').length;
    const firstMonth = MONTHS[0] || '2020-01';
    const lastMonth = MONTHS[MONTHS.length - 1] || '2026-11';
    const firstYear = firstMonth.slice(0, 4);
    const lastYear = lastMonth.slice(0, 4);
    const yearSpan = Math.max(1, Number(lastYear) - Number(firstYear) + 1);
    const byY: Record<string, number> = {};
    GROUPS.forEach((g) => {
      Object.entries(g.m).forEach(([ym, c]) => {
        const y = ym.slice(0, 4);
        byY[y] = (byY[y] || 0) + c;
      });
    });
    const peakYear = Object.entries(byY).sort((a, b) => b[1] - a[1])[0] || [lastYear, 0];
    const monthlyTotals = MONTHS.map((m) =>
      GROUPS.reduce((s, g) => s + (g.m[m] || 0), 0)
    );
    const maxMonthlyTotal = Math.max(1, ...monthlyTotals);
    const mcs = GROUPS.filter((g) => g.mc > 0)
      .map((g) => g.mc)
      .sort((a, b) => a - b);
    const medianMonths = mcs.length ? mcs[Math.floor(mcs.length / 2)] : 0;

    return {
      totalVictims,
      activeCount,
      quietCount,
      defunctCount,
      firstMonth,
      lastMonth,
      firstYear,
      lastYear,
      yearSpan,
      peakYear,
      monthlyTotals,
      maxMonthlyTotal,
      medianMonths
    };
  }, [GROUPS, MONTHS]);

  // Lifelines calculation
  const lifelinesData = useMemo(() => {
    const q = lifeSearch.trim().toLowerCase();
    let list = GROUPS.filter((g) => {
      if (lifeStatus !== 'all' && g.status !== lifeStatus) return false;
      if (q && !g.n.toLowerCase().includes(q)) return false;
      return true;
    });

    const spanMonths = (g: EcoStrain) => {
      const i0 = MONTHS.indexOf(g.f);
      const i1 = MONTHS.indexOf(g.l);
      return i0 >= 0 && i1 >= 0 ? i1 - i0 + 1 : g.mc;
    };

    list = [...list].sort((a, b) => {
      if (lifeSort === 'v') return b.v - a.v;
      if (lifeSort === 'f') return a.f.localeCompare(b.f) || b.v - a.v;
      if (lifeSort === 'span') return spanMonths(b) - spanMonths(a) || b.v - a.v;
      if (lifeSort === 'peak') return b.pv - a.pv;
      if (lifeSort === 'name') return a.n.localeCompare(b.n);
      return 0;
    });

    return {
      shown: list,
      totalMatching: list.length,
      spanMonths
    };
  }, [GROUPS, MONTHS, lifeStatus, lifeSort, lifeSearch]);

  // Births & Silences calculation
  const turnoverData = useMemo(() => {
    const births: Record<string, EcoStrain[]> = {};
    const deaths: Record<string, EcoStrain[]> = {};
    MONTHS.forEach((m) => {
      births[m] = [];
      deaths[m] = [];
    });
    GROUPS.forEach((g) => {
      if (births[g.f]) births[g.f].push(g);
      if (g.status === 'defunct' && deaths[g.l]) deaths[g.l].push(g);
    });
    const activePerMonth = MONTHS.map((m) => GROUPS.filter((g) => (g.m[m] || 0) > 0).length);
    const maxB = Math.max(1, ...MONTHS.map((m) => births[m].length));
    const maxD = Math.max(1, ...MONTHS.map((m) => deaths[m].length));
    const maxBD = Math.max(maxB, maxD);
    const maxAct = Math.max(1, ...activePerMonth);

    const recentBirthCutoff = MONTHS[Math.max(0, MONTHS.length - 12)] || '2025-11';
    const recentDeathCutoff = MONTHS[Math.max(0, MONTHS.length - 24)] || '2024-11';

    const recentBirthList = GROUPS.filter((g) => g.v > 0 && g.f >= recentBirthCutoff)
      .sort((a, b) => b.v - a.v)
      .slice(0, 18);
    const recentDeathList = GROUPS.filter((g) => g.v > 0 && g.status === 'defunct' && g.l >= recentDeathCutoff)
      .sort((a, b) => b.v - a.v)
      .slice(0, 18);
    const recentBirths = GROUPS.filter((g) => g.v > 0 && g.f >= recentBirthCutoff).length;
    const recentDeaths = GROUPS.filter((g) => g.v > 0 && g.status === 'defunct' && g.l >= recentDeathCutoff).length;
    const peakActIdx = activePerMonth.indexOf(maxAct);
    const mid2020Idx = MONTHS.indexOf('2020-06');
    const mid2020Act = mid2020Idx >= 0 ? activePerMonth[mid2020Idx] : activePerMonth[0] || 0;

    return {
      births,
      deaths,
      activePerMonth,
      maxBD,
      maxAct,
      recentBirths,
      recentDeaths,
      recentBirthCutoff,
      recentDeathCutoff,
      recentBirthList,
      recentDeathList,
      peakActMonth: MONTHS[peakActIdx] || MONTHS[MONTHS.length - 1],
      mid2020Act
    };
  }, [GROUPS, MONTHS]);

  const monthIndexMap = useMemo(() => {
    const map = new Map<string, number>();
    MONTHS.forEach((m, idx) => map.set(m, idx));
    return map;
  }, [MONTHS]);

  return (
    <div className="fg-scope">
      {/* Sub-masthead */}
      <div className="mast">
        <div className="mast-inner">
          <div className="brand">
            <span>Ecosystem Field Guide</span>
            <small>Vol. II · Strain Lifelines &amp; Turnover</small>
          </div>
          <nav className="plate-nav" aria-label="Ecosystem plates">
            <a href="#eco-lifelines" onClick={(e) => scrollToSection(e, 'eco-lifelines')}>
              <span className="rn">I</span>Lifelines
            </a>
            <a href="#eco-turnover" onClick={(e) => scrollToSection(e, 'eco-turnover')}>
              <span className="rn">II</span>Births &amp; Silences
            </a>
          </nav>
        </div>
      </div>

      <div className="page">
        {/* HERO */}
        <section className="hero">
          <div>
            <div className="kicker">
              Ransomware Ecosystem Ecology · {heroStats.firstYear} — {heroStats.lastYear}
            </div>
            <h1>{fmt(GROUPS.length)} ransomware strains, observed in the wild.</h1>
            <p className="dek">
              Every ransomware leak site leaves a fossil trail: a first post, a monthly pulse of claimed
              victims, a preferred hunting ground, and — almost always — a sudden silence. Below is a{' '}
              {heroStats.yearSpan}-year ecological survey of <strong>{fmt(GROUPS.length)}</strong> distinct
              groups and the <strong>{fmt(heroStats.totalVictims)}</strong> victim postings they left behind
              between <strong>{fmtMonth(heroStats.firstMonth)}</strong> and{' '}
              <strong>{fmtMonth(heroStats.lastMonth)}</strong>.
            </p>

            <div className="ledger">
              <div className="cell">
                <div className="lbl">Specimens Observed</div>
                <div className="val">{fmt(GROUPS.length)}</div>
                <div className="sub">
                  {heroStats.activeCount} active · {heroStats.quietCount} quiet
                </div>
              </div>
              <div className="cell">
                <div className="lbl">Total Disclosures</div>
                <div className="val">{fmt(heroStats.totalVictims)}</div>
                <div className="sub">Across {MONTHS.length} calendar months</div>
              </div>
              <div className="cell">
                <div className="lbl">Peak Season</div>
                <div className="val">{heroStats.peakYear[0]}</div>
                <div className="sub">{fmt(heroStats.peakYear[1])} victims claimed</div>
              </div>
              <div className="cell">
                <div className="lbl">Extinct / Seized</div>
                <div className="val">{fmt(heroStats.defunctCount)}</div>
                <div className="sub">Silent ≥ 12 months or seized</div>
              </div>
            </div>
          </div>

          <div className="census-card">
            <div className="census-head">
              <h3>Monthly Victim Pulse &amp; Concurrency</h3>
              <span>{fmtMonth(heroStats.firstMonth)} – {fmtMonth(heroStats.lastMonth)}</span>
            </div>
            {(() => {
              const W = 460;
              const H = 158;
              const padL = 36;
              const padR = 10;
              const padT = 14;
              const padB = 22;
              const cw = W - padL - padR;
              const ch = H - padT - padB;
              const step = cw / Math.max(1, MONTHS.length);
              const bw = Math.max(1.8, step - 1);
              const midVal = Math.round(heroStats.maxMonthlyTotal / 2);
              return (
                <svg id="censusSvg" viewBox={`0 0 ${W} ${H}`}>
                  {[0, 0.5, 1].map((t) => {
                    const gy = padT + ch * (1 - t);
                    const lbl = t === 0 ? '0' : t === 1 ? fmt(heroStats.maxMonthlyTotal) : fmt(midVal);
                    return (
                      <g key={t}>
                        <line x1={padL} x2={W - padR} y1={gy} y2={gy} className="grid-line" />
                        <text x={padL - 5} y={gy + 3} textAnchor="end" className="ax" style={{ fontSize: 9 }}>
                          {lbl}
                        </text>
                      </g>
                    );
                  })}
                  {MONTHS.map((ym, i) => {
                    const cnt = heroStats.monthlyTotals[i];
                    const act = turnoverData.activePerMonth[i];
                    const h = (cnt / heroStats.maxMonthlyTotal) * ch;
                    const x = padL + i * step;
                    const y = padT + ch - h;
                    return (
                      <g
                        key={ym}
                        style={{ cursor: 'pointer' }}
                        onMouseEnter={(ev) =>
                          showTip(
                            ev,
                            `<div class="t-title">${esc(fmtMonth(ym))}</div>` +
                              `<div class="t-row"><span>Victims claimed</span><strong>${fmt(cnt)}</strong></div>` +
                              `<div class="t-row"><span>Active strains</span><strong>${fmt(act)}</strong></div>`
                          )
                        }
                        onMouseMove={moveTip}
                        onMouseLeave={hideTip}
                      >
                        <rect
                          x={x.toFixed(1)}
                          y={y.toFixed(1)}
                          width={bw.toFixed(1)}
                          height={Math.max(1.5, h).toFixed(1)}
                          rx={1.5}
                          fill="var(--rw-accent)"
                          opacity={0.85}
                        />
                        {ym.endsWith('-01') && (
                          <text
                            x={x + bw / 2}
                            y={H - 5}
                            textAnchor="middle"
                            className="ax"
                          >
                            {ym.slice(0, 4)}
                          </text>
                        )}
                      </g>
                    );
                  })}
                </svg>
              );
            })()}
            <div className="census-foot">
              <span>Peak concurrency: {turnoverData.maxAct} active groups ({fmtMonth(turnoverData.peakActMonth)})</span>
              <span>Click any group below for full dossier</span>
            </div>
          </div>
        </section>

        {/* ==================== PLATE I: LIFELINES ==================== */}
        <section className="plate" id="eco-lifelines">
          <div className="plate-head">
            <div>
              <div className="plate-no">Plate I · Lifelines</div>
              <h2 className="plate-title">Every group’s full span from first sighting to last post.</h2>
              <p className="plate-deck">
                Each horizontal row is one ransomware operation on a shared {heroStats.firstYear}–
                {heroStats.lastYear} time axis. Vertical ticks mark monthly victim claims; a ring marks its
                single highest-volume month.
              </p>
            </div>

            <div className="plate-controls">
              <div className="seg" role="group" aria-label="Filter by status">
                <button
                  type="button"
                  className={lifeStatus === 'all' ? 'on' : ''}
                  onClick={() => setLifeStatus('all')}
                >
                  All ({GROUPS.length})
                </button>
                <button
                  type="button"
                  className={lifeStatus === 'active' ? 'on' : ''}
                  onClick={() => setLifeStatus('active')}
                >
                  Active ({heroStats.activeCount})
                </button>
                <button
                  type="button"
                  className={lifeStatus === 'quiet' ? 'on' : ''}
                  onClick={() => setLifeStatus('quiet')}
                >
                  Quiet ({heroStats.quietCount})
                </button>
                <button
                  type="button"
                  className={lifeStatus === 'defunct' ? 'on' : ''}
                  onClick={() => setLifeStatus('defunct')}
                >
                  Extinct ({heroStats.defunctCount})
                </button>
              </div>

              <div className="seg" role="group" aria-label="Sort order">
                <button
                  type="button"
                  className={lifeSort === 'v' ? 'on' : ''}
                  onClick={() => setLifeSort('v')}
                >
                  Most victims
                </button>
                <button
                  type="button"
                  className={lifeSort === 'f' ? 'on' : ''}
                  onClick={() => setLifeSort('f')}
                >
                  Earliest
                </button>
                <button
                  type="button"
                  className={lifeSort === 'span' ? 'on' : ''}
                  onClick={() => setLifeSort('span')}
                >
                  Longest span
                </button>
                <button
                  type="button"
                  className={lifeSort === 'peak' ? 'on' : ''}
                  onClick={() => setLifeSort('peak')}
                >
                  Peak month
                </button>
                <button
                  type="button"
                  className={lifeSort === 'name' ? 'on' : ''}
                  onClick={() => setLifeSort('name')}
                >
                  A–Z
                </button>
              </div>

              <div className="relative w-full sm:w-56">
                <Search className="size-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <Input
                  type="search"
                  className="pl-8 h-8 text-xs w-full"
                  placeholder="Find strain (e.g. Akira)…"
                  value={lifeSearch}
                  onChange={(e) => setLifeSearch(e.target.value)}
                />
              </div>
            </div>
          </div>

          <div className="plate-frame">
            <div className="lifelines-wrap">
              <div className="ll-scroll">
                <div className="ll-head-row">
                  <div>Strain ({lifelinesData.shown.length})</div>
                  <div className="relative h-4 mx-1.5">
                    {yearTicks.map((t, ti) => (
                      <span
                        key={t.year}
                        className="absolute top-0 leading-4 text-[10px] font-semibold"
                        style={{
                          left: `${t.pct}%`,
                          transform:
                            ti === 0
                              ? 'translateX(0)'
                              : ti === yearTicks.length - 1
                              ? 'translateX(-80%)'
                              : 'translateX(-50%)'
                        }}
                      >
                        {t.year}
                      </span>
                    ))}
                  </div>
                  <div className="text-right">Victims</div>
                  <div className="text-right">Active Span</div>
                </div>

                {lifelinesData.shown.length === 0 ? (
                  <div className="fg-empty">
                    <span>No ransomware strains match the current filters.</span>
                    <Button
                      variant="outline"
                      size="xs"
                      onClick={() => {
                        setLifeStatus('all');
                        setLifeSearch('');
                      }}
                    >
                      Reset filters
                    </Button>
                  </div>
                ) : (
                  lifelinesData.shown.map((g) => {
                    const N = Math.max(2, MONTHS.length);
                    const i0 = Math.max(0, monthIndexMap.get(g.f) ?? 0);
                    const i1 = Math.max(i0, monthIndexMap.get(g.l) ?? i0);
                    const pctOf = (idx: number) => (idx / (N - 1)) * 100;
                    const x0 = pctOf(i0);
                    const x1 = pctOf(i1);
                    const pIdx = monthIndexMap.get(g.pm);
                    const px = pIdx !== undefined ? pctOf(pIdx) : null;
                    const dotCol = STATUS_COLOR[g.fgStatus] || '#64748b';
                    const barCol =
                      g.status === 'active'
                        ? 'var(--teal)'
                        : g.status === 'quiet'
                        ? 'var(--amber)'
                        : 'var(--rw-accent)';

                    return (
                      <div
                        key={g.n}
                        className="ll-row"
                        onClick={() => onOpenCard({ type: 'group', name: g.n })}
                        onMouseEnter={(ev) =>
                          showTip(
                            ev,
                            `<div class="t-title">${esc(g.n)}</div>` +
                              `<div class="t-sub">${esc(g.fgStatus)} · Top sector: ${esc(g.ts)}</div>` +
                              `<div class="t-row"><span>Total victims</span><strong>${fmt(g.v)}</strong></div>` +
                              `<div class="t-row"><span>Span</span><strong>${fmtMonth(g.f)} → ${fmtMonth(g.l)} (${g.mc} active mo.)</strong></div>` +
                              `<div class="t-row"><span>Peak month</span><strong>${fmtMonth(g.pm)} (${fmt(g.pv)})</strong></div>`
                          )
                        }
                        onMouseMove={moveTip}
                        onMouseLeave={hideTip}
                      >
                        <div className="gname">
                          <span className="dot" style={{ background: dotCol }} />
                          <span className="truncate">{g.n}</span>
                        </div>

                        <div className="relative h-[22px] mx-1.5">
                          {/* Baseline & annual ticks */}
                          <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 h-px bg-border" />
                          {yearTicks.map((t) => (
                            <div
                              key={t.year}
                              className="absolute top-0.5 bottom-0.5 w-px bg-border/60 pointer-events-none"
                              style={{ left: `${t.pct}%` }}
                            />
                          ))}
                          {/* Span bar */}
                          {g.v > 0 && (
                            <div
                              className="absolute top-1/2 -translate-y-1/2 h-[2px] rounded-full opacity-55"
                              style={{
                                left: `${x0}%`,
                                width: `max(2px, ${Math.max(0, x1 - x0)}%)`,
                                background: barCol
                              }}
                            />
                          )}
                          {/* Monthly bars */}
                          {Object.entries(g.m).map(([ym, cnt]) => {
                            const idx = monthIndexMap.get(ym);
                            if (idx === undefined) return null;
                            const h = Math.min(18, 4 + Math.sqrt(cnt) * 1.4);
                            const op = Math.min(0.95, 0.38 + (cnt / Math.max(1, g.pv)) * 0.6);
                            return (
                              <div
                                key={ym}
                                className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-[1px]"
                                style={{
                                  left: `${pctOf(idx)}%`,
                                  width: '3.5px',
                                  height: `${h.toFixed(1)}px`,
                                  background: barCol,
                                  opacity: op
                                }}
                              />
                            );
                          })}
                          {/* Peak marker ring */}
                          {px !== null && g.pv > 0 && (
                            <div
                              className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 size-2 rounded-full border-[1.5px] border-foreground bg-background/85 pointer-events-none"
                              style={{ left: `${px}%` }}
                            />
                          )}
                        </div>

                        <div className="gcount">{fmt(g.v)}</div>
                        <div className="gspan text-muted-foreground">
                          {g.mc} mo
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </section>

        {/* ==================== PLATE II: BIRTHS & SILENCES ==================== */}
        <section className="plate" id="eco-turnover">
          <div className="plate-head">
            <div>
              <div className="plate-no">Plate II · Births &amp; Silences</div>
              <h2 className="plate-title">For every group taken down, new leak sites continually open.</h2>
              <p className="plate-deck">
                Above the baseline, green bars count <strong>first sightings</strong> — months when a brand
                posted its very first victim. Below the baseline, red bars count{' '}
                <strong>last sightings</strong> of groups now silent or seized. The blue line traces total{' '}
                <strong>concurrently active groups</strong> each month.
              </p>
            </div>
            <div className="plate-controls">
              <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-md border bg-muted/40 text-xs text-foreground whitespace-nowrap">
                <span className="size-2.5 rounded-[2px] shrink-0" style={{ background: 'var(--teal)' }} />
                <span>
                  First sightings (+{turnoverData.recentBirths} since {fmtMonth(turnoverData.recentBirthCutoff)})
                </span>
              </div>
              <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-md border bg-muted/40 text-xs text-foreground whitespace-nowrap">
                <span className="size-2.5 rounded-[2px] shrink-0" style={{ background: 'var(--red)' }} />
                <span>
                  Last sightings (−{turnoverData.recentDeaths} since {fmtMonth(turnoverData.recentDeathCutoff)})
                </span>
              </div>
              <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-md border bg-muted/40 text-xs text-foreground whitespace-nowrap">
                <span className="w-3.5 h-0.5 rounded-full shrink-0" style={{ background: 'var(--rw-accent)' }} />
                <span>Concurrently active</span>
              </div>
            </div>
          </div>

          <div className="plate-frame">
            <div className="chart-scroll">
              {(() => {
                const N = Math.max(1, MONTHS.length);
                const W = 1140;
                const H = 320;
                const padL = 58;
                const padR = 62;
                const padT = 24;
                const padB = 30;
                const plotW = W - padL - padR;
                const plotH = H - padT - padB;
                const midY = padT + plotH * 0.54;
                const halfH = plotH * 0.42;
                const colW = plotW / N;

                const linePts = turnoverData.activePerMonth
                  .map((cnt, i) => {
                    const x = padL + (i + 0.5) * colW;
                    const y = padT + plotH - (cnt / turnoverData.maxAct) * (plotH * 0.88);
                    return `${x.toFixed(1)},${y.toFixed(1)}`;
                  })
                  .join(' ');

                return (
                  <svg
                    className="chart-svg"
                    viewBox={`0 0 ${W} ${H}`}
                    aria-label="Monthly group births and silences"
                  >
                    {MONTHS.map((ym, i) => {
                      if (ym.slice(5, 7) !== '01') return null;
                      const x = padL + (i + 0.5) * colW;
                      return (
                        <g key={ym}>
                          <line
                            x1={x}
                            x2={x}
                            y1={padT}
                            y2={padT + plotH}
                            className="grid-line"
                          />
                          <text x={x + 4} y={H - 8} className="ax">
                            {ym.slice(0, 4)}
                          </text>
                        </g>
                      );
                    })}

                    <line
                      x1={padL}
                      x2={W - padR}
                      y1={midY}
                      y2={midY}
                      stroke="var(--ink)"
                      strokeWidth={0.8}
                      opacity={0.45}
                    />
                    <text x={6} y={midY - halfH + 8} className="ax" style={{ fill: 'var(--teal)' }}>
                      +{turnoverData.maxBD} new
                    </text>
                    <text x={6} y={midY + 4} className="ax">
                      0
                    </text>
                    <text x={6} y={midY + halfH} className="ax" style={{ fill: 'var(--red)' }}>
                      −{turnoverData.maxBD} silent
                    </text>
                    <text
                      x={W - padR + 6}
                      y={padT + 10}
                      className="ax"
                      style={{ fill: 'var(--rw-accent)' }}
                    >
                      {turnoverData.maxAct} active
                    </text>
                    <text
                      x={W - padR + 6}
                      y={padT + plotH}
                      className="ax"
                      style={{ fill: 'var(--ink-3)' }}
                    >
                      0 active
                    </text>

                    {MONTHS.map((ym, i) => {
                      const b = turnoverData.births[ym];
                      const d = turnoverData.deaths[ym];
                      const act = turnoverData.activePerMonth[i];
                      const x = padL + i * colW + colW * 0.15;
                      const bw = Math.max(2, colW * 0.7);
                      const bh = (b.length / turnoverData.maxBD) * halfH;
                      const dh = (d.length / turnoverData.maxBD) * halfH;
                      const topGroup = b[0] || d[0];

                      return (
                        <g
                          key={ym}
                          style={{ cursor: topGroup ? 'pointer' : 'default' }}
                          onClick={() => {
                            if (topGroup) onOpenCard({ type: 'group', name: topGroup.n });
                          }}
                          onMouseEnter={(ev) => {
                            const bNames = b
                              .slice(0, 5)
                              .map((g) => g.n)
                              .join(', ');
                            const dNames = d
                              .slice(0, 5)
                              .map((g) => g.n)
                              .join(', ');
                            showTip(
                              ev,
                              `<div class="t-title">${esc(fmtMonth(ym))}</div>` +
                                `<div class="t-row"><span>Active strains</span><strong>${act}</strong></div>` +
                                `<div class="t-row"><span style="color:#34d399">First sightings</span><strong>+${
                                  b.length
                                }</strong></div>` +
                                (bNames
                                  ? `<div style="font-size:11px;opacity:.8;margin-top:2px">${esc(
                                      bNames
                                    )}${b.length > 5 ? '…' : ''}</div>`
                                  : '') +
                                `<div class="t-row" style="margin-top:4px"><span style="color:#f87171">Last sightings</span><strong>−${
                                  d.length
                                }</strong></div>` +
                                (dNames
                                  ? `<div style="font-size:11px;opacity:.8;margin-top:2px">${esc(
                                      dNames
                                    )}${d.length > 5 ? '…' : ''}</div>`
                                  : '')
                            );
                          }}
                          onMouseMove={moveTip}
                          onMouseLeave={hideTip}
                        >
                          <rect
                            x={padL + i * colW}
                            y={padT}
                            width={colW}
                            height={plotH}
                            fill="transparent"
                          />
                          {bh > 0 && (
                            <rect
                              x={x}
                              y={midY - bh}
                              width={bw}
                              height={bh}
                              fill="var(--teal)"
                              opacity={0.85}
                              rx={1}
                            />
                          )}
                          {dh > 0 && (
                            <rect
                              x={x}
                              y={midY + 1}
                              width={bw}
                              height={dh}
                              fill="var(--red)"
                              opacity={0.8}
                              rx={1}
                            />
                          )}
                        </g>
                      );
                    })}

                    <polyline
                      points={linePts}
                      fill="none"
                      stroke="var(--rw-accent)"
                      strokeWidth={2}
                      opacity={0.95}
                      pointerEvents="none"
                    />
                  </svg>
                );
              })()}
            </div>

            <div className="bs-cols">
              <div className="bs-col">
                <h4>
                  Recent Emergence (First Seen {fmtMonth(turnoverData.recentBirthCutoff)} –{' '}
                  {fmtMonth(heroStats.lastMonth)})
                </h4>
                <div className="pill-list">
                  {turnoverData.recentBirthList.map((g) => (
                    <button
                      key={g.n}
                      type="button"
                      className="pill"
                      onClick={() => onOpenCard({ type: 'group', name: g.n })}
                    >
                      <strong>{g.n}</strong> · {fmt(g.v)} ({fmtMonth(g.f)})
                    </button>
                  ))}
                </div>
              </div>
              <div className="bs-col">
                <h4>
                  Recent Silences &amp; Seizures (Last Post ≥ {fmtMonth(turnoverData.recentDeathCutoff)})
                </h4>
                <div className="pill-list">
                  {turnoverData.recentDeathList.map((g) => (
                    <button
                      key={g.n}
                      type="button"
                      className="pill"
                      onClick={() => onOpenCard({ type: 'group', name: g.n })}
                    >
                      <strong>{g.n}</strong> · {fmt(g.v)} (last {fmtMonth(g.l)})
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="stream-notes">
              <div className="note" onClick={() => onOpenCard({ type: 'group', name: 'lockbit3' })}>
                <div className="n-tag">Peak Concurrency · {turnoverData.maxAct} Strains</div>
                <p>
                  Simultaneous active groups peaked in {fmtMonth(turnoverData.peakActMonth)} — up from{' '}
                  {turnoverData.mid2020Act} operations in mid-2020.
                </p>
              </div>
              <div className="note" onClick={() => onOpenCard({ type: 'group', name: 'qilin' })}>
                <div className="n-tag">New Arrivals · +{turnoverData.recentBirths} Strains</div>
                <p>
                  Emerged since {fmtMonth(turnoverData.recentBirthCutoff)} as affiliate crews splintered into
                  smaller or rebranded leak sites.
                </p>
              </div>
              <div className="note" onClick={() => onOpenCard({ type: 'group', name: 'ransomhub' })}>
                <div className="n-tag">Gone Dark · −{turnoverData.recentDeaths} Strains</div>
                <p>
                  Operations went silent since {fmtMonth(turnoverData.recentDeathCutoff)} following
                  law-enforcement seizures or exit scams.
                </p>
              </div>
              <div className="note" onClick={() => onOpenCard({ type: 'group', name: 'akira' })}>
                <div className="n-tag">Median Lifespan · {heroStats.medianMonths} Months</div>
                <p>
                  Half of all {fmt(GROUPS.length)} observed strains posted victims across{' '}
                  {heroStats.medianMonths} or fewer distinct calendar months.
                </p>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
