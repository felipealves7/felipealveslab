// The Lab exhibits' evidence summaries (src/lib/lab/evidence.mjs), drawn at build time from their saved
// results, and the Lab's bench: every piece on /lab shows its answer and its artifact, the lead its chart.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { pldEvidence, dstEvidence } from '../src/lib/lab/evidence.mjs';
import { RECORDS } from '../src/data/records.ts';
import { LEAD, benchArtifacts } from '../src/lib/lab/bench.mjs';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const json = (p) => JSON.parse(read(p));
const exhibits = readdirSync(new URL('../src/content/lab/', import.meta.url))
  .filter((f) => f.endsWith('.md') && !f.startsWith('_'))
  .map((f) => f.replace(/\.md$/, ''));

test('every Lab exhibit shows its answer on /lab, with its artifact or, for the lead, its chart', () => {
  assert.ok(exhibits.length > 0);
  const artifacts = benchArtifacts({
    pld: json('data/ccee-pld/results.json'),
    airport: json('data/airport-contract/results.json'),
    benchmark: { scored: json('data/ask-benchmark/2026-12/run.scores.json'), rescored: json('data/ask-benchmark/2026-12/run.rescored.json') },
    aviationExternal: json('data/aviation-reliability/external.json'),
    power: json('data/power-by-hour/story.json'),
    records: RECORDS,
  });
  assert.ok(exhibits.includes(LEAD), 'the lead piece is a Lab exhibit');
  for (const id of exhibits) {
    assert.match(read(`src/content/lab/${id}.md`), /^answer:\n  value: "[^"]+"\n  label: "[^"]+"$/m, `${id}: the card shows its answer`);
    if (id !== LEAD) assert.ok(artifacts[id], `add '${id}' to benchArtifacts() in src/lib/lab/bench.mjs, read from its saved results`);
  }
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
