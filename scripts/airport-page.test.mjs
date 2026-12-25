// Tests for the airport Lab page and its helpers: src/lib/airport/{summary,log,regions,highlight}.mjs.
// Every figure the page shows comes from a run record, so these tests pin the sentences and numbers
// to the saved runs in data/airport-contract/results.json. The picture's are in scripts/pictures.test.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

import {
  fmtInt, fmtDate, fmtBytes, fmtMs, fmtShare, fmtTolerance, checkState, counts, rowsChecked, groupByTable,
  latest, lastPass, freshnessBadge, causes, followers, headline, causeSentence, STALE_AFTER_DAYS,
} from '../src/lib/airport/summary.mjs';
import { LOG_HEAD, LOG_RUNS, logAge, logHtml, logRows } from '../src/lib/airport/log.mjs';
import { regions, dedent } from '../src/lib/airport/regions.mjs';
import { tokens } from '../src/lib/airport/highlight.mjs';
import { readsById } from '../pipelines/airport-contract/contract.mjs';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const saved = JSON.parse(read('data/airport-contract/results.json'));
const page = read('src/content/lab/airport-data-contract.md');
const real = latest(saved, false);
const rehearsal = latest(saved, true);
const reads = readsById();
const DAY = 86400000;

test('the saved file has a real run and a rehearsal to show', () => {
  assert.ok(real && !real.deliberate);
  assert.ok(rehearsal && rehearsal.deliberate);
});

test('formats numbers, dates, sizes and shares the way the page prints them', () => {
  assert.equal(fmtInt(134932), '134,932');
  assert.equal(fmtDate('2026-10-29T08:15:50.497Z'), '29 Oct 2026');
  assert.equal(fmtBytes(12_400_000), '12.4 MB');
  assert.equal(fmtBytes(6387), '6 KB');
  assert.equal(fmtMs(1460), '1.5 s');
  assert.equal(fmtMs(87), '87 ms');
  assert.equal(fmtShare(6, 48382), '0.012%');
  assert.equal(fmtShare(86301, 86301), '100%');
  assert.equal(fmtShare(0, 100), '0%');
  assert.equal(fmtTolerance(0.001), '0.1%');
  assert.equal(fmtTolerance(0), 'none');
});

test('counts the latest real run: every row, every rule, one tolerated', () => {
  const n = counts(real);
  assert.equal(n.rules, real.checks.length);
  assert.equal(n.pass + n.tolerated + n.fail, n.rules);
  assert.equal(n.tableRules + n.rowRules, n.rules);
  assert.equal(rowsChecked(real), real.rows.airports + real.rows.runways + real.rows.countries);
  assert.equal(groupByTable(real).reduce((s, g) => s + g.checks.length, 0), n.rules);
});

test('a rule with bad rows under its tolerance is tolerated, not failed', () => {
  assert.equal(checkState({ passed: true, failed: 0 }), 'pass');
  assert.equal(checkState({ passed: true, failed: 6 }), 'tolerated');
  assert.equal(checkState({ passed: false, failed: 6 }), 'fail');
});

test('the headline for a passing run names the tolerated rows', () => {
  const t = real.checks.filter((c) => checkState(c) === 'tolerated');
  const sentence = headline(real, reads);
  if (t.length) assert.match(sentence, new RegExp(`^${fmtInt(t[0].failed)} rows? in ${t[0].table} broke one rule`));
  else assert.match(sentence, /^Every rule passed on all [\d,]+ rows\.$/);
});

test('the rehearsal fails for one cause: the renamed column, with the rules that read it under it', () => {
  const list = causes(rehearsal, reads);
  assert.equal(list.length, 1);
  assert.equal(list[0].kind, 'columns');
  assert.deepEqual(list[0].columns, ['iso_country']);
  assert.deepEqual([...list[0].follow].sort(), ['airports.country_known', 'airports.region_matches_country']);
  assert.equal(causeSentence(list[0]), 'The airports file has no iso_country column. 2 more rules failed because they read it.');
  assert.equal(headline(rehearsal, reads), causeSentence(list[0]));
  assert.deepEqual(Object.keys(followers(rehearsal, reads)).sort(), ['airports.country_known', 'airports.region_matches_country']);
});

test('without the column map, each failed rule is its own cause', () => {
  assert.equal(causes(rehearsal, {}).length, 3);
});

test('a stale upstream file is a cause of its own', () => {
  const stale = { ...real, status: 'fail', freshness: { ...real.freshness, ageDays: 30, ok: false } };
  const list = causes(stale, reads);
  assert.equal(list.at(-1).kind, 'stale');
  assert.match(causeSentence(list.at(-1)), /30 days before the run\. The contract allows 7\./);
});

test('the freshness badge turns stale after the allowed days, counting from the last real pass', () => {
  const pass = lastPass(saved);
  const at = (days) => Date.parse(pass.runDate) + days * DAY;
  assert.equal(freshnessBadge(saved, at(0)).state, 'fresh');
  assert.equal(freshnessBadge(saved, at(STALE_AFTER_DAYS + 0.5)).state, 'fresh');
  assert.equal(freshnessBadge(saved, at(STALE_AFTER_DAYS + 1)).state, 'stale');
  assert.equal(freshnessBadge({ runs: [rehearsal] }, at(0)).state, 'none');
});

test('regions read marked lines with their line numbers, without the markers, and dedented', () => {
  const src = [
    'const a = 1;',
    '  // #region outer',
    '  const b = 2;',
    '    // #region inner',
    '    const c = 3;',
    '    // #endregion',
    '  // #endregion',
  ].join('\n');
  const r = regions(src);
  assert.deepEqual(r.inner, { code: 'const c = 3;', from: 5, to: 5 });
  assert.deepEqual(r.outer, { code: 'const b = 2;\n  const c = 3;', from: 3, to: 5 });
  assert.equal(dedent(['    x', '', '      y']), 'x\n\n  y');
});

test('every region the page shows exists in the pipeline files', () => {
  const wanted = {
    'load.mjs': ['source', 'request', 'parse'],
    'csv.mjs': ['scan'],
    'contract.mjs': ['max-age', 'freshness', 'rule-helper', 'rule-columns', 'rule-country', 'rule-region', 'rule-runway', 'tolerance'],
    'record.mjs': ['gate'],
    'run.mjs': ['record', 'exit'],
  };
  for (const [file, names] of Object.entries(wanted)) {
    const r = regions(readFileSync(new URL(`../pipelines/airport-contract/${file}`, import.meta.url), 'utf8'));
    for (const name of names) assert.ok(r[name]?.code, `${file} #region ${name}`);
  }
});

test('the highlighter keeps every character and tells a regex from a division', () => {
  const code = "const int = /^-?\\d+$/; // whole numbers\nconst half = a / 2 + 'x';";
  const t = tokens(code);
  assert.equal(t.map((x) => x.s).join(''), code);
  assert.deepEqual(t.filter((x) => x.t !== 'plain').map((x) => `${x.t}:${x.s}`), [
    'keyword:const', 'regex:/^-?\\d+$/', 'comment:// whole numbers', 'keyword:const', 'number:2', "string:'x'",
  ]);
});

test('a rule with too many bad rows is described in plain words', () => {
  const c = { kind: 'rows', table: 'airports', says: 'latitude is -90 to 90 and longitude is -180 to 180', failed: 200, checked: 86301 };
  assert.equal(causeSentence(c), '200 of 86,301 rows in airports break the rule “latitude is -90 to 90 and longitude is -180 to 180”.');
});

// ---------- the log, and the figures in the page's own words ----------

const reals = saved.runs.filter((r) => !r.deliberate);
const zeros = (r) => r.checks.find((c) => c.id === 'runways.length_positive').failed;

test('the log: the last real runs, newest first, with the runways each one found at zero feet', () => {
  const rows = logRows(saved);
  assert.equal(rows.length, LOG_RUNS);
  assert.deepEqual(rows[0], [fmtDate(real.runDate), fmtInt(real.rows.runways), String(zeros(real)), 'Passed']);
  assert.deepEqual(rows.map((r) => r[0]), reals.slice(-LOG_RUNS).reverse().map((r) => fmtDate(r.runDate)));
  assert.equal(logRows({ runs: [...saved.runs, rehearsal] })[0][0], rows[0][0], 'a rehearsal is not in the log');
  assert.equal(logRows({ runs: [{ ...real, status: 'fail' }] })[0][3], 'Failed');
  const html = logHtml(saved);
  assert.equal(html.split('<tr>').length - 1, LOG_RUNS + 1);
  for (const cell of [...LOG_HEAD, ...rows.flat()]) assert.ok(html.includes(`>${cell}</t`), cell);
  // How old the last pass is changes by the day, so the page leaves the line empty and the browser writes it.
  assert.match(html, /<p class="run-log-age" hidden><\/p>/);
  assert.throws(() => logHtml({ runs: [rehearsal] }), /no pass to show/);
});

test('the line on age counts days on the calendar and says when a check is overdue', () => {
  const one = { runs: [{ ...real, runDate: '2026-12-21T19:03:00.000Z' }] };
  const at = (iso) => logAge(one, Date.parse(iso));
  assert.equal(at('2026-12-21T22:00:00Z'), 'Last passed today.');
  assert.equal(at('2026-12-22T00:10:00Z'), 'Last passed yesterday.');
  assert.equal(at('2026-12-25T09:00:00Z'), 'Last passed 4 days ago.');
  assert.equal(at('2027-01-01T09:00:00Z'), 'Last passed 11 days ago. A check is overdue.');
  assert.equal(logAge({ runs: [rehearsal] }, Date.now()), 'No run has passed yet.');
});

test('the page’s words are the saved runs’: how many, when, and six runways at zero in every one', () => {
  assert.equal(read('public/data/airport-contract/results.json'), read('data/airport-contract/results.json'));
  const WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve'];
  assert.ok(reals.every((r) => r.status === 'pass' && zeros(r) === 6), 'every real run passed and found six');
  const day = (r) => fmtDate(r.runDate).replace(/ \d{4}$/, '').replace('Oct', 'October').replace('Dec', 'December');
  assert.ok(page.includes(`**${WORDS[reals.length]} real runs, ${day(reals[0])} to ${day(real)} 2026: all passed.**`));
  assert.ok(page.includes(`Every Monday, by itself. ${WORDS[reals.length]} real runs since ${day(reals[0])}, all passed`));
  assert.ok(page.includes(`On the first run that was 6 of ${fmtInt(reals[0].rows.runways)}, and on ${day(real)} 6 of ${fmtInt(real.rows.runways)}, both ${fmtShare(6, real.rows.runways)}`));
  assert.equal(fmtShare(6, reals[0].rows.runways), fmtShare(6, real.rows.runways));
  assert.ok(page.includes(`value: "6 of ${fmtInt(real.rows.runways)}"`));
  assert.ok(page.includes(`${fmtInt(real.rows.airports)} airports and ${fmtInt(real.rows.runways)} runways in ${fmtInt(real.rows.countries)} countries`));
  assert.ok(page.includes(`OurAirports keeps a free public list of runways, ${fmtInt(real.rows.runways)} of them at the last count, and six have a length of zero.`));
  const mondays = reals.filter((r) => new Date(r.runDate).getUTCDay() === 1);
  assert.ok(page.includes(`${WORDS[mondays.length]} Mondays, and two runs on the first day.`));
  assert.equal(reals.length - mondays.length, 2);
  // GitHub starts the job when it has room: the earliest and the latest start so far.
  const starts = mondays.map((r) => r.runDate.slice(11, 16)).sort();
  assert.ok(page.includes(`between ${starts[0]} and ${starts.at(-1)} UTC`));
  // Six rules on whole files, thirteen on rows, and the tolerances as written.
  const n = counts(real);
  assert.deepEqual([n.rules, n.tableRules, n.rowRules], [19, 6, 13]);
  const tolerances = real.checks.filter((c) => c.level === 'row').map((c) => c.tolerance);
  assert.deepEqual([tolerances.filter((x) => x === 0).length, tolerances.filter((x) => x === 0.001).length], [11, 2]);
  assert.ok(page.includes('none for eleven rules, 0.1% for two'));
});

test('the replay fills the log again when the weekly branch has newer runs', () => {
  const replay = read('src/lib/airport/replay.mjs');
  assert.match(replay, /\[data-airport-log\]/);
  assert.match(replay, /logRows\(/);
  assert.match(replay, /logAge\(/);
  assert.match(page, /^### It checks again every Monday\n\n<div data-lab-chart="airport-log"><\/div>$/m);
});

test('the picture comes from its own day, and the page says which', () => {
  const list = JSON.parse(read('data/airport-contract/runway-lengths.json'));
  const day = new Date(`${list.listed}T00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' });
  const sentence = /\*\*The picture\.\*\* (.+)/.exec(page)[1];
  assert.ok(page.includes(`One line for every ${list.every} runways, to one scale. OurAirports, ${day} ${list.listed.slice(0, 4)}`));
  assert.ok(sentence.includes(`the list of ${day}`) && sentence.includes(`${fmtInt(list.runways)} in all`));
  assert.ok(sentence.includes(`The ${fmtInt(list.runways - list.unknown - list.zero)} with a length`) && sentence.includes(`${list.unknown} have no length`));
  assert.equal(list.runways - real.rows.runways, 4);
  assert.ok(sentence.includes('four runways longer than the one checked on the 21st') && real.runDate.startsWith('2026-12-21'));
});

test('the page counts its own tests', () => {
  const count = (p) => (read(p).match(/^test\(/gm) ?? []).length;
  const pipeline = readdirSync(new URL('../pipelines/airport-contract/', import.meta.url)).filter((f) => f.endsWith('.test.mjs')).reduce((n, f) => n + count(`pipelines/airport-contract/${f}`), 0);
  const own = count('scripts/airport-page.test.mjs');
  assert.ok(page.includes(`**Tests.** ${pipeline + own} tests: ${pipeline} for the pipeline, the breaks and the runway lengths, ${own} for the figures and sentences on this page, pinned to the saved runs.`), `${pipeline} and ${own}`);
});
