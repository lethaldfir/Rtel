import * as XLSX from 'xlsx';
import { UnifiedData, cname } from './rwData';

function safeCell(val: unknown): string {
  const s = String(val ?? '').replace(/\r\n/g, ' ').replace(/[\r\n]/g, ' ').trim();
  if (!s) return '';
  return s;
}

function csvCell(val: unknown): string {
  let s = String(val ?? '');
  // Neutralize spreadsheet formula injection on untrusted external strings
  if (/^[=+\-@\t\r]/.test(s)) {
    s = "'" + s;
  }
  if (/[",\r\n]/.test(s)) {
    return '"' + s.replace(/"/g, '""') + '"';
  }
  return s;
}

function buildVictimsRows(data: UnifiedData): (string | number)[][] {
  const header = [
    'Date',
    'Victim',
    'Group',
    'Country Code',
    'Country',
    'Sector',
    'Website',
    'Data Size',
    'Ransom',
    'Linked Breaches',
    'Description',
    'Post URL'
  ];
  const sorted = [...data.victims].sort((a, b) => (b.date < a.date ? -1 : b.date > a.date ? 1 : 0));
  const rows: (string | number)[][] = [header];
  for (const v of sorted) {
    const cc = v.country && v.country !== 'XX' ? v.country : '';
    rows.push([
      safeCell(v.date),
      safeCell(v.title),
      safeCell(v.group),
      safeCell(cc),
      cc ? safeCell(cname(cc)) : '',
      safeCell(v.sector),
      safeCell(v.website),
      safeCell(v.dataSize),
      safeCell(v.ransom),
      safeCell(v.breaches.map((b) => b.name).join('; ')),
      safeCell(v.desc).slice(0, 2000),
      safeCell(v.postUrl)
    ]);
  }
  return rows;
}

function buildGroupsRows(data: UnifiedData): (string | number)[][] {
  const header = [
    'Group',
    'Status',
    'Victims',
    'Last 30 Days',
    'Last 90 Days',
    'Last 365 Days',
    'First Seen',
    'Last Seen',
    'Top Sector',
    'Top Country',
    'Active DLS Sites',
    'Total Infrastructure Sites',
    'Description'
  ];
  const sorted = [...data.groups].sort((a, b) => (b.victimCount || 0) - (a.victimCount || 0));
  const rows: (string | number)[][] = [header];
  for (const g of sorted) {
    const topSec = g.topSectors?.[0]?.[0] || '';
    const topCc = g.topCountries?.[0]?.[0] || '';
    rows.push([
      safeCell(g.name),
      safeCell(g.status),
      g.victimCount || 0,
      g.last30 || 0,
      g.last90 || 0,
      g.last365 || 0,
      safeCell(g.firstSeen),
      safeCell(g.lastSeen),
      safeCell(topSec),
      topCc ? safeCell(cname(topCc)) : '',
      g.sitesUp || 0,
      g.sites?.length || 0,
      safeCell(g.desc).slice(0, 2000)
    ]);
  }
  return rows;
}

function buildBreachesRows(data: UnifiedData): (string | number)[][] {
  const header = [
    'Breach Date',
    'Breach Name',
    'Slug',
    'Exposed Records',
    'Verified',
    'Actor',
    'Linked Victims',
    'Exposed Data Types',
    'Reference URL'
  ];
  const sorted = [...data.breaches].sort((a, b) => (b.date < a.date ? -1 : b.date > a.date ? 1 : 0));
  const rows: (string | number)[][] = [header];
  for (const b of sorted) {
    rows.push([
      safeCell(b.date),
      safeCell(b.name),
      safeCell(b.slug),
      b.rows || 0,
      b.verified ? 'Yes' : 'No',
      safeCell(b.actor),
      b.victims.length || 0,
      safeCell(b.types.join('; ')),
      safeCell(b.url)
    ]);
  }
  return rows;
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function downloadCsv(rows: (string | number)[][], filename: string): void {
  const lines = rows.map((row) => row.map(csvCell).join(','));
  const csv = '\uFEFF' + lines.join('\r\n');
  triggerDownload(new Blob([csv], { type: 'text/csv;charset=utf-8;' }), filename);
}

function dateStamp(data: UnifiedData): string {
  return (data.asOfDate || new Date().toISOString()).slice(0, 10);
}

export function exportFullWorkbookXlsx(data: UnifiedData): void {
  const wb = XLSX.utils.book_new();

  const wsVictims = XLSX.utils.aoa_to_sheet(buildVictimsRows(data));
  wsVictims['!cols'] = [
    { wch: 12 }, { wch: 34 }, { wch: 20 }, { wch: 10 }, { wch: 18 },
    { wch: 24 }, { wch: 26 }, { wch: 12 }, { wch: 12 }, { wch: 26 },
    { wch: 50 }, { wch: 40 }
  ];
  XLSX.utils.book_append_sheet(wb, wsVictims, 'Victims');

  const wsGroups = XLSX.utils.aoa_to_sheet(buildGroupsRows(data));
  wsGroups['!cols'] = [
    { wch: 22 }, { wch: 12 }, { wch: 10 }, { wch: 12 }, { wch: 12 },
    { wch: 12 }, { wch: 12 }, { wch: 12 }, { wch: 24 }, { wch: 18 },
    { wch: 14 }, { wch: 18 }, { wch: 50 }
  ];
  XLSX.utils.book_append_sheet(wb, wsGroups, 'Groups');

  const wsBreaches = XLSX.utils.aoa_to_sheet(buildBreachesRows(data));
  wsBreaches['!cols'] = [
    { wch: 12 }, { wch: 32 }, { wch: 24 }, { wch: 16 }, { wch: 10 },
    { wch: 18 }, { wch: 14 }, { wch: 44 }, { wch: 40 }
  ];
  XLSX.utils.book_append_sheet(wb, wsBreaches, 'Data Breaches');

  XLSX.writeFile(wb, `lethaldfir-full-data-${dateStamp(data)}.xlsx`, { compression: true });
}

export function exportVictimsCsv(data: UnifiedData): void {
  downloadCsv(buildVictimsRows(data), `lethaldfir-victims-${dateStamp(data)}.csv`);
}

export function exportGroupsCsv(data: UnifiedData): void {
  downloadCsv(buildGroupsRows(data), `lethaldfir-groups-${dateStamp(data)}.csv`);
}

export function exportBreachesCsv(data: UnifiedData): void {
  downloadCsv(buildBreachesRows(data), `lethaldfir-breaches-${dateStamp(data)}.csv`);
}
