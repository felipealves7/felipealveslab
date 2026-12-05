// Runs sync.gs against small stand-ins for Google's services and checks how it writes each column.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const here = (f) => fileURLToPath(new URL(f, import.meta.url));
const source = readFileSync(here('./sync.gs'), 'utf8');

function load(services = {}) {
  const context = vm.createContext({ ...services });
  vm.runInContext(`${source}\nthis.api = { FILES, columnKind, writeTab, syncFlightFiles, setUp };`, context);
  return context.api;
}

// A sheet that records what the script asks of it.
function fakeSheet(name, maxRows = 1000, maxColumns = 26) {
  const calls = [];
  const sheet = {
    name, maxRows, maxColumns, calls, frozen: 0, cleared: false,
    clear() { this.cleared = true; calls.push(['clear']); },
    getMaxRows() { return this.maxRows; },
    getMaxColumns() { return this.maxColumns; },
    insertRowsAfter(_, n) { this.maxRows += n; },
    insertColumnsAfter(_, n) { this.maxColumns += n; },
    deleteRows(_, n) { this.maxRows -= n; },
    deleteColumns(_, n) { this.maxColumns -= n; },
    getRange(row, col, rows, cols) {
      return {
        setNumberFormat(format) { calls.push(['format', row, col, rows, cols, format]); return this; },
        setValues(values) { calls.push(['values', row, col, rows, cols, values]); return this; },
      };
    },
    setFrozenRows(n) { this.frozen = n; },
    getName() { return this.name; },
    getLastRow() { return 0; },
  };
  return sheet;
}

test('the repository copy is the file the README hashes', () => {
  const readme = readFileSync(here('./README.md'), 'utf8');
  const hash = createHash('sha256').update(readFileSync(here('./sync.gs'))).digest('hex');
  assert.ok(readme.includes(hash), 'README states the SHA-256 of sync.gs');
});

test('it copies the flight-runs route file and the shutdown file that main holds', () => {
  const { FILES } = load();
  const urls = Object.fromEntries(FILES);
  assert.equal(urls.route_month, 'https://raw.githubusercontent.com/felipealves7/felipealveslab/flight-runs/latest/aviation-reliability-route-month.csv');
  assert.equal(urls.shutdown_daily, 'https://raw.githubusercontent.com/felipealves7/felipealveslab/main/data/aviation-shutdown/tableau-daily.csv');
  assert.ok(existsSync(here('../../../data/aviation-shutdown/tableau-daily.csv')));
});

test('numbers stay numbers, ISO dates become dates, and airport codes stay text', () => {
  const { columnKind } = load();
  const rows = [
    ['Flight Month', 'Origin', 'Scheduled', 'Delay', 'Mixed'],
    ['2025-01-01', 'JAN', '120', '-3.5', '12'],
    ['2025-02-01', 'DEC', '', '0', 'ABC'],
    ['2025-03-01', 'ABR', '7', '', '2025-01-01'],
  ];
  assert.deepEqual(rows[0].map((_, col) => columnKind(rows, col)), ['date', 'text', 'number', 'number', 'text']);
  assert.equal(columnKind([['A'], [''], ['']], 0), 'text', 'an empty column is text');
});

test('text columns are formatted as text before any value is written, numbers are written as numbers', () => {
  const { writeTab } = load();
  const sheet = fakeSheet('route_month', 1000, 26);
  const book = { getSheetByName: () => sheet, insertSheet: () => sheet };
  const rows = [['Flight Month', 'Origin', 'Scheduled'], ['2025-01-01', 'JAN', '120'], ['2025-02-01', 'DEC', '7']];
  writeTab(book, 'route_month', rows);
  assert.equal(sheet.maxRows, 3, 'rows trimmed to the data');
  assert.equal(sheet.maxColumns, 3, 'columns trimmed to the data');
  const kinds = sheet.calls.map((c) => c[0]);
  assert.ok(kinds.indexOf('format') < kinds.indexOf('values'), 'text format comes first');
  assert.deepEqual(sheet.calls.find((c) => c[0] === 'format'), ['format', 1, 2, 3, 1, '@']);
  const written = sheet.calls.find((c) => c[0] === 'values')[5];
  assert.deepEqual(written, [['Flight Month', 'Origin', 'Scheduled'], ['2025-01-01', 'JAN', 120], ['2025-02-01', 'DEC', 7]]);
  assert.deepEqual(sheet.calls.filter((c) => c[0] === 'format').at(-1), ['format', 2, 1, 2, 1, 'yyyy-mm-dd']);
  assert.equal(sheet.frozen, 1);
});

test('a failed download stops the copy before any tab changes', () => {
  const sheets = new Map();
  const book = {
    getSheetByName: (n) => sheets.get(n) ?? null,
    insertSheet: (n) => { const s = fakeSheet(n); sheets.set(n, s); return s; },
    getSheets: () => [...sheets.values()],
    deleteSheet: () => {},
  };
  const { syncFlightFiles } = load({
    SpreadsheetApp: { getActiveSpreadsheet: () => book },
    UrlFetchApp: { fetch: () => ({ getResponseCode: () => 404, getContentText: () => '' }) },
    Utilities: { parseCsv: () => [], formatDate: () => '' },
  });
  assert.throws(() => syncFlightFiles(), /route_month: HTTP 404/);
  assert.equal(sheets.size, 0);
});
