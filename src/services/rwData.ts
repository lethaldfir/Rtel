// Unified Data Engine + IndexedDB Cache for LethalDFIR Ransomware Intelligence Platform

export interface BreachRecord {
  id: number;
  name: string;
  slug: string;
  rows: number;
  date: string;
  bdate: string;
  actor: string;
  verified: boolean;
  types: string[];
  url: string;
  victims: VictimRecord[];
}

export type EnrichableField = 'country' | 'sector' | 'website';

export interface EnrichmentSource {
  url: string;
  title: string;
}

export interface VictimEnrichment {
  key: string;
  status: 'enriched' | 'not_found' | 'skipped';
  country: string | null;
  sector: string | null;
  website: string | null;
  filledFields?: EnrichableField[];
  confidence: 'high' | 'medium' | 'low' | 'none';
  reason: string;
  notes: string;
  sources: EnrichmentSource[];
  enrichedAt: string;
}

export interface VictimRecord {
  id: number;
  enrichKey: string;
  // Explorer fields
  title: string;
  group: string;
  date: string;
  country: string;
  sector: string;
  dataSize: string;
  ransom: string;
  postUrl: string;
  website: string;
  desc: string;
  year: number;
  ym: string;
  dn: number;
  mi: number;
  breaches: BreachRecord[];
  enrichment?: VictimEnrichment;
  // Field-guide alias fields
  t: string;
  g: string;
  d: string;
  c: string;
  a: string;
  ei: { ds?: string; r?: string } | null;
  url: string;
  web: string;
  y: number;
  m: string;
  db: BreachRecord[];
}

export interface GroupLocation {
  fqdn: string;
  up: boolean;
  last: string;
  type: string;
}

export interface GroupRecord {
  id: number;
  name: string;
  total: number;
  victimCount: number;
  count: number;
  firstSeen: string;
  lastSeen: string;
  first: string;
  last: string;
  desc: string;
  meta: string | null;
  links: [string, string][];
  profile: [string, string][];
  sites: GroupLocation[];
  locations: [string, number, string, string][];
  sitesUp: number;
  seized: boolean;
  status: 'Active' | 'Quiet' | 'Dormant' | 'Inactive' | 'Seized' | 'No posts' | 'Unlisted';
  fgStatus: 'Active' | 'Quiet' | 'Dormant' | 'Seized' | 'No posts' | 'Unlisted';
  victims: VictimRecord[];
  last30: number;
  last90: number;
  prior90: number;
  last365: number;
  topSectors: [string, number][];
  topCountries: [string, number][];
  months: Map<string, number>;
  sectors: Map<string, number>;
  countries: Map<string, number>;
  unlisted?: boolean;
}

export interface OrgHit {
  g: string;
  d: string;
  v: VictimRecord;
}

export interface OrgRecord {
  key: string;
  name: string;
  web: string;
  country: string;
  sector: string;
  victims: VictimRecord[];
  groups: string[];
  hits: OrgHit[];
  breaches: BreachRecord[];
  first: string;
  last: string;
  spanDays: number;
  firstGap: number;
}

export interface PairDirectional {
  n: number;
  gaps: number[];
  med: number;
  same: number;
}

export interface PairRecord {
  a: string;
  b: string;
  shared: number;
  orgs: OrgRecord[];
  jaccard: number;
  overlap: number;
  aFirst: number;
  bFirst: number;
  sameDay: number;
  medGap: number;
  ab: PairDirectional;
  ba: PairDirectional;
  leadGroup: string;
  followGroup: string;
  leadCount: number;
  followCount: number;
  leadRatio: number;
  leadMedGap: number;
}

export interface GroupLineageStats {
  name: string;
  total: number;
  orgs: number;
  sharedOrgs: number;
  soloOrgs: number;
  echoRate: number;
  partners: Map<string, number>;
  partnerCount: number;
  topPartner: string;
  topPartnerN: number;
  firstCount: number;
  followCount: number;
  sameCount: number;
  followShare: number;
}

export interface FamilyMatch {
  id: string;
  title: string;
  blurb: string;
  note: string;
  members: GroupRecord[];
  total: number;
  active: number;
  first: string;
  last: string;
  internalPairs: PairRecord[];
  internalShared: number;
}

export interface UnifiedData {
  asOf: string;
  asOfDate: string;
  maxDn: number;
  minMi: number;
  maxMi: number;
  months: string[];
  MONTHS: string[];
  victims: VictimRecord[];
  breaches: BreachRecord[];
  groups: GroupRecord[]; // Listed groups for Explorer
  allGroups: GroupRecord[]; // Listed + unlisted groups for Lineage
  groupByName: Map<string, GroupRecord>;
  gm: Map<string, GroupRecord>;
  sectors: string[];
  countries: string[];
  counts: {
    group: Map<string, number>;
    sector: Map<string, number>;
    country: Map<string, number>;
    year: Map<number, number>;
  };
  ORGS: OrgRecord[];
  MULTI: OrgRecord[];
  PAIRS: PairRecord[];
  GS: Map<string, GroupLineageStats>;
  CLAN: Map<string, number>;
  HUE: Map<string, string>;
  FAM: FamilyMatch[];
  enrichments: Map<string, VictimEnrichment>;
}

export const PAL = [
  '#2563EB', '#0D9488', '#D97706', '#DC2626', '#7C3AED',
  '#DB2777', '#059669', '#EA580C', '#4F46E5', '#0284C7'
];

export const CLAN_SWATCH = [
  '#b33322', '#265985', '#2a6b4e', '#8b5e14', '#6b3fa0',
  '#1f6e78', '#9c3d68', '#52682d', '#8c4522', '#3f5178',
  '#7a6a2f', '#4e6b5c'
];

export const STATUS_COLOR: Record<string, string> = {
  Active: '#2a6b4e',
  Quiet: '#b87614',
  Dormant: '#9b9182',
  Inactive: '#9b9182',
  Seized: '#6b3fa0',
  'No posts': '#c5bcac',
  Unlisted: '#8b5e14'
};

export const BACKFILL = new Set(['2022-09']);

export const GROUP_NOTES: Record<string, string> = {
  lockbit3: 'Third generation of LockBit; leak infrastructure disrupted by Operation Cronos in Feb 2024, followed by contested mirrors and historic backlog dumps.',
  lockbit2: 'Second generation of LockBit (2021–2022); succeeded by LockBit 3.0 / LockBit Black.',
  lockbit: 'Early LockBit operation prior to the LockBit 2.0 and 3.0 rebrands.',
  qilin: 'RaaS operation (originally Agenda, 2022) that expanded sharply after the ALPHV and LockBit disruptions.',
  play: 'Operates as Play / PlayCrypt since mid-2022, known for double-extortion attacks without public affiliate recruitment.',
  akira: 'Emerged March 2023 with a retro terminal leak site; later added a Linux/ESXi locker strain.',
  alphv: 'ALPHV / BlackCat (Rust-based RaaS, late 2021 – Mar 2024); disappeared after the Change Healthcare incident and law-enforcement action.',
  clop: 'Cl0p extortion group known for mass zero-day file-transfer campaigns (Accellion, GoAnywhere, MOVEit, Cleo).',
  ransomhub: 'Launched Feb 2024 and absorbed affiliates after ALPHV and LockBit disruptions; went dark in April 2025.',
  conti: 'High-volume syndicate that fractured in May 2022 after internal chat leaks ("Conti Leaks") and Costa Rica attacks.',
  blackbasta: 'Emerged April 2022 swiftly after Conti wound down; internal Matrix chat logs leaked in early 2025.',
  medusa: 'Medusa blog operation active since 2021/2023 running high-visibility extortion countdowns.',
  bianlian: 'Shifted from custom Go lockers to primarily exfiltration-only extortion around 2023.',
  incransom: 'Extortion group emerging mid-2023 targeting healthcare, industrial, and public entities.',
  '8base': 'High-volume leak site active 2023–2024; seized in Operation Phobos Aetor in Feb 2025.',
  rhysida: 'Emerged May 2023 targeting healthcare, education, government, and cultural institutions.',
  hunters: 'Hunters International emerged late 2023 with code overlap noted with Hive following Hive seizure.',
  hive: 'Major RaaS whose Tor servers were seized by the FBI and international partners in January 2023.',
  revil: 'REvil / Sodinokibi (2019–2021); went offline after Kaseya campaign and law-enforcement operations.',
  babuk: 'Early ESXi/NAS locker whose 2021 builder leak seeded dozens of derivative strains.',
  dragonforce: 'Extortion cartel brand launched late 2023 that expanded partner recruitment in 2024–2025.',
  sarcoma: 'Rapid-burst leak operation appearing in late 2024.',
  lynx: 'Emerged mid-2024 with steady industrial and commercial victim postings.',
  cactus: 'Active since March 2023, abusing VPN appliances for initial access.'
};

export interface NameFamilySpec {
  id: string;
  title: string;
  blurb: string;
  rx: RegExp;
  note: string;
}

export const NAME_FAMS: NameFamilySpec[] = [
  {
    id: 'lockbit',
    title: 'LockBit line',
    blurb: 'Successive versions and branded spin-offs around the LockBit cartel.',
    rx: /^lockbit/i,
    note: 'LockBit → LockBit 2.0 → LockBit 3.0 / Green / fragments after Operation Cronos (Feb 2024).'
  },
  {
    id: 'black',
    title: '“Black —” naming cluster',
    blurb: 'Distinct operations sharing the “Black…” naming convention.',
    rx: /^black/i,
    note: 'Includes BlackBasta, BlackByte, BlackSuit, BlackCat/ALPHV, BlackLock, Blackout, etc. Shared prefix does NOT imply shared operators—compare against the Kinship Web.'
  },
  {
    id: 'ransom',
    title: '“Ransom —” naming cluster',
    blurb: 'Groups incorporating “ransom” directly into the brand handle.',
    rx: /ransom/i,
    note: 'Includes RansomHub, IncRansom, RansomHouse, RansomExx, PayoutsRansom, Ransom Cartel, etc.'
  },
  {
    id: 'medusa',
    title: 'Medusa / MedusaLocker',
    blurb: 'Two often-confused names with overlapping victimology.',
    rx: /^medusa/i,
    note: 'Medusa (blog operation) and MedusaLocker are tracked separately in most threat feeds.'
  },
  {
    id: 'babuk',
    title: 'Babuk & builder descendants',
    blurb: 'Groups carrying the Babuk name after the 2021 source leak.',
    rx: /babuk/i,
    note: 'Original Babuk (2021) leaked its builder; later Babuk2 / Babuk-Bjorka / LockBit-Babuk rebrands reused old and third-party leak material.'
  },
  {
    id: 'dragon',
    title: 'Dragon / Force brands',
    blurb: 'Handles built around DragonForce and adjacent naming.',
    rx: /dragon/i,
    note: 'DragonForce emerged late 2023 and expanded cartel-style branding in 2024–2025.'
  },
  {
    id: 'kill',
    title: 'KillSec / Killdu / Kill- prefixed',
    blurb: 'Hacktivist-styled extortion brands using the “Kill…” prefix.',
    rx: /^kill/i,
    note: 'Often blend defacement/hacktivist messaging with leak-site extortion.'
  },
  {
    id: 'qilin',
    title: 'Qilin / Agenda',
    blurb: 'Qilin (formerly Agenda) RaaS operation.',
    rx: /^(qilin|agenda)/i,
    note: 'Launched in 2022 as Agenda, rebranded to Qilin, and surged to #1 monthly volume in 2025.'
  },
  {
    id: 'alphv',
    title: 'ALPHV / BlackCat / NoEscape ecosystem',
    blurb: 'Rust-based RaaS and contemporaneously linked brands.',
    rx: /^(alphv|blackcat|noescape|ransomhub)/i,
    note: 'ALPHV shut down in March 2024; affiliates migrated noticeably toward RansomHub and Qilin.'
  },
  {
    id: 'conti',
    title: 'Conti & post-Conti diaspora',
    blurb: 'Conti (dissolved May 2022) and groups widely reported to absorb its sub-teams.',
    rx: /^(conti|blackbasta|royal|blacksuit|akira|karakurt|play)$/i,
    note: 'External threat research links Conti sub-teams to BlackBasta, Royal → BlackSuit, Akira, Play, and Karakurt.'
  },
  {
    id: 'clop',
    title: 'Cl0p / mass-transfer extortion',
    blurb: 'Zero-day file-transfer campaigns (Accellion, GoAnywhere, MOVEit, Cleo).',
    rx: /^clop$/i,
    note: 'Produces sharp single-month spikes and heavy multi-group overlap because unencrypted stolen files are widely re-traded.'
  },
  {
    id: 'hive',
    title: 'Hive → Hunters International',
    blurb: 'Hive (seized Jan 2023) and Hunters International (emerged late 2023 using Hive code).',
    rx: /^(hive|hunters)$/i,
    note: 'Hunters International publicly stated it acquired Hive source code rather than being the same leadership.'
  }
];

const CN = new Map<string, string>([
  ['US', 'United States'], ['GB', 'United Kingdom'], ['CA', 'Canada'], ['DE', 'Germany'],
  ['FR', 'France'], ['IT', 'Italy'], ['ES', 'Spain'], ['AU', 'Australia'],
  ['BR', 'Brazil'], ['IN', 'India'], ['JP', 'Japan'], ['NL', 'Netherlands'],
  ['CH', 'Switzerland'], ['BE', 'Belgium'], ['SE', 'Sweden'], ['AT', 'Austria'],
  ['MX', 'Mexico'], ['TW', 'Taiwan'], ['KR', 'South Korea'], ['PL', 'Poland'],
  ['SG', 'Singapore'], ['ZA', 'South Africa'], ['AE', 'UAE'], ['AR', 'Argentina'],
  ['CO', 'Colombia'], ['TH', 'Thailand'], ['MY', 'Malaysia'], ['ID', 'Indonesia'],
  ['PH', 'Philippines'], ['IL', 'Israel'], ['TR', 'Turkey'], ['PT', 'Portugal'],
  ['DK', 'Denmark'], ['NO', 'Norway'], ['FI', 'Finland'], ['IE', 'Ireland'],
  ['NZ', 'New Zealand'], ['CL', 'Chile'], ['PE', 'Peru'], ['GR', 'Greece'],
  ['CZ', 'Czechia'], ['RO', 'Romania'], ['HU', 'Hungary'], ['HK', 'Hong Kong'],
  ['SA', 'Saudi Arabia'], ['VN', 'Vietnam'], ['EG', 'Egypt'], ['PK', 'Pakistan'],
  ['UA', 'Ukraine'], ['RU', 'Russia'], ['CN', 'China'], ['LU', 'Luxembourg']
]);

export function cname(code: string): string {
  if (!code) return 'Unknown';
  return CN.get(code) || code;
}

export const fmt = (n: number | null | undefined): string =>
  n == null || isNaN(n) ? '—' : Number(n).toLocaleString('en-US');

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function fmtDate(d: string | null | undefined): string {
  if (!d) return '—';
  const [y, m, day] = d.slice(0, 10).split('-');
  if (!m) return y || '—';
  return `${MONTHS_SHORT[+m - 1] || m} ${day ? +day + ', ' : ''}${y}`;
}

export function fmtShort(d: string | null | undefined): string {
  if (!d) return '—';
  const [y, m, day] = d.slice(0, 10).split('-');
  if (!m) return y || '—';
  return `${MONTHS_SHORT[+m - 1]} ${+day}, '${y.slice(2)}`;
}

export function fmtMonth(ym: string | null | undefined): string {
  if (!ym) return '—';
  const [y, m] = ym.split('-');
  return `${MONTHS_SHORT[+m - 1] || m} ${y}`;
}

export function fmtBytes(s: string | null | undefined): string {
  if (!s) return '';
  const n = Number(s);
  if (!isFinite(n) || n <= 0) return String(s);
  if (n > 1e6) {
    const u = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];
    let v = n;
    let i = 0;
    while (v >= 1024 && i < u.length - 1) {
      v /= 1024;
      i++;
    }
    return `${v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2)} ${u[i]}`;
  }
  return String(s);
}

export function dayNum(d: string | null | undefined): number {
  if (!d || d.length < 10) return 0;
  const t = Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
  return isNaN(t) ? 0 : Math.floor(t / 86400000);
}

export function daysBetween(a: string | null | undefined, b: string | null | undefined): number {
  if (!a || !b) return 0;
  const ta = Date.parse(a.slice(0, 10) + 'T00:00:00Z');
  const tb = Date.parse(b.slice(0, 10) + 'T00:00:00Z');
  if (isNaN(ta) || isNaN(tb)) return 0;
  return Math.round((tb - ta) / 86400000);
}

export function monthIdx(ym: string | null | undefined): number {
  if (!ym || ym.length < 7) return -1;
  return +ym.slice(0, 4) * 12 + (+ym.slice(5, 7) - 1);
}

export function idxToYm(i: number): string {
  const y = Math.floor(i / 12);
  const m = (i % 12) + 1;
  return `${y}-${String(m).padStart(2, '0')}`;
}

export function esc(s: unknown): string {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] || c)
  );
}

export function svgEl(tag: string, attrs?: Record<string, string | number | undefined>, text?: string): SVGElement {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  if (attrs) {
    for (const k in attrs) {
      const v = attrs[k];
      if (v != null) el.setAttribute(k, String(v));
    }
  }
  if (text != null) el.textContent = text;
  return el;
}

export interface TreemapItem {
  name: string;
  v: number;
  x?: number;
  y?: number;
  w?: number;
  h?: number;
}

export function squarify(
  items: { name: string; v: number }[],
  x: number,
  y: number,
  w: number,
  h: number
): Required<TreemapItem>[] {
  const total = items.reduce((s, d) => s + d.v, 0);
  if (!total || w <= 0 || h <= 0) return [];
  const scale = (w * h) / total;
  const nodes = items
    .filter((d) => d.v > 0)
    .map((d) => ({ ...d, area: d.v * scale }));
  const out: Required<TreemapItem>[] = [];
  let rx = x;
  let ry = y;
  let rw = w;
  let rh = h;
  let row: (typeof nodes[number])[] = [];

  const worst = (r: typeof nodes, side: number) => {
    if (!r.length || side <= 0) return Infinity;
    const s = r.reduce((a, b) => a + b.area, 0);
    const s2 = s * s;
    const side2 = side * side;
    let max = 0;
    for (const it of r) {
      if (it.area <= 0) continue;
      const ratio = Math.max((side2 * it.area) / s2, s2 / (side2 * it.area));
      if (ratio > max) max = ratio;
    }
    return max;
  };

  const layoutRow = (r: typeof nodes) => {
    const s = r.reduce((a, b) => a + b.area, 0);
    if (rw >= rh) {
      const colW = rh > 0 ? s / rh : 0;
      let cy = ry;
      for (const it of r) {
        const ih = colW > 0 ? it.area / colW : 0;
        out.push({ name: it.name, v: it.v, x: rx, y: cy, w: colW, h: ih });
        cy += ih;
      }
      rx += colW;
      rw -= colW;
    } else {
      const rowH = rw > 0 ? s / rw : 0;
      let cx = rx;
      for (const it of r) {
        const iw = rowH > 0 ? it.area / rowH : 0;
        out.push({ name: it.name, v: it.v, x: cx, y: ry, w: iw, h: rowH });
        cx += iw;
      }
      ry += rowH;
      rh -= rowH;
    }
  };

  for (const it of nodes) {
    const side = Math.min(rw, rh);
    if (!row.length || worst([...row, it], side) <= worst(row, side)) {
      row.push(it);
    } else {
      layoutRow(row);
      row = [it];
    }
  }
  if (row.length) layoutRow(row);
  return out;
}

const STOP_SUFFIX = /\b(inc|incorporated|llc|llp|ltd|limited|corp|corporation|co|company|plc|gmbh|ag|sa|sas|sarl|spa|bv|nv|oy|ab|as|aps|kg|kgaa|srl|sl|pty|pte|bhd|sdn|kk|holding|holdings|group|groupe|grupo|gruppo|international|intl|global|solutions|services|systems|technologies|technology|tech|enterprises|enterprise|industries|industrial|associates|partners)\b/g;

export function canon(v: VictimRecord): string | null {
  let w = (v.web || '').toLowerCase().trim();
  if (w) {
    w = w.replace(/^https?:\/\//, '').replace(/^www\./, '').split('/')[0].split('?')[0].trim();
    if (w && w.includes('.') && w.length >= 4 && !/^(localhost|example\.com|none|null|n\/a|na|-)$/.test(w)) {
      return 'w:' + w;
    }
  }
  let t = (v.t || '').toLowerCase().trim();
  if (!t) return null;
  if (/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(t) && t.length >= 4) {
    return 'w:' + t.replace(/^www\./, '');
  }
  t = t
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[.,\/#!$%\^&\*;:{}=\-_`~()'"?<>@+\[\]\\|]/g, ' ')
    .replace(STOP_SUFFIX, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (t.length < 4) return null;
  if (/^(unknown|unnamed|victim|company|test|private|redacted|client|organization|organisation|\d+)$/.test(t)) return null;
  return 'n:' + t;
}

// IndexedDB Cache Layer
const IDB_NAME = 'lethal-dfir-cache';
const IDB_VERSION = 2;
const IDB_STORE = 'snapshots';
const IDB_ENRICH_STORE = 'enrichments';
const IDB_KEY = 'raw_v5';
const MIN_SNAPSHOT_ASOF = '2026-12-25';
const SNAPSHOT_URL = '/assets/snapshot-latest.json.gz?v=2026-12-25T1031';

const INVALID_COUNTRY_CODES = new Set(['XX', 'ZZ', 'UN', 'NA', 'N/']);

export function getVictimEnrichKey(group: string, title: string, date: string): string {
  return `${(group || '').toLowerCase().trim()}|${(title || '').toLowerCase().trim()}|${(date || '').slice(0, 10)}`;
}

export function isMaskedString(val: string | null | undefined): boolean {
  const s = String(val || '').trim();
  if (!s) return false;
  if (/\*{2,}|█{1,}|#{3,}|\?{2,}|•{2,}/.test(s)) return true;
  const starCount = (s.match(/\*/g) || []).length;
  return starCount >= 2;
}

export function isMissingCountry(val: string | null | undefined): boolean {
  const c = String(val || '').trim().toUpperCase();
  if (!c) return true;
  if (/^(UNKNOWN|OTHER|OTHERS|NOT FOUND|N\/A|NA|NONE|-|\?|UNCLASSIFIED)$/i.test(c)) return true;
  if (!/^[A-Z]{2}$/.test(c)) return true;
  if (INVALID_COUNTRY_CODES.has(c)) return true;
  return false;
}

export function isMissingSector(val: string | null | undefined): boolean {
  const s = String(val || '').trim();
  if (!s) return true;
  if (/^(UNKNOWN|UNCLASSIFIED|OTHER|OTHERS|NOT FOUND|N\/A|NA|NONE|-|\?)$/i.test(s)) return true;
  return false;
}

export function isMissingWebsite(val: string | null | undefined): boolean {
  const w = String(val || '').trim();
  if (!w) return true;
  if (/^(UNKNOWN|OTHER|OTHERS|NOT FOUND|N\/A|NA|NONE|NULL|-|\?)$/i.test(w)) return true;
  if (isMaskedString(w)) return true;
  return false;
}

export function isMaskedOrUselessTitle(val: string | null | undefined): boolean {
  const t = String(val || '').trim();
  if (!t) return true;
  if (isMaskedString(t)) return true;
  if (/^(company\s*#?\s*\d+|victim\s*#?\s*\d+|client\s*#?\s*\d+|target\s*#?\s*\d+|org\s*#?\s*\d+|entity\s*#?\s*\d+)$/i.test(t)) return true;
  if (/^((redacted|unknown|unnamed|hidden|private|confidential|anonymous|n\/a|na|none|tbd|untitled victim|secret|undisclosed|masked)[\s\-_]*)+$/i.test(t)) return true;
  const alnum = t.replace(/[^a-zA-Z0-9]/g, '');
  return alnum.length < 2;
}

export function isUsefulDescription(val: string | null | undefined): boolean {
  let d = String(val || '').trim();
  if (!d) return false;
  d = d
    .replace(/█+/g, ' ')
    .replace(/status:\s*(pending|upcoming|resolved|published|countdown)[^|\n]*/gi, ' ')
    .replace(/(deadline|publication|published|data destroyed|all t\d+ through t\d+[^.\n]*)/gi, ' ')
    .replace(/revenue:\s*\$?\s*[\d.,kmb+\s]*/gi, ' ')
    .replace(/\b\d[\d.,]*\s*(files?|gb|tb|mb|pb|kb)\b/gi, ' ')
    .replace(/[\|\-•·:.,;()\[\]]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const letters = d.replace(/[^a-zA-Z]/g, '');
  return letters.length >= 12 && d.length >= 15;
}

export function getMissingFields(v: Pick<VictimRecord, 'country' | 'sector' | 'website'>): EnrichableField[] {
  const missing: EnrichableField[] = [];
  if (isMissingCountry(v.country)) missing.push('country');
  if (isMissingSector(v.sector)) missing.push('sector');
  if (isMissingWebsite(v.website)) missing.push('website');
  return missing;
}

export function isUnidentifiableVictim(
  v: Pick<VictimRecord, 'title' | 'website' | 'desc'>
): boolean {
  return (
    isMaskedOrUselessTitle(v.title) &&
    isMissingWebsite(v.website) &&
    !isUsefulDescription(v.desc)
  );
}

export function isEnrichableVictim(
  v: Pick<VictimRecord, 'title' | 'country' | 'sector' | 'website' | 'desc'>
): boolean {
  return getMissingFields(v).length > 0 && !isUnidentifiableVictim(v);
}

function openCacheDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, IDB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
      if (!db.objectStoreNames.contains(IDB_ENRICH_STORE)) {
        db.createObjectStore(IDB_ENRICH_STORE, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function getCachedSnapshot(): Promise<any | null> {
  try {
    const db = await openCacheDB();
    return await new Promise((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const req = store.get(IDB_KEY);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

async function setCachedSnapshot(raw: any): Promise<void> {
  try {
    const db = await openCacheDB();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      store.clear();
      store.put(raw, IDB_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // Ignore IndexedDB quota/private browsing errors
  }
}

async function loadStoredEnrichments(): Promise<Map<string, VictimEnrichment>> {
  const map = new Map<string, VictimEnrichment>();
  try {
    const db = await openCacheDB();
    const list: VictimEnrichment[] = await new Promise((resolve) => {
      const tx = db.transaction(IDB_ENRICH_STORE, 'readonly');
      const store = tx.objectStore(IDB_ENRICH_STORE);
      const req = store.getAll();
      req.onsuccess = () => resolve((req.result as VictimEnrichment[]) || []);
      req.onerror = () => resolve([]);
    });
    for (const item of list) {
      if (item && item.key) map.set(item.key, item);
    }
  } catch {
    // Ignore IndexedDB errors
  }
  return map;
}

async function decodeSnapshotB64(b64: string): Promise<any> {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const ds = new DecompressionStream('gzip');
  const stream = new Blob([bytes]).stream().pipeThrough(ds);
  const text = await new Response(stream).text();
  return JSON.parse(text);
}

async function decodeGzipResponse(res: Response): Promise<any> {
  const buf = await res.arrayBuffer();
  const bytes = new Uint8Array(buf);
  // Some dev/static servers send Content-Encoding: gzip for .gz files, so the
  // browser automatically decompresses the body before JS receives it.
  // Sniff the gzip magic bytes (1f 8b) so we never double-decompress.
  const isGzip = bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b;
  if (isGzip) {
    const ds = new DecompressionStream('gzip');
    const stream = new Blob([bytes]).stream().pipeThrough(ds);
    const text = await new Response(stream).text();
    return JSON.parse(text);
  }
  const text = new TextDecoder('utf-8').decode(bytes);
  return JSON.parse(text);
}

async function fetchAndExtractRawSnapshot(): Promise<any> {
  const winAny = window as any;
  if (winAny.__SNAP_B64__) {
    return decodeSnapshotB64(winAny.__SNAP_B64__);
  }
  const cached = await getCachedSnapshot();
  if (
    cached &&
    cached.v &&
    cached.groups &&
    String(cached.asOf || '').slice(0, 10) >= MIN_SNAPSHOT_ASOF
  ) {
    return cached;
  }

  try {
    const gzRes = await fetch(SNAPSHOT_URL, { cache: 'no-store' });
    if (gzRes.ok) {
      const raw = await decodeGzipResponse(gzRes);
      if (raw && raw.v && raw.groups) {
        void setCachedSnapshot(raw);
        return raw;
      }
    }
  } catch (err) {
    console.warn('Could not load snapshot-latest.json.gz:', err);
  }

  const res = await fetch('/assets/aistudio/concept-explorer_78ddb5f4.html');
  if (!res.ok) {
    throw new Error(`Failed to fetch embedded intelligence snapshot (${res.status})`);
  }
  const html = await res.text();
  const match = html.match(/__SNAP_B64__\s*=\s*"([^"]+)"/);
  if (!match || !match[1]) {
    throw new Error('Could not locate __SNAP_B64__ payload in snapshot asset');
  }
  const raw = await decodeSnapshotB64(match[1]);
  void setCachedSnapshot(raw);
  return raw;
}

let cachedRawSnapshot: any | null = null;
let cachedEnrichments: Map<string, VictimEnrichment> = new Map();
let cachedUnifiedData: UnifiedData | null = null;
let pendingPromise: Promise<UnifiedData> | null = null;

export async function loadUnifiedData(): Promise<UnifiedData> {
  if (cachedUnifiedData) return cachedUnifiedData;
  if (pendingPromise) return pendingPromise;

  pendingPromise = (async () => {
    const [s, storedEnrich] = await Promise.all([
      fetchAndExtractRawSnapshot(),
      loadStoredEnrichments()
    ]);
    cachedRawSnapshot = s;
    cachedEnrichments = storedEnrich;
    const unified = buildUnifiedData(s, cachedEnrichments);
    cachedUnifiedData = unified;
    return unified;
  })();

  return pendingPromise;
}

export async function refreshLiveData(): Promise<UnifiedData> {
  const baseRaw = cachedRawSnapshot || (await fetchAndExtractRawSnapshot());
  const [vRes, gRes, bRes] = await Promise.all([
    fetch('https://data.ransomware.live/victims.json'),
    fetch('https://data.ransomware.live/groups.json'),
    fetch('/api/sync-breaches').catch(() => null)
  ]);
  if (!vRes.ok || !gRes.ok) {
    throw new Error(`Live feed request failed (${vRes.status}/${gRes.status})`);
  }
  const [vLive, gLive] = await Promise.all([vRes.json(), gRes.json()]);

  const oldDb: any[] = (baseRaw.db || []).map((row: any) => [...row]);
  const oldDbTypes: string[] = [...(baseRaw.dbTypes || [])];

  // Merge latest public data breaches from /api/sync-breaches if available
  if (bRes && bRes.ok) {
    try {
      const bBody = await bRes.json();
      const incomingBreaches: any[] = Array.isArray(bBody?.breaches) ? bBody.breaches : [];
      const typeIdx = new Map<string, number>(
        oldDbTypes.map((t, idx) => [String(t).toLowerCase(), idx])
      );
      const getTypeIdx = (name: string) => {
        const k = String(name || '').trim().toLowerCase();
        if (!k) return -1;
        if (!typeIdx.has(k)) {
          typeIdx.set(k, oldDbTypes.length);
          oldDbTypes.push(String(name).trim());
        }
        return typeIdx.get(k)!;
      };
      const bNorm = (s: string) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
      const existingByKey = new Map<string, number>();
      oldDb.forEach((row, idx) => {
        const k1 = bNorm(row[0]);
        const k2 = bNorm(row[1]);
        if (k1) existingByKey.set(k1, idx);
        if (k2) existingByKey.set(k2, idx);
      });
      for (const h of incomingBreaches) {
        const name = String(h?.name || '').trim();
        const slug = String(h?.slug || '').trim();
        const rows = Number(h?.rows) || 0;
        const date = String(h?.date || '').slice(0, 10);
        const verified = h?.verified ? 1 : 0;
        const types = Array.isArray(h?.dataClasses)
          ? h.dataClasses.map(getTypeIdx).filter((i: number) => i >= 0)
          : [];
        const matchIdx = existingByKey.get(bNorm(slug)) ?? existingByKey.get(bNorm(name));
        if (matchIdx != null) {
          const prev = oldDb[matchIdx];
          prev[2] = Math.max(prev[2] || 0, rows);
          if (date && !prev[3]) prev[3] = date;
          if (verified) prev[5] = 1;
        } else if (name) {
          oldDb.push([name, slug, rows, date, '', verified, types]);
          const ni = oldDb.length - 1;
          if (bNorm(name)) existingByKey.set(bNorm(name), ni);
          if (bNorm(slug)) existingByKey.set(bNorm(slug), ni);
        }
      }
    } catch {
      // Keep existing breach corpus if breach merge fails
    }
  }

  const norm = (str: string) =>
    (str || '')
      .toLowerCase()
      .replace(/^https?:\/\//, '')
      .replace(/^www\./, '')
      .replace(/[^a-z0-9]/g, '');

  const dbByNorm = new Map<string, number[]>();
  oldDb.forEach((b, idx) => {
    const k = norm(b[0]);
    if (k && k.length >= 4) {
      const list = dbByNorm.get(k);
      if (list) list.push(idx);
      else dbByNorm.set(k, [idx]);
    }
  });

  const sectors: string[] = [];
  const sectorIdx = new Map<string, number>();
  const getSecIdx = (act: string) => {
    let sec = (act || '').trim();
    if (!sec || sec === 'Not Found') sec = 'Unknown';
    if (!sectorIdx.has(sec)) {
      sectorIdx.set(sec, sectors.length);
      sectors.push(sec);
    }
    return sectorIdx.get(sec)!;
  };

  const countries: string[] = [];
  const countryIdx = new Map<string, number>();
  const getCountryIdx = (c: string) => {
    const cc = (c || '').trim().toUpperCase();
    if (!countryIdx.has(cc)) {
      countryIdx.set(cc, countries.length);
      countries.push(cc);
    }
    return countryIdx.get(cc)!;
  };

  const gnames: string[] = [];
  const gnameIdx = new Map<string, number>();
  const getGnameIdx = (g: string) => {
    const gn = (g || 'unknown').trim();
    if (!gnameIdx.has(gn)) {
      gnameIdx.set(gn, gnames.length);
      gnames.push(gn);
    }
    return gnameIdx.get(gn)!;
  };

  const hosts: string[] = [];
  const hostIdx = new Map<string, number>();
  const encodeUrl = (u: string): [number, string] | string => {
    if (!u) return '';
    try {
      const urlObj = new URL(u);
      const origin = urlObj.origin;
      const path = urlObj.pathname + urlObj.search + urlObj.hash;
      if (!hostIdx.has(origin)) {
        hostIdx.set(origin, hosts.length);
        hosts.push(origin);
      }
      return [hostIdx.get(origin)!, path];
    } catch {
      return u;
    }
  };

  const vCountByGroup = new Map<string, number>();
  for (const v of vLive) {
    const gn = (v.group_name || 'unknown').trim();
    vCountByGroup.set(gn, (vCountByGroup.get(gn) || 0) + 1);
  }

  vLive.sort((a: any, b: any) =>
    String(b.discovered || b.published || '').localeCompare(
      String(a.discovered || a.published || '')
    )
  );

  const vPacked = vLive.map((v: any) => {
    const title = (v.post_title || 'Untitled victim').trim();
    const gn = (v.group_name || 'unknown').trim();
    const date = String(v.discovered || v.published || '').slice(0, 10);
    const ccIdx = getCountryIdx(v.country || '');
    const secIdx = getSecIdx(v.activity || '');
    const uEnc = encodeUrl(v.post_url || '');
    const web = (v.website || '').trim();
    const desc = (v.description || '').trim();

    const k1 = norm(title);
    const k2 = norm((web || '').split('/')[0]);
    const hits = new Set<number>();
    if (k1 && dbByNorm.has(k1)) dbByNorm.get(k1)!.forEach((i) => hits.add(i));
    if (k2 && dbByNorm.has(k2)) dbByNorm.get(k2)!.forEach((i) => hits.add(i));

    return [
      title,
      getGnameIdx(gn),
      date,
      ccIdx,
      secIdx,
      0,
      uEnc,
      web,
      desc,
      hits.size > 0 ? [...hits] : 0
    ];
  });

  const parseProfile = (arr: any) => {
    if (!Array.isArray(arr)) return [];
    return arr
      .map((item) => {
        if (Array.isArray(item)) return [String(item[0] || ''), String(item[1] || '')];
        const str = String(item || '').trim();
        const md = str.match(/^\[([^\]]+)\]\((https?:\/\/[^)]+)\)$/);
        if (md) return [md[1], md[2]];
        return [str, str];
      })
      .filter((p) => p[1]);
  };

  const groupsPacked = gLive.map((g: any) => {
    const name = g.name;
    const total = g._victim_count || vCountByGroup.get(name) || 0;
    const firstSeen = String(g.date || '').slice(0, 10);
    const desc = g.description || '';
    const meta = g.meta || '';
    const profile = parseProfile(g.profile);
    const locs = (g.locations || []).map((l: any) => [
      l.fqdn || '',
      l.available ? 1 : 0,
      String(l.lastscrape || l.updated || '').slice(0, 10),
      l.type || 'DLS'
    ]);
    return [name, total, firstSeen, desc, meta, profile, locs];
  });

  const nowIso = new Date().toISOString().slice(0, 19) + 'Z';
  const newRaw = {
    asOf: nowIso,
    dbAsOf: bRes && bRes.ok ? nowIso : baseRaw.dbAsOf || nowIso,
    sectors,
    countries,
    gnames,
    hosts,
    groups: groupsPacked,
    v: vPacked,
    db: oldDb,
    dbTypes: oldDbTypes
  };

  cachedRawSnapshot = newRaw;
  void setCachedSnapshot(newRaw);
  const unified = buildUnifiedData(newRaw, cachedEnrichments);
  cachedUnifiedData = unified;
  return unified;
}

function buildUnifiedData(
  s: any,
  enrichments: Map<string, VictimEnrichment> = cachedEnrichments
): UnifiedData {
    const { hosts, dbTypes, gnames, countries, sectors } = s;

    const breaches: BreachRecord[] = s.db.map((r: any, i: number) => ({
      id: i,
      name: r[0] || '',
      slug: r[1] || '',
      rows: r[2] || 0,
      date: r[3] || '',
      bdate: r[3] || '',
      actor: r[4] || '',
      verified: !!r[5],
      types: (r[6] || []).map((ti: number) => dbTypes[ti] || ''),
      url: r[1] ? `https://haveibeenpwned.com/Breach/${r[1]}` : '',
      victims: []
    }));

    let maxDn = 0;
    let minMi = Infinity;
    let maxMi = -Infinity;

    const victims: VictimRecord[] = s.v.map((r: any, i: number) => {
      const date: string = r[2] || '';
      const ym = date.length >= 7 ? date.slice(0, 7) : '';
      const year = date.length >= 4 ? +date.slice(0, 4) : 0;
      const dn = dayNum(date);
      const mi = monthIdx(ym);
      if (dn > maxDn) maxDn = dn;
      if (mi > 0 && mi < minMi) minMi = mi;
      if (mi > maxMi) maxMi = mi;
      const ei = r[5] && typeof r[5] === 'object' ? r[5] : null;
      const u = r[6];
      const postUrl = Array.isArray(u) ? (hosts[u[0]] || '') + (u[1] || '') : u || '';
      const vBreaches = (r[9] || []).map((bi: number) => breaches[bi]).filter(Boolean);
      const title = r[0] || 'Untitled victim';
      const group = gnames[r[1]] || 'unknown';
      const rawCountry = countries[r[3]] || '';
      const rawSector = sectors[r[4]] || 'Unclassified';
      const rawWebsite = r[7] || '';
      const desc = r[8] || '';

      const enrichKey = getVictimEnrichKey(group, title, date);
      const rawEnr = enrichments.get(enrichKey);
      let country = rawCountry;
      let sector = rawSector;
      let website = rawWebsite;
      let enrichment: VictimEnrichment | undefined = rawEnr;

      if (rawEnr && rawEnr.status === 'enriched') {
        const filledFields: EnrichableField[] = [];
        if (isMissingCountry(rawCountry) && rawEnr.country && !isMissingCountry(rawEnr.country)) {
          country = rawEnr.country;
          filledFields.push('country');
        }
        if (isMissingSector(rawSector) && rawEnr.sector && !isMissingSector(rawEnr.sector)) {
          sector = rawEnr.sector;
          filledFields.push('sector');
        }
        if (isMissingWebsite(rawWebsite) && rawEnr.website && !isMissingWebsite(rawEnr.website)) {
          website = rawEnr.website;
          filledFields.push('website');
        }
        enrichment = { ...rawEnr, filledFields };
      }

      const v: VictimRecord = {
        id: i,
        enrichKey,
        title,
        group,
        date,
        country,
        sector,
        dataSize: ei?.ds ? fmtBytes(ei.ds) : '',
        ransom: ei?.r ? String(ei.r) : '',
        postUrl,
        website,
        desc,
        year,
        ym,
        dn,
        mi,
        breaches: vBreaches,
        enrichment,
        // Field-Guide aliases
        t: title,
        g: group,
        d: date,
        c: country,
        a: sector || 'Unclassified',
        ei,
        url: postUrl,
        web: website,
        y: year,
        m: ym,
        db: vBreaches
      };
      for (const b of vBreaches) b.victims.push(v);
      return v;
    });

    const groupByName = new Map<string, GroupRecord>();
    const gm = new Map<string, GroupRecord>();

    const listedGroups: GroupRecord[] = s.groups.map((r: any, idx: number) => {
      const locs: GroupLocation[] = (r[6] || []).map((l: any) => ({
        fqdn: l[0] || '',
        up: !!l[1],
        last: l[2] || '',
        type: l[3] || ''
      }));
      const upCount = locs.filter((l) => l.up).length;
      const meta: string | null = r[4] || null;
      const seized = !!(meta && /seiz|law enforcement|fbi|europol|cronos|operation/i.test(meta));
      const g: GroupRecord = {
        id: idx,
        name: r[0],
        total: r[1] || 0,
        victimCount: 0,
        count: 0,
        firstSeen: r[2] || '',
        lastSeen: '',
        first: r[2] || '',
        last: '',
        desc: r[3] || '',
        meta,
        links: r[5] || [],
        profile: r[5] || [],
        sites: locs,
        locations: r[6] || [],
        sitesUp: upCount,
        seized,
        status: 'Inactive',
        fgStatus: 'No posts',
        victims: [],
        last30: 0,
        last90: 0,
        prior90: 0,
        last365: 0,
        topSectors: [],
        topCountries: [],
        months: new Map<string, number>(),
        sectors: new Map<string, number>(),
        countries: new Map<string, number>(),
        unlisted: false
      };
      groupByName.set(g.name, g);
      gm.set(g.name, g);
      return g;
    });

    const allGroups: GroupRecord[] = [...listedGroups];

    for (const v of victims) {
      let g = gm.get(v.group);
      if (!g) {
        g = {
          id: allGroups.length,
          name: v.group,
          total: 0,
          victimCount: 0,
          count: 0,
          firstSeen: v.date,
          lastSeen: v.date,
          first: v.date,
          last: v.date,
          desc: '',
          meta: null,
          links: [],
          profile: [],
          sites: [],
          locations: [],
          sitesUp: 0,
          seized: false,
          status: 'Unlisted',
          fgStatus: 'Unlisted',
          victims: [],
          last30: 0,
          last90: 0,
          prior90: 0,
          last365: 0,
          topSectors: [],
          topCountries: [],
          months: new Map<string, number>(),
          sectors: new Map<string, number>(),
          countries: new Map<string, number>(),
          unlisted: true
        };
        gm.set(g.name, g);
        groupByName.set(g.name, g);
        allGroups.push(g);
      }
      g.victims.push(v);
      g.victimCount++;
      g.count++;
      if (!g.firstSeen || (v.date && v.date < g.firstSeen)) {
        g.firstSeen = v.date;
        g.first = v.date;
      }
      if (!g.lastSeen || v.date > g.lastSeen) {
        g.lastSeen = v.date;
        g.last = v.date;
      }
      if (v.dn >= maxDn - 30) g.last30++;
      if (v.dn >= maxDn - 90) g.last90++;
      else if (v.dn >= maxDn - 180) g.prior90++;
      if (v.dn >= maxDn - 365) g.last365++;
      if (v.ym) g.months.set(v.ym, (g.months.get(v.ym) || 0) + 1);
      if (v.sector) g.sectors.set(v.sector, (g.sectors.get(v.sector) || 0) + 1);
      if (v.country) g.countries.set(v.country, (g.countries.get(v.country) || 0) + 1);
    }

    const asOfDate =
      s.asOf?.slice(0, 10) ||
      allGroups.reduce((m, g) => (g.last > m ? g.last : m), '2026-11-18');

    for (const g of allGroups) {
      g.victims.sort((a, b) => (b.date < a.date ? -1 : b.date > a.date ? 1 : 0));
      g.topSectors = [...g.sectors.entries()].sort((a, b) => b[1] - a[1]);
      g.topCountries = [...g.countries.entries()].sort((a, b) => b[1] - a[1]);

      const days = g.last ? daysBetween(g.last, asOfDate) : 99999;

      // Explorer status
      if (g.unlisted) {
        g.status = 'Inactive';
        g.fgStatus = 'Unlisted';
      } else if (g.seized) {
        g.status = 'Seized';
        g.fgStatus = 'Seized';
      } else {
        if (g.last90 > 0 || g.sitesUp > 0) g.status = 'Active';
        else g.status = 'Inactive';

        if (!g.count) g.fgStatus = 'No posts';
        else if (days <= 90) g.fgStatus = 'Active';
        else if (days <= 365) g.fgStatus = 'Quiet';
        else g.fgStatus = 'Dormant';
      }
    }

    const months: string[] = [];
    const startMi = Math.max(monthIdx('2020-01'), minMi);
    for (let m = startMi; m <= maxMi; m++) months.push(idxToYm(m));

    const MONTHS: string[] = [];
    const endYm = Math.max(maxMi, monthIdx(asOfDate.slice(0, 7)));
    for (let mi = monthIdx('2020-01'); mi <= endYm; mi++) {
      MONTHS.push(idxToYm(mi));
    }

    // Build global counts for Explorer
    const counts = {
      group: new Map<string, number>(),
      sector: new Map<string, number>(),
      country: new Map<string, number>(),
      year: new Map<number, number>()
    };
    for (const v of victims) {
      counts.group.set(v.group, (counts.group.get(v.group) || 0) + 1);
      if (v.sector && v.sector !== 'Unclassified') {
        counts.sector.set(v.sector, (counts.sector.get(v.sector) || 0) + 1);
      }
      if (v.country) {
        counts.country.set(v.country, (counts.country.get(v.country) || 0) + 1);
      }
      if (v.year) {
        counts.year.set(v.year, (counts.year.get(v.year) || 0) + 1);
      }
    }

    // Build Lineage structures (ORGS, MULTI, PAIRS, GS, CLAN, HUE, FAM)
    const orgMap = new Map<string, { key: string; name: string; web: string; country: string; sector: string; victims: VictimRecord[] }>();
    for (const v of victims) {
      const k = canon(v);
      if (!k) continue;
      let o = orgMap.get(k);
      if (!o) {
        o = { key: k, name: v.t, web: v.web || '', country: v.c || '', sector: v.a || '', victims: [] };
        orgMap.set(k, o);
      }
      o.victims.push(v);
      if (!o.web && v.web) o.web = v.web;
      if (!o.country && v.c) o.country = v.c;
      if ((!o.sector || o.sector === 'Unclassified') && v.a && v.a !== 'Unclassified') o.sector = v.a;
    }

    const ORGS: OrgRecord[] = [];
    const MULTI: OrgRecord[] = [];

    for (const o of orgMap.values()) {
      o.victims.sort((a, b) => a.d.localeCompare(b.d));
      const byG = new Map<string, OrgHit>();
      for (const v of o.victims) {
        if (!byG.has(v.g)) byG.set(v.g, { g: v.g, d: v.d, v });
      }
      const hits = [...byG.values()].sort((a, b) => a.d.localeCompare(b.d));
      const groups = hits.map((h) => h.g);
      const bSet = new Set<BreachRecord>();
      for (const v of o.victims) for (const b of v.db) bSet.add(b);
      const first = hits[0]?.d || '';
      const last = hits[hits.length - 1]?.d || '';
      const spanDays = hits.length > 1 ? Math.max(0, daysBetween(first, last)) : 0;
      const firstGap = hits.length > 1 ? Math.max(0, daysBetween(hits[0].d, hits[1].d)) : 0;

      const rec: OrgRecord = {
        ...o,
        groups,
        hits,
        breaches: [...bSet],
        first,
        last,
        spanDays,
        firstGap
      };
      ORGS.push(rec);
      if (groups.length >= 2) MULTI.push(rec);
    }

    const GS = new Map<string, GroupLineageStats>();
    for (const g of allGroups) {
      GS.set(g.name, {
        name: g.name,
        total: g.count,
        orgs: 0,
        sharedOrgs: 0,
        soloOrgs: 0,
        echoRate: 0,
        partners: new Map<string, number>(),
        partnerCount: 0,
        topPartner: '',
        topPartnerN: 0,
        firstCount: 0,
        followCount: 0,
        sameCount: 0,
        followShare: 0
      });
    }

    const pairMap = new Map<
      string,
      {
        a: string;
        b: string;
        orgs: OrgRecord[];
        aFirst: number;
        bFirst: number;
        sameDay: number;
        gapsAB: number[];
        gapsBA: number[];
        allGaps: number[];
      }
    >();

    for (const o of ORGS) {
      if (o.groups.length === 1) {
        const st = GS.get(o.groups[0]);
        if (st) {
          st.orgs++;
          st.soloOrgs++;
        }
      } else if (o.groups.length >= 2) {
        const firstDate = o.hits[0].d;
        for (let i = 0; i < o.hits.length; i++) {
          const h = o.hits[i];
          const st = GS.get(h.g);
          if (!st) continue;
          st.orgs++;
          st.sharedOrgs++;
          if (i === 0) {
            if (o.hits.length > 1 && o.hits[1].d === firstDate) st.sameCount++;
            else st.firstCount++;
          } else if (h.d === firstDate) {
            st.sameCount++;
          } else {
            st.followCount++;
          }
        }
        for (let i = 0; i < o.hits.length; i++) {
          for (let j = i + 1; j < o.hits.length; j++) {
            const h1 = o.hits[i];
            const h2 = o.hits[j];
            const [a, b] = h1.g < h2.g ? [h1.g, h2.g] : [h2.g, h1.g];
            const key = a + '|' + b;
            let p = pairMap.get(key);
            if (!p) {
              p = { a, b, orgs: [], aFirst: 0, bFirst: 0, sameDay: 0, gapsAB: [], gapsBA: [], allGaps: [] };
              pairMap.set(key, p);
            }
            p.orgs.push(o);
            const gap = Math.max(0, daysBetween(h1.d, h2.d));
            p.allGaps.push(gap);
            if (h1.d === h2.d) {
              p.sameDay++;
            } else if (h1.g === a) {
              p.aFirst++;
              p.gapsAB.push(gap);
            } else {
              p.bFirst++;
              p.gapsBA.push(gap);
            }
            const sa = GS.get(a);
            const sb = GS.get(b);
            if (sa) sa.partners.set(b, (sa.partners.get(b) || 0) + 1);
            if (sb) sb.partners.set(a, (sb.partners.get(a) || 0) + 1);
          }
        }
      }
    }

    const med = (arr: number[]) => {
      if (!arr.length) return 0;
      const sArr = [...arr].sort((x, y) => x - y);
      const m = Math.floor(sArr.length / 2);
      return sArr.length % 2 ? sArr[m] : Math.round((sArr[m - 1] + sArr[m]) / 2);
    };

    const PAIRS: PairRecord[] = [];
    for (const p of pairMap.values()) {
      const sa = GS.get(p.a)?.orgs || 1;
      const sb = GS.get(p.b)?.orgs || 1;
      const shared = p.orgs.length;
      const jaccard = shared / Math.max(1, sa + sb - shared);
      const overlap = shared / Math.max(1, Math.min(sa, sb));
      const medGap = med(p.allGaps);
      const ab: PairDirectional = { n: p.aFirst, gaps: p.gapsAB, med: med(p.gapsAB), same: p.sameDay };
      const ba: PairDirectional = { n: p.bFirst, gaps: p.gapsBA, med: med(p.gapsBA), same: p.sameDay };
      const leadGroup = p.aFirst >= p.bFirst ? p.a : p.b;
      const followGroup = p.aFirst >= p.bFirst ? p.b : p.a;
      const leadCount = Math.max(p.aFirst, p.bFirst);
      const followCount = Math.min(p.aFirst, p.bFirst);
      const dirTotal = p.aFirst + p.bFirst;
      const leadRatio = dirTotal ? leadCount / dirTotal : 0.5;
      const leadMedGap = p.aFirst >= p.bFirst ? ab.med : ba.med;
      p.orgs.sort((x, y) => y.last.localeCompare(x.last));
      PAIRS.push({
        a: p.a,
        b: p.b,
        shared,
        orgs: p.orgs,
        jaccard,
        overlap,
        aFirst: p.aFirst,
        bFirst: p.bFirst,
        sameDay: p.sameDay,
        medGap,
        ab,
        ba,
        leadGroup,
        followGroup,
        leadCount,
        followCount,
        leadRatio,
        leadMedGap
      });
    }
    PAIRS.sort((x, y) => y.shared - x.shared || y.jaccard - x.jaccard);

    for (const st of GS.values()) {
      st.echoRate = st.orgs ? st.sharedOrgs / st.orgs : 0;
      st.partnerCount = st.partners.size;
      const top = [...st.partners.entries()].sort((a, b) => b[1] - a[1])[0];
      st.topPartner = top ? top[0] : '';
      st.topPartnerN = top ? top[1] : 0;
      const dirTot = st.firstCount + st.followCount;
      st.followShare = dirTot ? st.followCount / dirTot : 0;
    }

    // Clan assignment
    const CLAN = new Map<string, number>();
    const topByShared = [...GS.values()]
      .filter((sItem) => sItem.sharedOrgs > 0)
      .sort((a, b) => b.sharedOrgs - a.sharedOrgs);
    let nextClan = 0;
    for (const st of topByShared) {
      let bestP = '';
      let bestScore = 0;
      for (const [pName, cnt] of st.partners) {
        if (cnt < 3) continue;
        const pOrgs = GS.get(pName)?.orgs || 1;
        const score = cnt / Math.sqrt(st.orgs * pOrgs);
        if (score > bestScore && CLAN.has(pName)) {
          bestScore = score;
          bestP = pName;
        }
      }
      if (bestP && bestScore >= 0.035) {
        CLAN.set(st.name, CLAN.get(bestP)!);
      } else {
        CLAN.set(st.name, nextClan % CLAN_SWATCH.length);
        nextClan++;
      }
    }

    // Ecosystem Hue assignment
    const HUE = new Map<string, string>();
    const topByTotal = [...allGroups].sort((a, b) => b.count - a.count);
    topByTotal.forEach((g, i) => HUE.set(g.name, CLAN_SWATCH[i % CLAN_SWATCH.length]));

    // Name families
    const FAM: FamilyMatch[] = NAME_FAMS.map((f) => {
      const members = allGroups
        .filter((g) => f.rx.test(g.name) && g.count > 0)
        .sort((a, b) => b.count - a.count);
      const mSet = new Set(members.map((m) => m.name));
      const internalPairs = PAIRS.filter((p) => mSet.has(p.a) && mSet.has(p.b));
      const internalShared = internalPairs.reduce((sAcc, p) => sAcc + p.shared, 0);
      const total = members.reduce((sAcc, m) => sAcc + m.count, 0);
      const active = members.filter((m) => m.fgStatus === 'Active').length;
      const first = members.reduce((mn, m) => (m.first && (!mn || m.first < mn) ? m.first : mn), '');
      const last = members.reduce((mx, m) => (m.last && (!mx || m.last > mx) ? m.last : mx), '');
      return { ...f, members, total, active, first, last, internalPairs, internalShared };
    }).filter((f) => f.members.length >= 2);

    MULTI.sort((a, b) => b.groups.length - a.groups.length || b.last.localeCompare(a.last));

    const unified: UnifiedData = {
      asOf: s.asOf || '',
      asOfDate,
      maxDn,
      minMi,
      maxMi,
      months,
      MONTHS,
      victims,
      breaches,
      groups: listedGroups,
      allGroups,
      groupByName,
      gm,
      sectors: [...counts.sector.entries()].sort((a, b) => b[1] - a[1]).map((d) => d[0]),
      countries: [...counts.country.entries()].sort((a, b) => b[1] - a[1]).map((d) => d[0]),
      counts,
      ORGS,
      MULTI,
      PAIRS,
      GS,
      CLAN,
      HUE,
      FAM,
      enrichments: new Map(enrichments)
    };

    return unified;
}
