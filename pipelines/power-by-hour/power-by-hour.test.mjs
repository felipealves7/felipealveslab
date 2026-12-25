// Tests for the hours behind /lab/brazil-power-lunch-and-dinner: reading the grid operator's files, the
// measures the page quotes, and the saved files in data/power-by-hour/.
// Run: node --test pipelines/power-by-hour/power-by-hour.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FILES, LAST_DAY, SUBSYSTEMS, YEARS, number, records, readRows, addBalance, addLost, toCsv } from './fetch.mjs';
import { DAY, SUNDAY, analyse, isFlat, load, readHours, readPrices, showerCents, sunnyDays, weekday } from './analyse.mjs';

const read = (p) => readFileSync(new URL(`../../data/power-by-hour/${p}`, import.meta.url), 'utf8');
const all = async (it) => { const out = []; for await (const x of it) out.push(x); return out; };
const near = (a, b, what) => assert.ok(Math.abs(a - b) < 1e-9, `${what ?? ''} ${a} is not ${b}`);

test('reader: numbers as the operator writes them, and nothing else', () => {
  assert.equal(number('4433.04700000'), 4433.047);
  assert.equal(number('0E-8'), 0);
  assert.equal(number(''), 0);
  assert.throws(() => number('n/d'), /Not a number/);
});

test('reader: a quoted text may hold line breaks and semicolons; one that never closes is refused', async () => {
  assert.deepEqual(await all(records(['a;b;c', '1;"two', 'lines; one text";3', '', '4;5;6'])), [['a', 'b', 'c'], ['1', 'two\nlines; one text', '3'], ['4', '5', '6']]);
  await assert.rejects(all(records(['1;"open', '2;3'])), /never closes/);
});

test('reader: columns are found by name, in any order and with a byte-order mark; a row of another width is refused', async () => {
  const seen = [];
  await readRows(['\uFEFFVAL_B;id;val_a', '2;x;1'], ['val_a', 'val_b'], (a, b) => seen.push([a, b]));
  assert.deepEqual(seen, [['1', '2']]);
  await assert.rejects(readRows(['id;val_a', 'x;1'], ['val_b'], () => {}), /no column val_b/);
  await assert.rejects(readRows(['id;val_a', 'x;1;9'], ['val_a'], () => {}), /has 3 cells, not 2/);
  await assert.rejects(readRows([], ['val_a'], () => {}), /empty/);
});

const BALANCE = 'id_subsistema;nom_subsistema;din_instante;val_gersolar;val_carga';
test('balance: the four subsystems add up to the country, and the national row is not counted twice', async () => {
  const hours = new Map();
  await addBalance([BALANCE, ...SUBSYSTEMS.map((s, i) => `${s} ;x;2026-01-01 12:00:00;${i};${10 * (i + 1)}`), 'SIN;x;2026-01-01 12:00:00;6;100'], hours);
  assert.deepEqual([...hours], [['2026-01-01,12', { use: 100, sun: 6, parts: 4 }]]);
  await assert.rejects(addBalance([BALANCE, 'XX;x;2026-01-01 12:00:00;0;1'], hours), /Unknown subsystem/);
  await assert.rejects(addBalance([BALANCE, 'N;x;01/01/2026 12h;0;1'], hours), /Not an hour/);
});

test('thrown away: two half hours make an hour, farm by farm, and the reasons stop at the last day', async () => {
  const head = 'din_instante;cod_razaorestricao;val_geracaonaorealizadaapuradafinal', hours = new Map(), reasons = {};
  await addLost([head, '2026-01-01 10:00:00;ENE;100', '2026-01-01 10:30:00;ENE;300', '2026-01-01 10:30:00;CNF;20', '2026-01-01 11:00:00;;'], 'wind', hours, reasons);
  await addLost([head, '2026-01-01 10:00:00;ENE;50', '2026-11-30 10:00:00;ENE;900'], 'sun', hours, reasons);
  assert.deepEqual(hours.get('2026-01-01,10'), { wind: 210, sun: 25 });
  assert.deepEqual(hours.get('2026-01-01,11'), { wind: 0, sun: 0 });
  assert.deepEqual(reasons, { ENE: 225, CNF: 10 }, 'the day after the last one is left out');
});

test('saved hours stop at the last day of the price and are written in order', () => {
  const hours = new Map([['2026-01-01,10', { use: 1.6 }], ['2026-01-01,9', { use: 2 }], ['2025-12-31,23', { use: 3 }], ['2026-11-15,0', { use: 4 }]]);
  assert.equal(LAST_DAY, '2026-11-14');
  assert.equal(toCsv(hours, ['use']), 'date,hour,use_mw\n2025-12-31,23,3\n2026-01-01,9,2\n2026-01-01,10,2\n');
});

test('the shower, the flat day and the weekday, on numbers worked out by hand', () => {
  near(showerCents(1000), 91.66666666666667);                                       // 5.5 kW for ten minutes is 0.91667 kWh
  assert.equal(isFlat([100, 109]), true);
  assert.equal(isFlat([100, 111]), false);
  assert.deepEqual([weekday(DAY), weekday(SUNDAY)], [2, 0]);
});

test('prices: the southeast only, both ways CCEE writes the file, hours in their place', () => {
  const head = ['MES_REFERENCIA', 'SUBMERCADO', 'PERIODO_COMERCIALIZACAO', 'DIA', 'HORA', 'PLD_HORA'];
  const plain = [head.join(';'), '202601;SUDESTE;2;1;1;70.5', '202601;NORTE;1;1;0;9', '202601;SUDESTE;1;1;0;60'].join('\n');
  const quoted = [head, ['202112', 'SUDESTE', '1', '31', '0', '50']].map((r) => r.map((c) => `"${c}"`).join(';')).join('\r\n');
  const days = readPrices([plain, quoted]);
  assert.deepEqual([...days.keys()], ['2021-12-31', '2026-01-01']);
  assert.deepEqual(days.get('2026-01-01').slice(0, 3), [60, 70.5, null]);
});

test('the sunny-day test compares the sunnier half of a month’s working days with the rest', () => {
  const prices = new Map(), hours = new Map();
  for (let d = 1; d <= 14; d += 1) {
    const date = `2026-02-${String(d).padStart(2, '0')}`, sunny = d % 2 === 0;
    prices.set(date, Array.from({ length: 24 }, (_, h) => (h >= 18 && h < 21 ? (sunny ? 300 : 100) : 50)));
    hours.set(date, { sun_mw: Array.from({ length: 24 }, (_, h) => (h >= 9 && h < 15 ? (sunny ? 9 : 1) : 0)) });
  }
  assert.deepEqual(sunnyDays(prices, hours), [{ month: '2026-02', days: 10, sunny: 250, cloudy: 50 }], 'February 2026 starts on a Sunday, so ten working days');
});

test('saved files: every hour of every day is there, and every source has its address, date and checksum', () => {
  const hours = readHours(read('hours.csv')), lost = readHours(read('thrown-away-2026.csv'));
  for (const [days, n] of [[hours, 2144], [lost, 318]]) {
    assert.equal(days.size, n);
    for (const [date, cols] of days) for (const v of Object.values(cols)) assert.ok(v.length === 24 && v.every((x) => Number.isFinite(x) && x >= 0), date);
  }
  const s = JSON.parse(read('sources.json'));
  assert.equal(FILES.length, YEARS.length + 2 * 11);
  assert.deepEqual(s.files.map((f) => f.url), FILES.map((f) => f.url));
  for (const f of s.files) assert.ok(f.bytes > 1e5 && /^[0-9a-f]{64}$/.test(f.sha256) && /^\d{4}-\d{2}-\d{2}$/.test(f.changed), f.url);
  assert.equal(s.lastDay, LAST_DAY);
});

test('saved results: rerunning the analysis on the saved hours reproduces results.json and story.json', () => {
  const { results, story } = analyse(...load());
  assert.deepEqual(results, JSON.parse(read('results.json')));
  assert.ok(JSON.stringify(story) === JSON.stringify(JSON.parse(read('story.json'))), 'story.json is not what analyse.mjs writes: run node pipelines/power-by-hour/analyse.mjs');
  assert.equal(story.rows.length, results.tuesdays);
  assert.ok(story.rows.every(([date, prices, sun]) => weekday(date) === 2 && prices.length === 24 && sun.length === 24));
});

test('a missing hour stops the analysis: a gap is never read as zero', () => {
  const [prices, hours, lost, sources] = load();
  const gap = new Map(hours);
  gap.set(DAY, { ...hours.get(DAY), sun_mw: hours.get(DAY).sun_mw.map((v, h) => (h === 12 ? null : v)) });
  assert.throws(() => analyse(prices, gap, lost, sources), new RegExp(`${DAY}: an hour of use and sun is missing`));
  const short = new Map(lost);
  short.delete(SUNDAY);
  assert.throws(() => analyse(prices, hours, short, sources), new RegExp(`${SUNDAY}: an hour of power thrown away is missing`));
});
