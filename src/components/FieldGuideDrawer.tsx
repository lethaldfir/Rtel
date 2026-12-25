import React from 'react';
import {
  UnifiedData,
  VictimRecord,
  BreachRecord,
  OrgRecord,
  PairRecord,
  CLAN_SWATCH,
  GROUP_NOTES,
  fmt,
  fmtDate,
  fmtMonth,
  cname
} from '../services/rwData';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription
} from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { Skull } from 'lucide-react';
import { RansomGroupBadge, CountryFlagBadge } from './IntelBadges';

export type DrawerCardItem =
  | { type: 'group'; name: string }
  | { type: 'victim'; victim: VictimRecord }
  | { type: 'breach'; breach: BreachRecord }
  | { type: 'org'; org: OrgRecord }
  | { type: 'pair'; pair: PairRecord };

interface FieldGuideDrawerProps {
  data: UnifiedData;
  stack: DrawerCardItem[];
  onPush: (item: DrawerCardItem) => void;
  onBack: () => void;
  onClose: () => void;
  onExploreGroup: (groupName: string) => void;
  showTip: (ev: React.MouseEvent, html: string) => void;
  moveTip: (ev: React.MouseEvent) => void;
  hideTip: () => void;
}

export const FieldGuideDrawer: React.FC<FieldGuideDrawerProps> = ({
  data,
  stack,
  onPush,
  onBack,
  onClose,
  onExploreGroup,
  showTip,
  moveTip,
  hideTip
}) => {
  const current = stack.length > 0 ? stack[stack.length - 1] : null;

  const clanColor = (name: string) => {
    const idx = data.CLAN.get(name);
    return idx != null ? CLAN_SWATCH[idx % CLAN_SWATCH.length] : '#7b7365';
  };

  let kindText = 'FIELD CARD';
  if (current?.type === 'group') kindText = 'SPECIES CARD · GROUP';
  else if (current?.type === 'victim') kindText = 'SPECIMEN CARD · VICTIM POST';
  else if (current?.type === 'breach') kindText = 'CORRELATED BREACH · HIBP';
  else if (current?.type === 'org') kindText = 'ORGANISATION · MULTI-GROUP';
  else if (current?.type === 'pair') kindText = 'KINSHIP PAIR · CO-CLAIM';

  return (
    <Sheet open={!!current} onOpenChange={(open) => !open && onClose()}>
      <SheetContent
        side="right"
        className="fg-drawer w-full sm:w-[min(520px,95vw)] sm:max-w-[520px] p-0 border-l flex flex-col gap-0"
      >
        <SheetHeader className="px-4 py-3 border-b bg-muted/40 flex-row items-center justify-between gap-2 pr-12">
          <div className="flex items-center gap-2">
            {stack.length > 1 && (
              <Button
                variant="outline"
                size="xs"
                onClick={onBack}
                className="text-xs h-6 px-2"
              >
                ← Back
              </Button>
            )}
            <Badge
              variant="secondary"
              className="text-[10.5px] tracking-wider uppercase"
            >
              {kindText}
            </Badge>
          </div>
          <SheetTitle className="sr-only">{kindText}</SheetTitle>
          <SheetDescription className="sr-only">
            Detailed intelligence specimen and species dossier
          </SheetDescription>
        </SheetHeader>

        <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-4">
          {current?.type === 'group' && (
            <GroupCardContent
              data={data}
              name={current.name}
              clanColor={clanColor}
              onPush={onPush}
              onExploreGroup={onExploreGroup}
              showTip={showTip}
              moveTip={moveTip}
              hideTip={hideTip}
            />
          )}
          {current?.type === 'victim' && (
            <VictimCardContent
              data={data}
              victim={data.victims[current.victim.id] || current.victim}
              onPush={onPush}
            />
          )}
          {current?.type === 'breach' && (
            <BreachCardContent
              breach={current.breach}
              onPush={onPush}
            />
          )}
          {current?.type === 'org' && (
            <OrgCardContent
              org={current.org}
              clanColor={clanColor}
              onPush={onPush}
            />
          )}
          {current?.type === 'pair' && (
            <PairCardContent
              data={data}
              pair={current.pair}
              clanColor={clanColor}
              onPush={onPush}
            />
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
};

const GroupCardContent: React.FC<{
  data: UnifiedData;
  name: string;
  clanColor: (n: string) => string;
  onPush: (item: DrawerCardItem) => void;
  onExploreGroup: (groupName: string) => void;
  showTip: (ev: React.MouseEvent, html: string) => void;
  moveTip: (ev: React.MouseEvent) => void;
  hideTip: () => void;
}> = ({ data, name, clanColor, onPush, onExploreGroup, showTip, moveTip, hideTip }) => {
  const g = data.gm.get(name);
  if (!g) return <div>Group not found.</div>;

  const st = data.GS.get(name);
  const col = clanColor(name);
  const topSectors = [...g.sectors.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
  const topCountries = [...g.countries.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
  const partners = st ? [...st.partners.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12) : [];
  const sharedOrgs = data.MULTI.filter((o) => o.groups.includes(name)).slice(0, 30);
  const recent = g.victims.slice(0, 25);

  const note = GROUP_NOTES[g.name] || '';
  const desc = (g.desc || '').replace(/https?:\/\/\S+/g, '').trim();

  const W = 400;
  const H = 68;
  const pad = 4;
  const vals = data.MONTHS.map((m) => g.months.get(m) || 0);
  const maxV = Math.max(1, ...vals);
  const bw = (W - pad * 2) / data.MONTHS.length;

  return (
    <div>
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="card-kicker">
          <span className="dot" style={{ background: col }} />
          Species · {g.fgStatus}
          {g.meta ? ` · ${g.meta}` : ''}
        </div>
        <Button
          variant="default"
          size="xs"
          onClick={() => onExploreGroup(g.name)}
        >
          Explore in Question Bar →
        </Button>
      </div>
      <h3>{g.name}</h3>
      <div className="card-sub">
        {g.first ? `${fmtDate(g.first)} → ${fmtDate(g.last)}` : 'No dated victim posts in corpus'}
      </div>
      {(note || desc) && (
        <p className="text-[13.5px] leading-relaxed my-2 text-(--fg-ink-2)">{note || desc}</p>
      )}

      <div className="kv-grid">
        <div className="kv">
          <div className="k">Victims posted</div>
          <div className="v">{fmt(g.count)}</div>
        </div>
        <div className="kv">
          <div className="k">Distinct orgs</div>
          <div className="v">{fmt(st?.orgs || 0)}</div>
        </div>
        <div className="kv">
          <div className="k">Shared w/ others</div>
          <div className="v">
            {fmt(st?.sharedOrgs || 0)}{' '}
            <span className="text-xs text-(--fg-muted)">
              ({((st?.echoRate || 0) * 100).toFixed(1)}%)
            </span>
          </div>
        </div>
        <div className="kv">
          <div className="k">Co-claim partners</div>
          <div className="v">{fmt(st?.partnerCount || 0)}</div>
        </div>
        <div className="kv">
          <div className="k">Posted 1st vs 2nd+</div>
          <div className="v">
            {fmt(st?.firstCount || 0)} : {fmt(st?.followCount || 0)}
          </div>
        </div>
        <div className="kv">
          <div className="k">Follow share</div>
          <div className="v">{((st?.followShare || 0) * 100).toFixed(0)}%</div>
        </div>
      </div>

      <div className="card-sec">
        <h4>
          Monthly activity ({data.MONTHS[0]?.slice(0, 4) || '2020'} –{' '}
          {fmtMonth(data.MONTHS[data.MONTHS.length - 1] || '2026-11')})
        </h4>
        <svg className="spark-svg" viewBox={`0 0 ${W} ${H}`}>
          <line x1={pad} x2={W - pad} y1={H - 14} y2={H - 14} stroke="var(--border-strong)" strokeWidth={0.7} />
          {vals.map((v, i) => {
            if (!v) return null;
            const h = Math.max(1.5, (v / maxV) * (H - 22));
            const ym = data.MONTHS[i];
            return (
              <rect
                key={ym}
                x={pad + i * bw}
                y={H - 14 - h}
                width={Math.max(1, bw - 0.8)}
                height={h}
                fill={col}
                onMouseEnter={(ev) => showTip(ev, `<b>${ym}</b> · ${fmt(v)} victims`)}
                onMouseMove={moveTip}
                onMouseLeave={hideTip}
              />
            );
          })}
          {[2020, 2022, 2024, 2026].map((y) => {
            const idx = data.MONTHS.indexOf(`${y}-01`);
            if (idx < 0) return null;
            return (
              <text key={y} x={pad + idx * bw + 2} y={H - 3} className="ax" style={{ fontSize: 9 }}>
                {y}
              </text>
            );
          })}
        </svg>
      </div>

      {partners.length > 0 && (
        <div className="card-sec">
          <h4>Closest co-claim partners (click to inspect pair)</h4>
          <ul className="mini-list">
            {partners.map(([pn, cnt]) => {
              const [a, b] = name < pn ? [name, pn] : [pn, name];
              const pr = data.PAIRS.find((p) => p.a === a && p.b === b);
              return (
                <li
                  key={pn}
                  className="click"
                  onClick={() => pr && onPush({ type: 'pair', pair: pr })}
                >
                  <span>
                    <span
                      style={{
                        display: 'inline-block',
                        width: 7,
                        height: 7,
                        borderRadius: '50%',
                        background: clanColor(pn),
                        marginRight: 6
                      }}
                    />
                    <b>{pn}</b>
                  </span>
                  <span className="meta">
                    {fmt(cnt)} shared · {pr ? `${pr.leadGroup} 1st ${Math.round(pr.leadRatio * 100)}%` : ''}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {sharedOrgs.length > 0 && (
        <div className="card-sec">
          <h4>Organisations shared with other groups ({fmt(st?.sharedOrgs || 0)})</h4>
          <ul className="mini-list">
            {sharedOrgs.map((o) => (
              <li key={o.key} className="click" onClick={() => onPush({ type: 'org', org: o })}>
                <span className="truncate max-w-[260px]">{o.name}</span>
                <span className="meta">{o.groups.filter((x) => x !== name).slice(0, 3).join(', ')}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="card-sec">
        <h4>Top sectors &amp; countries</h4>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <ul className="mini-list">
            {topSectors.map(([s, c]) => (
              <li key={s}>
                <span>{s}</span>
                <span className="meta">{fmt(c)}</span>
              </li>
            ))}
          </ul>
          <ul className="mini-list">
            {topCountries.map(([c, n]) => (
              <li key={c}>
                <span>{cname(c)}</span>
                <span className="meta">{fmt(n)}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {g.locations && g.locations.length > 0 && (
        <div className="card-sec">
          <h4>Leak-site endpoints ({g.locations.length}, defanged)</h4>
          <ul className="mini-list">
            {g.locations.slice(0, 10).map((l, idx) => (
              <li key={idx}>
                <span className="font-mono text-[10.5px] truncate max-w-[260px]">
                  {String(l[0] || '').replace(/\./g, '[.]')}
                </span>
                <span className="meta">
                  {l[3] || ''} · {l[1] ? 'online' : 'offline'}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {recent.length > 0 && (
        <div className="card-sec">
          <h4>Recent victim posts (click for specimen card)</h4>
          <ul className="mini-list">
            {recent.map((v) => (
              <li key={v.id} className="click" onClick={() => onPush({ type: 'victim', victim: v })}>
                <span className="truncate max-w-[260px]">{v.t}</span>
                <span className="meta">
                  {v.d} · {v.c || '—'}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
};

const VictimCardContent: React.FC<{
  data: UnifiedData;
  victim: VictimRecord;
  onPush: (item: DrawerCardItem) => void;
}> = ({ victim: v, onPush }) => {
  return (
    <div>
      <div className="flex items-center gap-2 flex-wrap">
        <RansomGroupBadge name={v.g} />
        {v.c && <CountryFlagBadge code={v.c} showName />}
      </div>
      <h3>{v.t || 'Unnamed victim'}</h3>
      <div className="card-sub">
        Published {fmtDate(v.d)} · {v.a || 'Unclassified'}
      </div>
      {v.desc && <p className="text-[13.5px] leading-relaxed my-2 text-(--fg-ink-2)">{v.desc}</p>}

      <div className="kv-grid">
        <div className="kv">
          <div className="k">Claiming group</div>
          <div
            className="v text-[14px] cursor-pointer text-red-600 dark:text-red-400 inline-flex items-center gap-1 hover:underline"
            onClick={() => onPush({ type: 'group', name: v.g })}
          >
            <Skull className="size-3.5 shrink-0" />
            <span>{v.g} →</span>
          </div>
        </div>
        <div className="kv">
          <div className="k">Discovery date</div>
          <div className="v text-[15px]">{v.d || '—'}</div>
        </div>
        <div className="kv">
          <div className="k">Country</div>
          <div className="v text-[13.5px]">
            {v.c ? <CountryFlagBadge code={v.c} showName /> : '—'}
          </div>
        </div>
        <div className="kv">
          <div className="k">Sector</div>
          <div className="v text-[13.5px]">{v.a || 'Unclassified'}</div>
        </div>
        <div className="kv">
          <div className="k">Website</div>
          <div className="v text-[13px] font-mono break-all">
            {v.web ? v.web.replace(/\./g, '[.]') : '—'}
          </div>
        </div>
        <div className="kv">
          <div className="k">Exfiltrated / Ransom</div>
          <div className="v text-[13px] font-mono">
            {v.ei
              ? [v.ei.ds && `size: ${v.ei.ds}`, v.ei.r && `ransom: ${v.ei.r}`]
                  .filter(Boolean)
                  .join(' · ') || '—'
              : '—'}
          </div>
        </div>
      </div>

      {v.url && (
        <div className="card-sec">
          <h4>Leak-post reference (defanged, non-clickable)</h4>
          <div className="font-mono text-[10.5px] text-(--fg-muted) break-all bg-(--bg-deep) p-2 border border-(--rule)">
            {v.url.replace(/\./g, '[.]')}
          </div>
        </div>
      )}

      {v.db && v.db.length > 0 && (
        <div className="card-sec">
          <h4>Correlated HaveIBeenPwned breaches ({v.db.length})</h4>
          <ul className="mini-list">
            {v.db.map((b) => (
              <li key={b.id} className="click" onClick={() => onPush({ type: 'breach', breach: b })}>
                <span>
                  <b>{b.name}</b> ({b.bdate || '—'})
                </span>
                <span className="meta">{fmt(b.rows)} rows</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
};

const BreachCardContent: React.FC<{
  breach: BreachRecord;
  onPush: (item: DrawerCardItem) => void;
}> = ({ breach: b, onPush }) => {
  return (
    <div>
      <div className="card-kicker">
        <span className="dot" style={{ background: 'var(--rust)' }} />
        Correlated Breach · {b.verified ? 'Verified' : 'Unverified'}
      </div>
      <h3>{b.name}</h3>
      <div className="card-sub">
        Breach date {fmtDate(b.bdate)}
        {b.actor ? ` · Actor: ${b.actor}` : ''}
      </div>

      <div className="kv-grid">
        <div className="kv">
          <div className="k">Records exposed</div>
          <div className="v">{fmt(b.rows)}</div>
        </div>
        <div className="kv">
          <div className="k">Linked leak-site posts</div>
          <div className="v">{fmt(b.victims.length)}</div>
        </div>
      </div>

      {b.types && b.types.length > 0 && (
        <div className="card-sec">
          <h4>Exposed data classes</h4>
          <div className="flex flex-wrap gap-1.5">
            {b.types.map((t) => (
              <Badge key={t} variant="secondary" className="text-[11px]">
                {t}
              </Badge>
            ))}
          </div>
        </div>
      )}

      <Separator className="my-3 bg-(--rule)" />

      <div className="card-sec border-t-0 pt-0 mt-0">
        <h4>Linked ransomware victim posts</h4>
        <ul className="mini-list">
          {b.victims.slice(0, 25).map((v) => (
            <li key={v.id} className="click" onClick={() => onPush({ type: 'victim', victim: v })}>
              <span>{v.t}</span>
              <span className="meta">
                {v.g} · {v.d}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
};

const OrgCardContent: React.FC<{
  org: OrgRecord;
  clanColor: (n: string) => string;
  onPush: (item: DrawerCardItem) => void;
}> = ({ org: o, clanColor, onPush }) => {
  return (
    <div>
      <div className="card-kicker">
        <span className="dot" style={{ background: 'var(--fg-accent)' }} />
        Multi-Claimed Organisation · {o.groups.length} groups
      </div>
      <h3>{o.name}</h3>
      <div className="card-sub">
        {o.country ? `${cname(o.country)} (${o.country}) · ` : ''}
        {o.sector || 'Unclassified'}
        {o.web ? ` · ${o.web.replace(/\./g, '[.]')}` : ''}
      </div>

      <div className="kv-grid">
        <div className="kv">
          <div className="k">Distinct groups</div>
          <div className="v">{o.groups.length}</div>
        </div>
        <div className="kv">
          <div className="k">Total leak posts</div>
          <div className="v">{o.victims.length}</div>
        </div>
        <div className="kv">
          <div className="k">First → last claim</div>
          <div className="v text-[14px]">{fmt(o.spanDays)} d span</div>
        </div>
        <div className="kv">
          <div className="k">1st → 2nd gap</div>
          <div className="v text-[14px]">
            {o.firstGap === 0 ? 'Same day' : `+${fmt(o.firstGap)} d`}
          </div>
        </div>
      </div>

      <div className="card-sec">
        <h4>Chronological claim sequence (click group or post)</h4>
        <ul className="mini-list">
          {o.hits.map((h, i) => {
            const gap = i === 0 ? 'First claim' : `+${daysBetween(o.hits[0].d, h.d)} d after 1st`;
            const col = clanColor(h.g);
            return (
              <li key={`${h.g}-${i}`}>
                <span>
                  <span
                    style={{
                      display: 'inline-block',
                      width: 8,
                      height: 8,
                      borderRadius: '50%',
                      background: col,
                      marginRight: 6
                    }}
                  />
                  <b
                    className="cursor-pointer underline"
                    onClick={() => onPush({ type: 'group', name: h.g })}
                  >
                    {h.g}
                  </b>
                  <span className="text-(--fg-muted) text-[11.5px]"> · {gap}</span>
                </span>
                <span
                  className="meta cursor-pointer underline"
                  onClick={() => onPush({ type: 'victim', victim: h.v })}
                >
                  {h.d} →
                </span>
              </li>
            );
          })}
        </ul>
      </div>

      {o.breaches.length > 0 && (
        <div className="card-sec">
          <h4>Correlated HIBP breaches ({o.breaches.length})</h4>
          <ul className="mini-list">
            {o.breaches.map((b) => (
              <li key={b.id} className="click" onClick={() => onPush({ type: 'breach', breach: b })}>
                <span>
                  <b>{b.name}</b> ({b.bdate || '—'})
                </span>
                <span className="meta">{fmt(b.rows)} rows</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="card-sec">
        <h4>All raw victim posts for this organisation ({o.victims.length})</h4>
        <ul className="mini-list">
          {o.victims.map((v) => (
            <li key={v.id} className="click" onClick={() => onPush({ type: 'victim', victim: v })}>
              <span>
                <b>{v.g}</b> · {v.t}
              </span>
              <span className="meta">{v.d}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
};

function daysBetween(a: string, b: string): number {
  const ta = Date.parse(a.slice(0, 10) + 'T00:00:00Z');
  const tb = Date.parse(b.slice(0, 10) + 'T00:00:00Z');
  if (isNaN(ta) || isNaN(tb)) return 0;
  return Math.round((tb - ta) / 86400000);
}

const PairCardContent: React.FC<{
  data: UnifiedData;
  pair: PairRecord;
  clanColor: (n: string) => string;
  onPush: (item: DrawerCardItem) => void;
}> = ({ pair: pr, clanColor, onPush }) => {
  const colA = clanColor(pr.a);
  const colB = clanColor(pr.b);

  const sample = pr.orgs.slice(0, 18);
  const W = 400;
  const rowH = 15;
  const H = sample.length * rowH + 26;
  const xL = 135;
  const xR = W - 18;
  let minT = Infinity;
  let maxT = -Infinity;
  for (const o of sample) {
    for (const h of o.hits) {
      if (h.g !== pr.a && h.g !== pr.b) continue;
      const t = Date.parse(h.d + 'T00:00:00Z');
      if (t < minT) minT = t;
      if (t > maxT) maxT = t;
    }
  }
  const xOf = (d: string) =>
    xL + ((Date.parse(d + 'T00:00:00Z') - minT) / Math.max(1, maxT - minT)) * (xR - xL);

  return (
    <div>
      <div className="card-kicker">
        <span className="dot" style={{ background: colA }} />
        <span className="dot" style={{ background: colB }} />
        Kinship Pair · {fmt(pr.shared)} shared organisations
      </div>
      <h3>
        {pr.a} × {pr.b}
      </h3>
      <div className="card-sub">
        Jaccard {(pr.jaccard * 100).toFixed(1)}% · Overlap {(pr.overlap * 100).toFixed(1)}% · Median gap{' '}
        {fmt(pr.medGap)} days
      </div>

      <div className="kv-grid">
        <div
          className="kv cursor-pointer"
          onClick={() => onPush({ type: 'group', name: pr.a })}
        >
          <div className="k">{pr.a} posted 1st</div>
          <div className="v">{fmt(pr.aFirst)}</div>
        </div>
        <div
          className="kv cursor-pointer"
          onClick={() => onPush({ type: 'group', name: pr.b })}
        >
          <div className="k">{pr.b} posted 1st</div>
          <div className="v">{fmt(pr.bFirst)}</div>
        </div>
        <div className="kv">
          <div className="k">Same-day claims</div>
          <div className="v">{fmt(pr.sameDay)}</div>
        </div>
        <div className="kv">
          <div className="k">Net flow</div>
          <div className="v text-[13px]">
            {pr.leadGroup} → {pr.followGroup} ({Math.round(pr.leadRatio * 100)}%)
          </div>
        </div>
      </div>

      <div className="card-sec">
        <h4>Directional split</h4>
        <div className="flex h-3.5 border rounded-sm overflow-hidden mb-1.5">
          <div
            style={{
              width: `${(pr.aFirst / Math.max(1, pr.shared)) * 100}%`,
              background: colA
            }}
            title={`${pr.a} first: ${pr.aFirst}`}
          />
          <div
            style={{
              width: `${(pr.sameDay / Math.max(1, pr.shared)) * 100}%`,
              background: 'var(--border-strong)'
            }}
            title={`Same day: ${pr.sameDay}`}
          />
          <div
            style={{
              width: `${(pr.bFirst / Math.max(1, pr.shared)) * 100}%`,
              background: colB
            }}
            title={`${pr.b} first: ${pr.bFirst}`}
          />
        </div>
        <div className="flex justify-between text-[11px] text-muted-foreground">
          <span>
            <b style={{ color: colA }}>{pr.a}</b> 1st: {pr.aFirst} (med +{pr.ab.med}d)
          </span>
          <span>same: {pr.sameDay}</span>
          <span>
            <b style={{ color: colB }}>{pr.b}</b> 1st: {pr.bFirst} (med +{pr.ba.med}d)
          </span>
        </div>
      </div>

      {sample.length > 0 && isFinite(minT) && (
        <div className="card-sec">
          <h4>Claim-order ladder (sample of {sample.length})</h4>
          <svg className="spark-svg" viewBox={`0 0 ${W} ${H}`}>
            <text x={xL} y={11} className="ax" style={{ fontSize: 9 }}>
              {new Date(minT).toISOString().slice(0, 10)}
            </text>
            <text x={xR} y={11} textAnchor="end" className="ax" style={{ fontSize: 9 }}>
              {new Date(maxT).toISOString().slice(0, 10)}
            </text>
            {sample.map((o, idx) => {
              const y = 20 + idx * rowH;
              const ha = o.hits.find((h) => h.g === pr.a);
              const hb = o.hits.find((h) => h.g === pr.b);
              if (!ha || !hb) return null;
              const xa = xOf(ha.d);
              const xb = xOf(hb.d);
              return (
                <g
                  key={o.key}
                  style={{ cursor: 'pointer' }}
                  onClick={() => onPush({ type: 'org', org: o })}
                >
                  <text
                    x={xL - 6}
                    y={y + 3}
                    textAnchor="end"
                    style={{ fontFamily: 'var(--font-sans)', fontSize: 9.5, fill: 'var(--ink-2)' }}
                  >
                    {o.name.slice(0, 19)}
                  </text>
                  <line x1={xa} x2={xb} y1={y} y2={y} stroke="var(--border-strong)" strokeWidth={1.3} />
                  <circle cx={xa} cy={y} r={3.2} fill={colA} />
                  <circle cx={xb} cy={y} r={3.2} fill={colB} />
                </g>
              );
            })}
          </svg>
        </div>
      )}

      <div className="card-sec">
        <h4>All shared organisations ({fmt(pr.shared)})</h4>
        <ul className="mini-list">
          {pr.orgs.slice(0, 60).map((o) => {
            const ha = o.hits.find((h) => h.g === pr.a);
            const hb = o.hits.find((h) => h.g === pr.b);
            const gap = ha && hb ? daysBetween(ha.d, hb.d) : 0;
            const label =
              gap === 0
                ? 'same day'
                : gap > 0
                ? `${pr.a} → ${pr.b} (+${gap}d)`
                : `${pr.b} → ${pr.a} (+${-gap}d)`;
            return (
              <li key={o.key} className="click" onClick={() => onPush({ type: 'org', org: o })}>
                <span className="truncate max-w-[230px]">{o.name}</span>
                <span className="meta">{label}</span>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
};
