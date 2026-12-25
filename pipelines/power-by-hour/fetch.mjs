// Downloads what Brazil's grid operator (ONS) publishes for every hour and keeps the three things
// /lab/brazil-power-lunch-and-dinner needs: what the country used, what the sun made, and what the wind and
// solar farms were told not to make. Writes data/power-by-hour/hours.csv, thrown-away-2026.csv and
// sources.json (address, size, date and SHA-256 of every file read).
//
// Usage: node pipelines/power-by-hour/fetch.mjs
// Behind a proxy: NODE_USE_ENV_PROXY=1 node pipelines/power-by-hour/fetch.mjs
//
// The raw files are about 730 MB, so they are read as they arrive and not kept. ONS revises published
// values: a later download with another checksum is a revision to look into, not a silent change.
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { splitLine } from '../ccee-pld/load.mjs';

const DATA = new URL('../../data/power-by-hour/', import.meta.url);
const ONS = 'https://ons-aws-prod-opendata.s3.amazonaws.com/dataset';

export const YEARS = [2021, 2022, 2023, 2024, 2025, 2026];
/** The last day of CCEE's price files in data/ccee-pld-horario: every series stops there. */
export const LAST_DAY = '2026-11-14';
const MONTHS = ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11'];
/** The four subsystems. The files also carry a national row (SIN), which is their sum and is left out. */
export const SUBSYSTEMS = ['N', 'NE', 'S', 'SE'];
const LOST = 'val_geracaonaorealizadaapuradafinal';

export const FILES = [
  ...YEARS.map((y) => ({ kind: 'balance', url: `${ONS}/balanco_energia_subsistema_ho/BALANCO_ENERGIA_SUBSISTEMA_${y}.csv` })),
  ...MONTHS.flatMap((m) => [
    { kind: 'wind', url: `${ONS}/restricao_coff_eolica_tm/RESTRICAO_COFF_EOLICA_2026_${m}.csv` },
    { kind: 'sun', url: `${ONS}/restricao_coff_fotovoltaica_tm/RESTRICAO_COFF_FOTOVOLTAICA_2026_${m}.csv` },
  ]),
];

/** A number as ONS writes it: "4433.04700000", "0E-8" or nothing. */
export function number(text) {
  if (text === '') return 0;
  const v = Number(text);
  if (!Number.isFinite(v)) throw new Error(`Not a number: "${text}"`);
  return v;
}

/** Whole records from lines: a quoted text can hold line breaks, so lines are joined until its quotes close. */
export async function* records(lines) {
  let open = '';
  for await (const line of lines) {
    const text = open ? `${open}\n${line}` : line;
    const quotes = text.split('"').length - 1;
    if (quotes % 2) { open = text; continue; }
    open = '';
    if (text) yield quotes ? splitLine(text) : text.split(';');
  }
  if (open) throw new Error(`A quoted text never closes: ${open.slice(0, 80)}`);
}

/** Reads a semicolon file, giving `each` the columns named in `want`, in that order. */
export async function readRows(lines, want, each) {
  let at = null;
  let width = 0;
  for await (const cells of records(lines)) {
    if (!at) {
      const head = cells.map((c) => c.replace(/^\uFEFF/, '').trim().toLowerCase());
      at = want.map((w) => {
        const i = head.indexOf(w);
        if (i === -1) throw new Error(`The file has no column ${w}`);
        return i;
      });
      width = head.length;
      continue;
    }
    if (cells.length !== width) throw new Error(`A row has ${cells.length} cells, not ${width}: ${cells.join(';').slice(0, 80)}`);
    each(...at.map((i) => cells[i]));
  }
  if (!at) throw new Error('The file is empty');
}

const slot = (into, key, start) => { let v = into.get(key); if (!v) into.set(key, (v = start())); return v; };
const hourKey = (stamp) => {
  const m = /^(\d{4}-\d{2}-\d{2}) (\d{2}):(00|30):00$/.exec(stamp);
  if (!m) throw new Error(`Not an hour or a half hour: ${stamp}`);
  return `${m[1]},${Number(m[2])}`;
};

/** Adds an energy balance file: `use` (carga) and `sun` (gersolar) of the four subsystems, in MW, by hour. */
export async function addBalance(lines, hours) {
  await readRows(lines, ['id_subsistema', 'din_instante', 'val_carga', 'val_gersolar'], (id, stamp, use, sun) => {
    const sub = id.trim();
    if (sub === 'SIN') return;
    if (!SUBSYSTEMS.includes(sub)) throw new Error(`Unknown subsystem "${id}"`);
    const h = slot(hours, hourKey(stamp), () => ({ use: 0, sun: 0, parts: 0 }));
    h.use += number(use); h.sun += number(sun); h.parts += 1;
  });
}

/** Adds a constrained-off file (wind or solar farms): the final verified power not made, in MW. Each row is
 *  a farm's mean over half an hour, so an hour is half the sum of its two halves. */
export async function addLost(lines, kind, hours, reasons) {
  await readRows(lines, ['din_instante', 'cod_razaorestricao', LOST], (stamp, reason, lost) => {
    const key = hourKey(stamp);
    const h = slot(hours, key, () => ({ wind: 0, sun: 0 }));
    const mwh = number(lost) / 2;
    h[kind] += mwh;
    if (mwh && key.slice(0, 10) <= LAST_DAY) reasons[reason.trim() || 'none'] = (reasons[reason.trim() || 'none'] ?? 0) + mwh;
  });
}

const byKey = ([a], [b]) => (a.slice(0, 10) === b.slice(0, 10) ? Number(a.slice(11)) - Number(b.slice(11)) : a < b ? -1 : 1);

/** The rows up to LAST_DAY as CSV, in whole MW. */
export function toCsv(hours, fields) {
  const rows = [...hours].filter(([k]) => k.slice(0, 10) <= LAST_DAY).sort(byKey);
  return `date,hour,${fields.map((f) => `${f}_mw`).join(',')}\n${rows.map(([k, v]) => `${k},${fields.map((f) => Math.round(v[f])).join(',')}`).join('\n')}\n`;
}

/** The lines of a download, counting its bytes and hashing them on the way. */
async function* linesOf(res, seen) {
  const hash = createHash('sha256');
  const text = new TextDecoder();
  let rest = '';
  for await (const chunk of res.body) {
    hash.update(chunk); seen.bytes += chunk.length;
    const parts = (rest + text.decode(chunk, { stream: true })).split('\n');
    rest = parts.pop();
    for (const p of parts) yield p.endsWith('\r') ? p.slice(0, -1) : p;
  }
  if (rest) yield rest;
  seen.sha256 = hash.digest('hex');
}

async function main() {
  const hours = new Map(), lost = new Map(), reasons = {}, sources = new Array(FILES.length);
  const todo = FILES.map((f, i) => [f, i]);
  const read = async () => {
    for (let job = todo.shift(); job; job = todo.shift()) {
      const [f, i] = job;
      const res = await fetch(f.url);
      if (!res.ok) throw new Error(`${f.url}: HTTP ${res.status}`);
      const seen = { bytes: 0, sha256: '' };
      if (f.kind === 'balance') await addBalance(linesOf(res, seen), hours); else await addLost(linesOf(res, seen), f.kind, lost, reasons);
      sources[i] = { url: f.url, changed: new Date(res.headers.get('last-modified')).toISOString().slice(0, 10), ...seen };
      console.log(f.url.split('/').pop(), seen.bytes);
    }
  };
  await Promise.all([read(), read(), read(), read()]);
  const short = [...hours].filter(([, v]) => v.parts !== SUBSYSTEMS.length);
  if (short.length) throw new Error(`${short.length} hours without all four subsystems, such as ${short[0][0]}`);
  mkdirSync(DATA, { recursive: true });
  writeFileSync(new URL('hours.csv', DATA), toCsv(hours, ['use', 'sun']));
  writeFileSync(new URL('thrown-away-2026.csv', DATA), toCsv(lost, ['wind', 'sun']));
  const total = Object.fromEntries(Object.entries(reasons).sort((a, b) => b[1] - a[1]).map(([k, v]) => [k, Math.round(v)]));
  writeFileSync(new URL('sources.json', DATA), `${JSON.stringify({ retrieved: new Date().toISOString().slice(0, 10), lastDay: LAST_DAY, thrownAwayByReasonMwh: total, files: sources }, null, 1)}\n`);
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
