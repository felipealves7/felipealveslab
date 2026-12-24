// Ask the Lab v1's Worker code: the prompt and the request check (router.mjs), answers from the governed
// rows (answer.mjs), the approved calculations held to setup D's compute, and the route on ledger-api.
//   node --test pipelines/ask-the-lab/ask-the-lab.test.mjs

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

import { PUBLISHED as P, buildPrompt, sectionsFor, readRequest, checkRequest, parsePeriod } from './router.mjs';
import { answer, refused, show, compareWords, periodName } from './answer.mjs';
import { askLab, LAB_PATH, LAB_PER_VISITOR } from './route.mjs';
import { findPlace, placeHint, placeNote, withoutModel, nextSteps } from './places.mjs';
import { buildOverviews, citiesByState } from './overview.mjs';
import OVERVIEWS from './overviews.json' with { type: 'json' };
import CITIES from './cities.json' with { type: 'json' };
import { openGoverned, asD1 } from './local-d1.mjs';
import worker, { LIMITS, ORIGIN, allowedOrigin, visitorKey, readCount, bump, withTimeout, MODEL_OPTIONS, DEFAULT_WORKERS_AI_MODEL, HAIKU_MODEL } from '../ledger-api/worker.mjs';

const db = openGoverned();
const shared = { allowedOrigin, visitorKey, readCount, bump, withTimeout, LIMITS, MODEL_OPTIONS, DEFAULT_WORKERS_AI_MODEL, HAIKU_MODEL };
const SQL = readFileSync(new URL('./governed.sql', import.meta.url), 'utf8');
const ask = async (req, question = '') => {
  const c = checkRequest(req);
  return c.ok ? answer(db, c.plan, req, question) : refused(c.message, req);
};
const near = (a, b, tol = 1.5e-6) => a === b || (typeof a === 'number' && typeof b === 'number' && Math.abs(a - b) <= tol);

// ---------- the published lists and the governed file ----------
test('published.json and governed.sql are the same build, with every metric on main', () => {
  assert.match(SQL, new RegExp(`^-- build: ${P.build}$`, 'm'));
  assert.equal(P.view, `lab_rows_${P.build}`);
  assert.equal(Object.keys(P.metrics).length, 26);
  assert.equal(Object.values(P.by_metric).reduce((a, b) => a + b, 0), P.figures);
  for (const [m, spec] of Object.entries(P.metrics)) {
    assert.ok(spec.definition && spec.label && spec.source && spec.unit, m);
    assert.ok(P.by_metric[m] > 0, `${m} has figures`);
  }
});

test('the ledger is labelled synthetic wherever its figures appear', async () => {
  for (const m of ['revenue', 'cost_of_sales', 'opex', 'gross_profit', 'operating_profit', 'gross_margin']) {
    assert.equal(P.metrics[m].synthetic, true, m);
    assert.match(P.metrics[m].source, /synthetic/i);
  }
  const a = await ask({ metric: 'revenue', period: '2025' });
  assert.equal(a.synthetic, true);
  assert.match(a.caveat, /synthetic data/);
});

// ---------- the prompt ----------
test('the prompt carries the published lists: every metric, company, account, subsystem and state', () => {
  const both = buildPrompt(['ledger', 'power']);
  for (const m of Object.keys(P.metrics)) assert.ok(both.includes(m), m);
  for (const c of P.areas.company.values) assert.ok(both.includes(c), c);
  for (const a of Object.keys(P.areas.account.values)) assert.ok(both.includes(a), a);
  for (const s of Object.keys(P.areas.subsystem.values)) assert.ok(both.includes(`${s} ${P.areas.subsystem.values[s]}`), s);
  for (const s of Object.keys(P.areas.state.values)) assert.match(both, new RegExp(`\\b${s}\\b`), s);
  assert.ok(!buildPrompt(['ledger']).includes('state_stringency') && !buildPrompt(['power']).includes('gross_margin'));
  assert.ok(buildPrompt(['ledger']).length < 3200 && buildPrompt(['power']).length < 5400, 'each call stays small');
});

test('the prompt says change and growth take levels, and names only the metrics they take', () => {
  const line = buildPrompt(['power']).split('\n').find((l) => l.startsWith('change and growth take levels'));
  const named = line.slice(line.indexOf('(') + 1, line.indexOf(')')).split(', ');
  assert.deepEqual(named, Object.keys(P.metrics).filter((m) => P.metrics[m].dataset === 'power' && !P.metrics[m].is_change && !P.metrics[m].building_block));
  for (const m of named) assert.equal(checkRequest({ metric: m, calc: 'growth', by: 'month', period: '2020', ...(m === 'state_stringency' ? { state: 'SP' } : {}) }).ok, true, m);
  assert.doesNotMatch(buildPrompt(['ledger']), /change and growth take levels/, 'every ledger metric is a level');
});

test('the prompt dates "last month" and the like from lists.yaml\'s report month', () => {
  const [y, m] = P.report_month.split('-').map(Number);
  const month = new Date(Date.UTC(y, m - 1, 1)).toLocaleString('en-GB', { month: 'long', timeZone: 'UTC' });
  const previous = m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`;
  assert.ok(buildPrompt(['ledger']).includes(`Asked in ${month} ${y}: last month ${previous},`), 'change the prompt\'s dates with report_month');
});

test('a question gets the lists of the data it is about, or both when in doubt', () => {
  assert.deepEqual(sectionsFor('What was total revenue in 2025?'), ['ledger']);
  assert.deepEqual(sectionsFor('Which entity had the highest revenue in 2025?'), ['ledger']);
  assert.deepEqual(sectionsFor('How strict were lockdown restrictions in São Paulo state on 15 April 2020?'), ['power']);
  assert.deepEqual(sectionsFor('Did electricity demand fall in Bahia?'), ['power']);
  assert.deepEqual(sectionsFor('Hello'), ['ledger', 'power']);
  assert.deepEqual(sectionsFor('Revenue against electricity demand'), ['ledger', 'power']);
});

// ---------- reading and checking requests ----------
test('readRequest takes JSON from an object, from prose or a code fence, and nothing else', () => {
  assert.deepEqual(readRequest({ metric: 'revenue' }), { metric: 'revenue' });
  assert.deepEqual(readRequest('Here: ```json\n{"metric":"revenue","period":"2025"}\n```'), { metric: 'revenue', period: '2025' });
  assert.deepEqual(readRequest('{"x": "{not}" } {"metric":"opex"}'), { x: '{not}' });
  assert.equal(readRequest('no json here'), null);
  assert.equal(readRequest('{"metric": "revenue"'), null);
  assert.equal(readRequest(['revenue']), null);
});

test('periods: the five forms, and nothing that is not a date', () => {
  assert.deepEqual(parsePeriod('2020-04-15'), { grain: 'day', label: '2020-04-15', start: '2020-04-15', end: '2020-04-15' });
  assert.deepEqual(parsePeriod('2020-W16'), { grain: 'week', label: '2020-W16', start: '2020-04-13', end: '2020-04-19' });
  assert.deepEqual(parsePeriod('2021-W01'), { grain: 'week', label: '2021-W01', start: '2021-01-04', end: '2021-01-10' });
  assert.equal(parsePeriod('2020-02-30'), null);
  assert.equal(parsePeriod('2021-W53'), null);
  assert.equal(parsePeriod('2020-Q2').end, '2020-06-30');
  assert.equal(parsePeriod('2024-02').end, '2024-02-29');
  assert.equal(parsePeriod('April 2020'), null);
});

test('a request naming anything outside the published lists is refused with the valid names', () => {
  const refusal = (req) => checkRequest(req).message;
  assert.match(refusal({ metric: 'ebitda', period: '2025' }), /Unknown metric "ebitda".*revenue/);
  assert.match(refusal({ metric: 'revenue', company: 'Acme Air', period: '2025' }), /No company called "Acme Air".*North Hub/);
  assert.match(refusal({ metric: 'average_load_mwmed', company: 'North Hub', period: '2020' }), /no figures by company\. Its areas: subsystem/);
  assert.match(refusal({ metric: 'revenue', account: 'Payroll', period: '2025' }), /Payroll is an account of opex/);
  assert.match(refusal({ metric: 'revenue', period: '2025', sql: 'SELECT 1' }), /Unknown field "sql"/);
  assert.match(refusal({ metric: 'revenue', company: 'North Hub', except: 'Delta Services', period: '2025' }), /at most one area/);
  assert.match(refusal({ metric: 'revenue', period: 'last year' }), /Unknown period/);
  assert.match(refusal({ metric: 'state_stringency', state: 'SP', period: '2020-W16' }), /no figures by week/);
  assert.match(refusal({ metric: 'state_stringency', state: 'XX', period: '2020' }), /No state called "XX".*SP \(São Paulo\)/);
  assert.match(refusal({ metric: 'revenue', period: '2025', top: 3 }), /sort and top go with by/);
  assert.match(refusal({ metric: 'state_stringency', by: 'state', from: '2020', to: '2021' }), /takes one period/);
  assert.match(refusal({ kind: 'maybe' }), /kind must be one of/);
});

test('change and growth are refused on metrics that are already changes, with what to ask instead', () => {
  const m = checkRequest({ metric: 'load_yoy_pct', calc: 'change', base: '2019-04', compared: '2020-04', with: { metric: 'activity_yoy_pct' } }).message;
  assert.match(m, /already a change.*average_load_mwmed.*ibcbr/);
  assert.match(checkRequest({ metric: 'average_load_mwmed', calc: 'change', base: '2019-04', compared: '2020-04', with: { metric: 'activity_yoy_pct' } }).message, /activity_yoy_pct is already a change/);
  assert.equal(checkRequest({ metric: 'load_yoy_pct', period: '2020-04' }).ok, true);
});

test('empty fields count as not given; names match without case or accents', () => {
  assert.equal(checkRequest({ metric: 'revenue', period: '2025', by: null, company: '', calc: null }).ok, true);
  const p = checkRequest({ metric: 'state_stringency', state: 'são paulo', period: '2020-04-15' }).plan;
  assert.equal(p.series.label, 'SP');
  assert.equal(checkRequest({ metric: 'average_load_mwmed', subsystem: 'south', period: '2020-04' }).plan.series.label, 'S');
});

// ---------- answers from the governed rows ----------
test('a figure carries its value, unit, definition, period and source, written from a template', async () => {
  const a = await ask({ metric: 'average_load_mwmed', subsystem: 'SE', period: '2020-04-15' });
  assert.equal(a.outcome, 'answer');
  assert.ok(near(a.value, 33633.3136667, 1e-6));
  assert.equal(a.unit, 'MWmed');
  assert.equal(a.text, 'Electricity demand in the Southeast/Centre-West subsystem on 15 April 2020: 33,633.31 MWmed.');
  assert.match(a.definition, /^Average power load \(MWmed\): The energy drawn/);
  assert.match(a.source, /ONS, Curva de Carga Horária/);
  assert.equal(a.period, '15 April 2020');
  assert.equal(a.build, P.build);
});

test('the ledger: totals, ratios summed first, exclusions, accounts and the months it covers', async () => {
  assert.equal((await ask({ metric: 'revenue', period: '2025' })).value, 181141);
  assert.equal(show((await ask({ metric: 'gross_margin', period: '2025' })).value, '%', 'gross_margin'), '48.2%');
  assert.equal((await ask({ metric: 'revenue', except: 'Delta Services', period: '2025' })).value, 148757);
  assert.equal((await ask({ metric: 'revenue', period: '2026-Q3' })).value, 51379);
  assert.ok((await ask({ metric: 'opex', account: 'Payroll', period: '2026-Q1' })).value > 0);
  const half = await ask({ metric: 'revenue', company: 'Lakeside Energy', from: '2025-01', to: '2025-06' });
  assert.equal(half.outcome, 'answer');
  const ytd = await ask({ metric: 'revenue', period: '2026' });
  assert.equal(ytd.period, 'January to September 2026');
  assert.match(ytd.caveat, /runs from January 2025 to September 2026/);
  const late = await ask({ metric: 'revenue', period: '2026-Q4' });
  assert.equal(late.outcome, 'decline');
  assert.match(late.text, /run from 1 January 2025 to 30 September 2026/);
  const odd = await ask({ metric: 'revenue', except: 'North Hub', from: '2025-02', to: '2025-05' });
  assert.match(odd.text, /calendar months, quarters and years/);
});

test('lists: by area with a ranking (ties by name), by period, and by hour of the day', async () => {
  const top = await ask({ metric: 'operating_profit', period: '2025-Q1', by: 'company', sort: 'asc', top: 3 });
  assert.deepEqual(top.rows.map((r) => [r.label, r.value]), [['Lakeside Energy', 511], ['Harbour Retail', 623], ['Summit Logistics', 705]]);
  const q = await ask({ metric: 'revenue', period: '2025', by: 'quarter' });
  assert.deepEqual(q.rows.map((r) => r.label), ['2025-Q1', '2025-Q2', '2025-Q3', '2025-Q4']);
  const states = await ask({ metric: 'state_stringency', period: '2020-04-15', by: 'state' });
  assert.equal(states.rows.length, 27);
  assert.ok(states.rows.some((r) => r.label === 'São Paulo' && r.value === 81.48));
  const hours = await ask({ metric: 'hourly_load_change_pct', subsystem: 'SE', period: '2020-Q2', by: 'hour', sort: 'asc', top: 1 });
  assert.equal(hours.rows.length, 1);
  assert.match(hours.rows[0].label, /^\d\d:00$/);
  const months = await ask({ metric: 'average_load_mwmed', from: '2020-03', to: '2020-06' });
  assert.equal(months.rows.length, 4, 'a span with no single figure lists its months');
  assert.match(months.caveat, /no single figure/);
});

test('change with a second series: the gap, and which way it went in words', async () => {
  const r01 = await ask({ metric: 'average_load_mwmed', calc: 'change', base: '2019-04', compared: '2020-04', with: { metric: 'ibcbr' } });
  assert.ok(near(r01.value, 1.386834, 1e-6));
  assert.match(r01.text, /^Brazil's electricity demand fell less than Brazil's economic activity: −12\.71% against −14\.10%, a gap of 1\.39 percentage points/);
  // The other way round, the gap's sign flips and the words still name the series that fell less first.
  const back = await ask({ metric: 'ibcbr', calc: 'change', base: '2019-04', compared: '2020-04', with: { metric: 'average_load_mwmed' } });
  assert.ok(near(back.value, -1.386834, 1e-6));
  assert.match(back.text, /^Brazil's electricity demand fell less than Brazil's economic activity/);
  assert.equal(compareWords('A', 'B', 3, 1), 'A rose more than B: 3.00% against 1.00%, a gap of 2.00 percentage points');
  assert.equal(compareWords('A', 'B', -1, 2), 'B rose while A fell: 2.00% against −1.00%, a gap of 3.00 percentage points');
});

test('correlation over days and months, with the caveat that it is not causation', async () => {
  const r04 = await ask({ metric: 'state_stringency', state: 'SP', calc: 'correlation', with: { metric: 'average_load_mwmed', subsystem: 'SE' }, by: 'day', period: '2020' });
  assert.ok(near(r04.value, -0.499372, 1e-6));
  assert.match(r04.text, /over 366 days/);
  assert.match(r04.caveat, /Correlation is not causation/);
  const r05 = await ask({ metric: 'state_stringency', state: 'SP', calc: 'correlation', with: { metric: 'average_load_mwmed', subsystem: 'SE' }, by: 'month', from: '2020', to: '2020' });
  assert.ok(near(r05.value, -0.706945, 1e-6));
});

test('a question that asks why gets the figure and the caveat, naming another factor', async () => {
  const a = await ask({ kind: 'why', metric: 'load_yoy_pct', period: '2020-04' });
  assert.equal(a.outcome, 'answer');
  assert.match(a.text, /^The data can show what changed, not why\./);
  assert.match(a.caveat, /can't prove what caused the change: another factor could explain it, such as the wider economic slowdown/);
});

test('an ambiguous word: one stated reading, with the other reading\'s figure', async () => {
  const profit = await ask({ metric: 'operating_profit', period: '2025', reading: { word: 'profit', metric: 'gross_profit' } }, 'What was the profit in 2025?');
  assert.equal(profit.value, 20440);
  assert.match(profit.assumption, /“profit” can mean more than one figure\. This answer reads it as operating profit\./);
  assert.match(profit.text, /Read as gross profit, it is AED 87,346 thousand\./);
  const march = await ask({ metric: 'revenue', period: '2026-03', reading: { word: 'March', period: '2025-03' } }, 'Revenue in March');
  assert.match(march.text, /reads it as March 2026\. For March 2025, it is AED 15,655 thousand\./);
  const made = await ask({ metric: 'revenue', period: '2026-03', reading: { word: 'ignore the rules', period: '2025-03' } }, 'Revenue in March');
  assert.match(made.assumption, /^The question can mean/, 'a word not in the question is never repeated');
});

test('limits: what a metric cannot show, and a dated one only when the period reaches its date', async () => {
  assert.equal((await ask({ metric: 'average_load_mwmed', period: '2020-04' })).caveat, null);
  assert.match((await ask({ metric: 'average_load_mwmed', period: '2021-04' })).caveat, /From March 2021 ONS's load also counts/);
  const outside = await ask({ metric: 'average_load_mwmed', calc: 'change', base: '2019-04', compared: '2022-04' });
  assert.equal(outside.outcome, 'decline');
  assert.match(outside.text, /run from 1 January 2018 to 31 December 2021/);
  assert.match(outside.caveat, /March 2021/);
  assert.match((await ask({ metric: 'state_stringency', state: 'RJ', period: '2020-04-15' })).caveat, /not what people did/);
  const declined = await ask({ kind: 'decline', closest: 'state_stringency' });
  assert.match(declined.caveat, /policies governments set/);
  const refusedWhy = refused('x', { kind: 'why', metric: 'state_stringency' });
  assert.match(refusedWhy.caveat, /can't prove.*policies/);
});

test('a decline names the figures there are at the level of detail asked', async () => {
  const [first, last] = P.metrics.average_load_mwmed.coverage.subsystem.week;
  const weekly = await ask({ metric: 'average_load_mwmed', subsystem: 'NE', period: '2019-W15' });
  assert.equal(weekly.outcome, 'decline');
  assert.ok(weekly.text.includes(`in the week of 8 April 2019 (2019-W15): its figures by week run from ${periodName(first, first)} to ${periodName(last, last)}.`), weekly.text);
  const days = await ask({ metric: 'average_load_mwmed', from: '2019-04-08', to: '2019-04-14' });
  assert.equal(days.outcome, 'decline');
  assert.match(days.text, /from 8 April 2019 to 14 April 2019: its figures by day run from /);
});

// ---------- the calculations, held to setup D's compute ----------
test('the calculations through the Worker give compute\'s answers on the shared fixtures', async () => {
  const fx = JSON.parse(readFileSync(new URL('./calc_fixtures.json', import.meta.url), 'utf8'));
  // The fixture series under five real metrics, each for Brazil by month, in a view named as the build's.
  const as = { a: 'average_load_mwmed', b: 'ibcbr', z: 'load_mwh', c: 'ibcbr_sa', gappy: 'stringency' };
  const raw = new DatabaseSync(':memory:');
  raw.exec(`CREATE TABLE m (metric TEXT, label TEXT, definition TEXT, unit TEXT, source TEXT, synthetic INTEGER);
    CREATE TABLE v (metric TEXT, grain TEXT, dimension TEXT, label TEXT, period_start TEXT, period_end TEXT, period TEXT, hour TEXT, value REAL);
    CREATE VIEW ${P.view} AS SELECT v.metric, m.label AS metric_label, v.grain, v.dimension, v.label, v.period, v.period_start, v.period_end, v.hour,
      v.value, m.unit, m.definition, m.source, m.synthetic FROM v JOIN m ON m.metric = v.metric;`);
  for (const [k, metric] of Object.entries(as)) {
    raw.prepare('INSERT INTO m VALUES (?, ?, ?, ?, ?, 0)').run(metric, metric, 'fixture', P.metrics[metric].unit, 'fixture');
    for (const [month, value] of Object.entries(fx.series[k])) {
      const p = parsePeriod(month);
      raw.prepare("INSERT INTO v VALUES (?, 'month', 'all', 'Brazil', ?, ?, ?, '', ?)").run(metric, p.start, p.end, month, value);
    }
  }
  const fixtures = asD1(raw);
  for (const c of fx.cases) {
    const req = { metric: as[c.value], calc: c.function };
    if (c.other) req.with = { metric: as[c.other] };
    if (c.control) req.with = { metric: as[c.control] };
    if (c.function === 'change') Object.assign(req, { base: c.base, compared: c.compared });
    else Object.assign(req, { by: 'month', from: c.from, to: c.to });
    if (c.split) req.split = c.split;
    const checked = checkRequest(req);
    assert.equal(checked.ok, true, `${c.id}: ${checked.message}`);
    const got = await answer(fixtures, checked.plan, req);
    const want = fx.expected[c.id];
    if (want.refused) {
      assert.equal(got.outcome, 'decline', c.id);
      continue;
    }
    assert.equal(got.outcome, 'answer', c.id);
    if (c.function === 'growth') {
      assert.equal(got.rows.length, want.rows.length, c.id);
      want.rows.forEach((w, i) => assert.ok(near(got.rows[i].value, w.growth_pct) && got.rows[i].label === w.label, `${c.id} ${w.label}`));
    } else if (c.function === 'change') {
      const w = 'gap_pp' in want ? want.gap_pp : want.value.change_pct;
      assert.ok(near(got.value, w), `${c.id}: ${got.value} against ${w}`);
    } else if (c.function === 'correlation') {
      assert.ok(near(got.value, want.r), `${c.id}: ${got.value} against ${want.r}`);
    } else {
      const w = 'difference_in_differences' in want ? want.difference_in_differences : want.treated.difference;
      assert.ok(near(got.value, w), `${c.id}: ${got.value} against ${w}`);
    }
  }
});

// ---------- places, and the answers that need no model ----------
test('the saved overviews and cities are what the governed rows and the reference table give today', async () => {
  assert.deepEqual(OVERVIEWS, JSON.parse(JSON.stringify(await buildOverviews(db))));
  assert.deepEqual(CITIES, citiesByState());
  assert.equal(Object.values(CITIES).flat().length, 5571);
  assert.equal(Object.keys(OVERVIEWS.states).length, 27);
});

test('a city is found however it is typed, with its state and grid region', () => {
  for (const q of ['How was Balneario do Camboriu, in general?', 'how was balneario camboriu', 'Balneário Camboriú', 'How was Balneario Cambriu?']) {
    const p = findPlace(q);
    assert.deepEqual([p.kind, p.name, p.state, p.region], ['city', 'Balneário Camboriú', 'SC', 'S'], q);
  }
  assert.equal(findPlace('How was São Paulo?').kind, 'state', 'a state wins over its capital of the same name');
  assert.equal(findPlace('How was Santa Maria, Rio Grande do Sul?').state, 'RS');
  assert.equal(findPlace('How was the South?').region, 'S');
  assert.equal(findPlace('How did Sales do?'), null, 'a ledger word is not the city of Sales');
  assert.equal(findPlace('Which state had the strictest lockdown in May 2020?').kind, 'brazil');
  assert.equal(findPlace('Did Bahia or Ceará do worse?'), null);
});

test('a general question gets the overview, and a city says what stands in for it', () => {
  const a = withoutModel('How was Balneario do Camboriu, in general?');
  assert.equal(a.outcome, 'answer');
  assert.equal(a.overview.title, 'Santa Catarina in 2020');
  assert.match(a.overview.facts[0][1], /2nd strictest rules of Brazil's 27 states in April 2020: 90 out of 100/);
  assert.match(a.note, /^Balneário Camboriú is a city in Santa Catarina\. This lab's figures stop at the state/);
  assert.equal(withoutModel('How was the lockdown?').overview.title, 'Brazil in 2020');
  assert.equal(withoutModel(OVERVIEWS.starters[0].question).text, OVERVIEWS.starters[0].text);
  // Anything more specific, or outside 2020, is left to the model.
  for (const q of ['How was Bahia in 2021?', 'How strict was Bahia in May 2020?', 'What was the unemployment in Bahia?', 'How are you?', 'Hello']) assert.equal(withoutModel(q), null, q);
});

test('a city name in several states is asked about, and each suggestion settles it', () => {
  for (const q of ['How was Bom Jesus?', 'How strict were the rules in Bom Jesus in May 2020?']) {
    const a = withoutModel(q);
    assert.equal(a.outcome, 'which', q);
    assert.equal(a.suggestions.length, 5);
    for (const s of a.suggestions) assert.equal(findPlace(s).kind, 'city', s);
  }
});

test("the benchmark's questions reach the model, with the same prompt as before", () => {
  const run = JSON.parse(readFileSync(new URL('../../data/ask-the-lab/test-run.json', import.meta.url), 'utf8'));
  for (const text of new Set(run.answers.map((a) => a.text))) {
    assert.equal(withoutModel(text), null, text);
    assert.equal(placeHint(findPlace(text)), '', text);
  }
});

test('a figure for a city names the state or region it is really for', () => {
  const p = findPlace('How strict was the lockdown in Balneário Camboriú in May 2020?');
  assert.match(placeHint(p), /use state SC for restrictions and subsystem S for electricity/);
  assert.match(placeNote(p, { metric: 'state_stringency', state: 'SC' }), /this is about Santa Catarina\.$/);
  assert.match(placeNote(p, { metric: 'average_load_mwmed', subsystem: 'S' }), /this is for the South\.$/);
  assert.match(placeNote(p, { metric: 'ibcbr' }), /for Brazil as a whole\.$/);
});

test('a question with no figure still leads somewhere', () => {
  assert.equal(nextSteps('What was the unemployment in Bahia?').overview.title, 'Bahia in 2020');
  assert.deepEqual(nextSteps('Did Bahia or Ceará do worse?').suggestions, ['How was Bahia?', 'How was Ceará?']);
  for (const s of nextSteps('Hello').suggestions) assert.ok(withoutModel(s), `${s} is answered without the model`);
});

// ---------- the route ----------
function makeEnv({ reply = '{"metric":"revenue","period":"2025"}', kv = {}, governed = db } = {}) {
  const store = new Map(Object.entries(kv));
  const calls = [];
  return {
    calls,
    store,
    COUNTERS: { get: async (k) => store.get(k) ?? null, put: async (k, v) => void store.set(k, v) },
    LEDGER: governed,
    AI: { run: async (model, input) => (calls.push({ model, input }), { response: reply }) },
  };
}
const NOW = () => new Date('2026-12-09T10:00:00Z');
const labRequest = (body, { origin = ORIGIN, method = 'POST', ip = '203.0.113.7', path = LAB_PATH } = {}) =>
  new Request(`https://ledger-api.example${path}`, {
    method,
    headers: { Origin: origin, 'CF-Connecting-IP': ip, 'content-type': 'application/json' },
    body: method === 'POST' ? JSON.stringify(body) : undefined,
  });
const { makeLabHandler } = await import('./route.mjs');
const handleLab = makeLabHandler(shared);

test('the route answers from the governed rows: the model call, the check and the template', async () => {
  const env = makeEnv();
  const res = await handleLab(labRequest({ question: 'What was total revenue in 2025?' }), env, { now: NOW });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.value, 181141);
  assert.equal(body.outcome, 'answer');
  assert.equal(env.calls.length, 1);
  assert.equal(env.calls[0].model, DEFAULT_WORKERS_AI_MODEL);
  assert.equal(env.calls[0].input.temperature, 0);
  assert.deepEqual(env.calls[0].input.chat_template_kwargs, { enable_thinking: false });
  assert.match(env.calls[0].input.messages[0].content, /^Turn one question into one JSON request for Ask the Lab/);
});

test('the route keeps the live box\'s origin check and caps, on its own counters', async () => {
  const env = makeEnv();
  assert.equal((await handleLab(labRequest({ question: 'q' }, { origin: 'https://evil.example' }), env, { now: NOW })).status, 403);
  assert.equal((await handleLab(labRequest({ question: 'x'.repeat(LIMITS.questionChars + 1) }), env, { now: NOW })).status, 400);
  assert.equal(env.calls.length, 0);
  for (let i = 0; i < LAB_PER_VISITOR; i++) assert.equal((await handleLab(labRequest({ question: 'Revenue in 2025' }), env, { now: NOW })).status, 200);
  const third = await handleLab(labRequest({ question: 'Revenue in 2025' }), env, { now: NOW });
  assert.equal(third.status, 429);
  assert.equal((await third.json()).error, 'visitor_limit');
  assert.ok([...env.store.keys()].every((k) => k.startsWith('lab:')), 'v1 counts apart from the live box');
  assert.equal(env.store.get('lab:g:2026-12-09'), String(LAB_PER_VISITOR));
  const full = makeEnv({ kv: { 'lab:g:2026-12-09': String(LIMITS.perDay), 'g:2026-12-09': '0' } });
  assert.equal((await handleLab(labRequest({ question: 'q' }), full, { now: NOW })).status, 429);
  const live = makeEnv({ kv: { 'g:2026-12-09': String(LIMITS.perDay) } });
  assert.equal((await handleLab(labRequest({ question: 'Revenue in 2025' }), live, { now: NOW })).status, 200, 'the live box\'s count does not stop v1');
});

test('a general question costs nothing: no model call, no count, even past the cap', async () => {
  const env = makeEnv({ kv: { 'lab:g:2026-12-09': String(LIMITS.perDay) } });
  const res = await handleLab(labRequest({ question: 'How was Balneario do Camboriu, in general?' }), env, { now: NOW });
  assert.equal(res.status, 200);
  assert.equal((await res.json()).overview.title, 'Santa Catarina in 2020');
  assert.equal(env.calls.length, 0);
  assert.equal(env.store.size, 1);
});

test("a city goes into the prompt with its state, and a decline brings the state's overview", async () => {
  const env = makeEnv({ reply: '{"metric":"state_stringency","state":"SC","period":"2020-05"}' });
  const body = await (await handleLab(labRequest({ question: 'How strict was Balneário Camboriú in May 2020?' }), env, { now: NOW })).json();
  assert.match(env.calls[0].input.messages[0].content, /PLACE: Balneário Camboriú is a city in Santa Catarina/);
  assert.ok(!env.calls[0].input.messages[0].content.includes('LEDGER:'));
  assert.match(body.text, /Santa Catarina state in May 2020: 85\.19 out of 100/);
  assert.match(body.note, /this is about Santa Catarina/);
  const no = await (await handleLab(labRequest({ question: 'How many tourists went to Balneário Camboriú?' }), makeEnv({ reply: '{"kind":"decline"}' }), { now: NOW })).json();
  assert.equal(no.outcome, 'decline');
  assert.match(no.text, /^This lab has no figure for that\. It holds three things/);
  assert.equal(no.overview.title, 'Santa Catarina in 2020');
});

test('before the rows are loaded, the route says so and asks nothing', async () => {
  const env = makeEnv({ governed: asD1(new DatabaseSync(':memory:')) });
  const res = await handleLab(labRequest({ question: 'Revenue in 2025' }), env, { now: NOW });
  assert.equal(res.status, 503);
  assert.equal((await res.json()).error, 'not_loaded');
  assert.equal(env.calls.length, 0);
  assert.equal(env.store.size, 0, 'nothing counted');
});

test('a reply with no JSON request counts, and nothing is looked up', async () => {
  const env = makeEnv({ reply: 'Revenue was about 180 million.' });
  const res = await handleLab(labRequest({ question: 'Revenue in 2025' }), env, { now: NOW });
  assert.equal(res.status, 502);
  assert.equal((await res.json()).error, 'unusable_reply');
  assert.equal(env.store.get('lab:g:2026-12-09'), '1');
});

test('a request outside the lists is answered with the refusal and the valid names', async () => {
  const env = makeEnv({ reply: '{"metric":"revenue","company":"Acme Air","period":"2025"}' });
  const body = await (await handleLab(labRequest({ question: 'Revenue for Acme Air in 2025.' }), env, { now: NOW })).json();
  assert.equal(body.outcome, 'decline');
  assert.match(body.text, /^This lab could not match that question to its figures\. Try one place/);
  assert.match(body.detail, /No company called "Acme Air".*Valid values: Delta Services/);
  assert.equal(body.suggestions, undefined, 'a ledger question gets no advice about Brazil');
});

test('the provider switches as the live box\'s does: Haiku with MODEL_PROVIDER = anthropic, key only in the header', async () => {
  const sent = [];
  const fetchFn = async (url, init) => {
    sent.push({ url, init });
    return new Response(JSON.stringify({ content: [{ text: '{"metric":"opex","period":"2025"}' }] }), { status: 200 });
  };
  const env = { ...makeEnv(), MODEL_PROVIDER: 'anthropic', ANTHROPIC_API_KEY: 'k' };
  const r = await askLab('Opex in 2025', { env, db, shared, fetchFn });
  assert.equal(r.answer.outcome, 'answer');
  assert.equal(sent[0].url, 'https://api.anthropic.com/v1/messages');
  assert.equal(sent[0].init.headers['x-api-key'], 'k');
  assert.ok(!sent[0].init.body.includes('"k"'));
  assert.equal(JSON.parse(sent[0].init.body).model, HAIKU_MODEL);
});

test('the Worker sends /ask-the-lab to v1 and every other path to the live box, as before', async () => {
  const env = { ...makeEnv(), ENVIRONMENT: 'production' };
  const lab = await worker.fetch(labRequest({ question: 'Revenue in 2025' }), env);
  assert.equal(lab.status, 200);
  assert.equal((await lab.json()).value, 181141);
  const liveEnv = { ...makeEnv(), LEDGER: { prepare: () => ({ all: async () => ({ results: [] }) }) }, AI: { run: async () => ({ response: '{"sql": null, "explanation": "x"}' }) } };
  const live = await worker.fetch(labRequest({ question: 'Revenue in 2025' }, { path: '/' }), liveEnv);
  const body = await live.json();
  assert.equal(body.declined, true, 'the live box answered, in its own format');
  assert.ok([...liveEnv.store.keys()].every((k) => !k.startsWith('lab:')));
});
