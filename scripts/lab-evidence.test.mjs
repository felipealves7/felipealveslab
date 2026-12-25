import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ledgerEvidence, airportEvidence, benchmarkEvidence, benchmarkScores, pldEvidence, dstEvidence } from '../src/lib/lab/evidence.mjs';

const json = (p) => JSON.parse(readFileSync(new URL(`../${p}`, import.meta.url), 'utf8'));
const bench = { scored: json('data/ask-benchmark/2026-12/run.scores.json'), rescored: json('data/ask-benchmark/2026-12/run.rescored.json') };

test('Benchmark chart reads the saved December scores, governed data first, on a scale of 120', () => {
  const e = benchmarkEvidence(bench);
  assert.deepEqual(e.bars.map((b) => [b.key, b.value]), ['D', 'C', 'B', 'A'].map((k) => [k, bench.scored.setups[k].right]));
  assert.equal(e.scaleMax, bench.scored.setups.D.answers);
  assert.match(e.summary, new RegExp(['D', 'C', 'B', 'A'].map((k) => `${k} ${bench.rescored.setups[k].right}`).join(', ')));
  assert.match(e.subtitle, /4 December 2026/);
});
test('Benchmark scores refuse files that were not marked on the same answers or model', () => {
  const short = structuredClone(bench);
  short.rescored.setups.B.answers = 60;
  assert.throws(() => benchmarkScores(short), /same answers/);
  const other = structuredClone(bench);
  other.scored.header.model = 'another-model';
  assert.throws(() => benchmarkScores(other), /Unexpected benchmark/);
});

const savedLedger = {
  synthetic: true, translator: 'keyword rules (not an LLM)',
  summary: { total: 4, correct_answer: 1, correct_refusal: 1, wrong_answer: 1, wrongly_refused: 1 },
  questions: [{}, {}, {}, {}],
};
const savedAirport = {
  synthetic: false, runs: [
    { deliberate: false, status: 'pass', runDate: '2026-10-29T08:15:50.497Z', rows: { airports: 100, runways: 20, countries: 4 }, checks: [{ id: 'a', says: 'a ok', passed: true, failed: 0 }, { id: 'b', says: 'b tolerated', passed: true, failed: 1 }] },
    { deliberate: true, status: 'fail', runDate: '2026-10-29T08:15:59.111Z', rows: { airports: 100, runways: 20, countries: 4 }, checks: [{ id: 'c', says: 'c bad', passed: false, failed: 100 }] },
  ],
};

test('Ledger chart measures saved rule translator outcomes, not a model score', () => {
  const result = ledgerEvidence(savedLedger);
  assert.equal(result.bars.reduce((sum, bar) => sum + bar.value, 0), 4);
  assert.match(result.summary, /not a model-accuracy score/);
  assert.deepEqual(result.bars.map((b) => b.percent), [25, 25, 25, 25]);
});
test('Ledger totals must reconcile', () => {
  assert.throws(() => ledgerEvidence({ ...savedLedger, summary: { ...savedLedger.summary, total: 5 } }), /do not match/);
});
test('Airport check strip excludes deliberate rehearsals and classifies each check', () => {
  const result = airportEvidence(savedAirport);
  assert.deepEqual(result.cells.map((c) => c.status), ['pass', 'tolerated']);
  assert.deepEqual(result.tally, { pass: 1, tolerated: 1, fail: 0 });
  assert.equal(result.rows.find((r) => r.key === 'airports').value, 100);
  assert.match(result.summary, /2 checks: 1 passed, 1 within a documented tolerance, 0 failed/);
});
test('Airport marks a failing check as fail', () => {
  const run = { ...savedAirport.runs[0], status: 'fail', checks: [{ id: 'x', says: 'x', passed: false, failed: 3 }] };
  assert.deepEqual(airportEvidence({ ...savedAirport, runs: [run] }).tally, { pass: 0, tolerated: 0, fail: 1 });
});
test('Singular wording is correct', () => {
  const one = { ...savedLedger, summary: { total: 1, correct_answer: 1, correct_refusal: 0, wrong_answer: 0, wrongly_refused: 0 }, questions: [{}] };
  assert.match(ledgerEvidence(one).summary, /1 correct outcome;/);
  const run = { ...savedAirport.runs[0], checks: [{ id: 'x', says: 'x', passed: true, failed: 0 }] };
  assert.match(airportEvidence({ ...savedAirport, runs: [run] }).summary, /1 check:/);
});
test('Airport requires non-rehearsal run', () => {
  assert.throws(() => airportEvidence({ ...savedAirport, runs: [savedAirport.runs[1]] }), /No saved non-rehearsal/);
});

test('Aviation chart: one diverging bar per measure, cancellations the largest', async () => {
  const { readFileSync } = await import('node:fs');
  const { aviationEvidence } = await import('../src/lib/lab/evidence.mjs');
  const csv = readFileSync(new URL('../data/aviation-reliability/mart_month.csv', import.meta.url), 'utf8');
  const e = aviationEvidence(csv);
  assert.equal(e.diverging, true);
  assert.equal(e.bars.length, 5);
  assert.equal(e.bars.find((b) => b.key === 'cancellation_rate').percent, 100);
  assert.match(e.subtitle, /11,730,351 US flights, 2025-01 to 2026-08/);
  assert.match(e.summary, /^Cancellations \+39\.8%, while the average arrival delay moved −0\.1%/);
});

test('the PLD evidence summary charts the saved SUDESTE yearly means', () => {
  const r = json('data/ccee-pld/results.json');
  const e = pldEvidence(r);
  const saved = r.summary.yearly.filter((y) => y.submarket === 'SUDESTE').sort((a, b) => a.year - b.year);
  assert.deepEqual(e.bars.map((b) => b.value), saved.map((y) => y.mean));
  assert.equal(Math.max(...e.bars.map((b) => b.percent)), 100);
  assert.match(e.bars.at(-1).label, /to date$/);
});

test('the clock-change evidence summary charts the saved rate ratios', () => {
  const r = json('data/dst-crashes/results.json');
  const e = dstEvidence(r);
  const pct = (x) => Number(((x.rateRatio - 1) * 100).toFixed(1));
  assert.deepEqual(e.bars.map((b) => Number(b.value.toFixed(1))), [r.eras[0], r.eras[1], r.standard].map(pct));
  assert.ok(e.diverging);
  assert.match(e.summary, new RegExp(`${((r.main.rateRatio - 1) * 100).toFixed(1)}% higher`));
  const sign = (x) => { const v = (x - 1) * 100; return `${v < 0 ? '\u2212' : '\\+'}${Math.abs(v).toFixed(1)}%`; };
  const [lo, hi] = r.standard.interval95;
  assert.match(e.summary, new RegExp(`Arizona and Hawaii.*${sign(r.standard.rateRatio)} \\(95% interval ${sign(lo)} to ${sign(hi)}\\)`), 'the no-change states carry their interval');
});
