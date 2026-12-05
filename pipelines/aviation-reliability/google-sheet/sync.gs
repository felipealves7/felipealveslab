/**
 * @OnlyCurrentDoc
 *
 * Copies the Lab's flight files from GitHub into this spreadsheet, one tab per file,
 * for the Tableau Public workbook "BTS Flight Reliability" (kept in sync daily).
 * Run setUp() once: it adds the daily trigger and makes the first copy.
 */
const FILES = [
  ['route_month', 'https://raw.githubusercontent.com/felipealves7/felipealveslab/flight-runs/latest/aviation-reliability-route-month.csv'],
  ['shutdown_daily', 'https://raw.githubusercontent.com/felipealves7/felipealveslab/main/data/aviation-shutdown/tableau-daily.csv'],
];
const NUMBER = /^-?\d+(\.\d+)?$/;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const CHUNK_ROWS = 20000;

function setUp() {
  installDailyTrigger();
  syncFlightFiles();
}

function installDailyTrigger() {
  for (const trigger of ScriptApp.getProjectTriggers()) {
    if (trigger.getHandlerFunction() === 'syncFlightFiles') ScriptApp.deleteTrigger(trigger);
  }
  ScriptApp.newTrigger('syncFlightFiles').timeBased().everyDays(1).atHour(5).create();
}

function syncFlightFiles() {
  const book = SpreadsheetApp.getActiveSpreadsheet();
  const copied = [['Tab', 'Source', 'Data rows', 'Copied at']];
  for (const [name, url] of FILES) {
    const rows = fetchCsv(name, url);
    writeTab(book, name, rows);
    copied.push([name, url, rows.length - 1, Utilities.formatDate(new Date(), 'UTC', "yyyy-MM-dd HH:mm 'UTC'")]);
  }
  const about = book.getSheetByName('about') || book.insertSheet('about');
  about.clear();
  about.getRange(1, 1, copied.length, 4).setValues(copied);
  for (const sheet of book.getSheets()) {
    const name = sheet.getName();
    if (name !== 'about' && !FILES.some(([tab]) => tab === name) && sheet.getLastRow() === 0) book.deleteSheet(sheet);
  }
}

function fetchCsv(name, url) {
  const response = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
  if (response.getResponseCode() !== 200) throw new Error(name + ': HTTP ' + response.getResponseCode());
  const rows = Utilities.parseCsv(response.getContentText());
  if (rows.length < 2) throw new Error(name + ': no data rows');
  return rows;
}

// Numbers are written as numbers, ISO dates as dates, and every other column as plain text,
// so airport codes such as JAN or DEC are never read as months.
function writeTab(book, name, rows) {
  const width = rows[0].length;
  const kinds = rows[0].map((_, col) => columnKind(rows, col));
  const values = rows.map((row, r) => row.map((cell, col) => (r > 0 && kinds[col] === 'number' && cell !== '' ? Number(cell) : cell)));
  const sheet = book.getSheetByName(name) || book.insertSheet(name);
  sheet.clear();
  if (sheet.getMaxRows() < rows.length) sheet.insertRowsAfter(sheet.getMaxRows(), rows.length - sheet.getMaxRows());
  if (sheet.getMaxColumns() < width) sheet.insertColumnsAfter(sheet.getMaxColumns(), width - sheet.getMaxColumns());
  if (sheet.getMaxRows() > rows.length) sheet.deleteRows(rows.length + 1, sheet.getMaxRows() - rows.length);
  if (sheet.getMaxColumns() > width) sheet.deleteColumns(width + 1, sheet.getMaxColumns() - width);
  kinds.forEach((kind, col) => {
    if (kind === 'text') sheet.getRange(1, col + 1, rows.length, 1).setNumberFormat('@');
  });
  for (let start = 0; start < values.length; start += CHUNK_ROWS) {
    const chunk = values.slice(start, start + CHUNK_ROWS);
    sheet.getRange(start + 1, 1, chunk.length, width).setValues(chunk);
  }
  kinds.forEach((kind, col) => {
    if (kind === 'date') sheet.getRange(2, col + 1, rows.length - 1, 1).setNumberFormat('yyyy-mm-dd');
  });
  sheet.setFrozenRows(1);
}

function columnKind(rows, col) {
  let filled = 0;
  let numbers = 0;
  let dates = 0;
  for (let r = 1; r < rows.length; r++) {
    const cell = rows[r][col];
    if (cell === '') continue;
    filled++;
    if (NUMBER.test(cell)) numbers++;
    else if (ISO_DATE.test(cell)) dates++;
    else return 'text';
  }
  if (filled > 0 && numbers === filled) return 'number';
  if (filled > 0 && dates === filled) return 'date';
  return 'text';
}
