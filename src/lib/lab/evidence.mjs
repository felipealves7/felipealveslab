// Build-time summaries of checked-in Lab evidence. No synthetic display values and no network.
// This module intentionally receives parsed JSON so tests and Astro use the same functions.
import { parseMonths, matched, monthSpan, overview, changeBars } from '../aviation/metrics.mjs';

const fmt = (value) => new Intl.NumberFormat('en-GB').format(value);
const count = (n, one, many = `${one}s`) => `${fmt(n)} ${n === 1 ? one : many}`;

function whole(value, label) {
  if (!Number.isSafeInteger(value) || value < 0) throw new Error(`Invalid ${label} in checked-in Lab evidence`);
  return value;
}

// Ask the Ledger's December 2026 benchmark: answers right out of 120 for each set of tools, as scored
// on the day (run.scores.json), with the count under the tightened caveat word lists beside it
// (run.rescored.json). Both files are in data/ask-benchmark/2026-12/.
// D: approved definitions, official data and approved calculations; C: approved definitions only.
export const BENCHMARK_TOOLKITS = [
  { key: 'D', label: 'Governed data (D)', short: 'Governed data' },
  { key: 'C', label: 'Definitions only (C)', short: 'Definitions only' },
  { key: 'B', label: 'Open web (B)', short: 'Open web' },
  { key: 'A', label: 'Model alone (A)', short: 'Model alone' },
];

export function benchmarkScores({ scored, rescored }) {
  for (const [name, s] of [['scores', scored], ['rescored', rescored]]) {
    if (s?.header?.model !== 'claude-haiku-5-5' || typeof s?.setups !== 'object') throw new Error(`Unexpected benchmark ${name} file`);
  }
  const rows = BENCHMARK_TOOLKITS.map(({ key, label, short }) => {
    const a = scored.setups[key];
    const b = rescored.setups[key];
    if (!a || !b) throw new Error(`Setup ${key} is missing from the benchmark scores`);
    const total = whole(a.answers, `${key} answers`);
    if (whole(b.answers, `${key} answers`) !== total || whole(a.errors, `${key} errors`) !== 0) throw new Error(`Setup ${key} was not scored on the same answers`);
    return { key, label, short, right: whole(a.right, `${key} right`), rescored: whole(b.right, `${key} rescored right`), total };
  });
  const total = rows[0].total;
  if (rows.some((r) => r.total !== total || r.right > total || r.rescored > total)) throw new Error('The benchmark scores do not share one total');
  const day = new Date(scored.header.started).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  return { total, day, questions: whole(scored.header.questions, 'questions'), runs: whole(scored.header.runs, 'runs'), rows };
}

export function benchmarkEvidence(data) {
  const d = benchmarkScores(data);
  const by = Object.fromEntries(d.rows.map((r) => [r.key, r]));
  return {
    title: 'Is the web enough? Answers right, out of 120',
    subtitle: `${d.questions} questions, ${d.runs} runs each · Claude Haiku 5.5 · ${d.day} · synthetic ledger and official Brazilian series`,
    source: 'data/ask-benchmark/2026-12/run.scores.json',
    provenance: 'In source',
    unit: 'answers right',
    scaleMax: d.total,
    bars: d.rows.map((r) => ({ key: r.key, label: r.label, value: r.right, text: `${fmt(r.right)} of ${fmt(d.total)}`, tone: 'positive', percent: (r.right / d.total) * 100 })),
    summary: `With approved definitions, official data and approved calculations, the model got ${fmt(by.D.right)} of ${fmt(d.total)} right; with the open web, ${fmt(by.B.right)}. Counted with the tightened caveat word lists: ${d.rows.map((r) => `${r.key} ${fmt(r.rescored)}`).join(', ')}.`,
  };
}

export function ledgerEvidence(data) {
  if (data?.synthetic !== true || data?.translator?.includes('keyword rules') !== true) {
    throw new Error('Unexpected Ledger evidence provenance or translator');
  }
  const source = 'data/ask-the-ledger/results.json';
  const s = data.summary;
  const bars = [
    { key: 'correct_answer', label: 'Correct answers', value: whole(s.correct_answer, 'correct answers'), tone: 'positive' },
    { key: 'correct_refusal', label: 'Correct refusals', value: whole(s.correct_refusal, 'correct refusals'), tone: 'positive' },
    { key: 'wrong_answer', label: 'Wrong answers', value: whole(s.wrong_answer, 'wrong answers'), tone: 'negative' },
    { key: 'wrongly_refused', label: 'Wrong refusals', value: whole(s.wrongly_refused, 'wrong refusals'), tone: 'negative' },
  ];
  const total = whole(s.total, 'question total');
  if (total === 0 || bars.reduce((sum, bar) => sum + bar.value, 0) !== total || data.questions?.length !== total) {
    throw new Error('Ledger outcome totals do not match the saved questions');
  }
  return {
    title: 'Rule-based translator: outcomes',
    subtitle: `${fmt(total)} saved evaluation questions · synthetic finance ledger`,
    source,
    provenance: 'In source',
    unit: 'questions',
    bars: bars.map((b) => ({ ...b, percent: (b.value / total) * 100 })),
    summary: `${count(s.correct_answer + s.correct_refusal, 'correct outcome')}; ${count(s.wrong_answer, 'wrong answer')} and ${count(s.wrongly_refused, 'wrong refusal')}. This is not a model-accuracy score.`,
  };
}

export function airportEvidence(data) {
  if (data?.synthetic !== false || !Array.isArray(data.runs)) {
    throw new Error('Unexpected Airport evidence provenance');
  }
  // Rehearsed failures are deliberate and must not be counted as upstream incidents.
  const run = [...data.runs].reverse().find((r) => r.deliberate === false);
  if (!run || !['pass', 'fail'].includes(run.status)) throw new Error('No saved non-rehearsal Airport run');
  if (!Number.isFinite(Date.parse(run.runDate))) throw new Error('Invalid Airport run date');
  const rows = ['airports', 'runways', 'countries'].map((key) => ({ key, label: key[0].toUpperCase() + key.slice(1), value: whole(run.rows[key], `${key} rows`) }));
  const total = rows.reduce((sum, r) => sum + r.value, 0);
  if (!total) throw new Error('Saved Airport run contains no rows');
  const rules = run.checks?.length;
  if (!Number.isSafeInteger(rules) || rules === 0) throw new Error('Saved Airport run lacks checks');
  // One cell per contract check: pass, tolerated (passed within its documented tolerance) or fail.
  const cells = run.checks.map((c) => ({
    id: String(c.id ?? ''),
    says: String(c.says ?? c.id ?? ''),
    status: !c.passed ? 'fail' : c.failed > 0 ? 'tolerated' : 'pass',
  }));
  const tally = (status) => cells.filter((c) => c.status === status).length;
  const [pass, tolerated, fail] = [tally('pass'), tally('tolerated'), tally('fail')];
  return {
    title: 'Airport contract: validation checks',
    subtitle: `${run.runDate.slice(0, 10)} · last checked-in non-rehearsal run · ${run.status}`,
    source: 'data/airport-contract/results.json',
    provenance: 'In source',
    unit: 'checks',
    bars: [],
    cells,
    tally: { pass, tolerated, fail },
    rows,
    rowsLine: `${rows.map((r) => `${fmt(r.value)} ${r.key}`).join(' · ')} checked`,
    summary: `${count(rules, 'check')}: ${fmt(pass)} passed, ${fmt(tolerated)} within a documented tolerance, ${fmt(fail)} failed, across ${fmt(total)} rows in three source tables. This is not a claim about upstream accuracy or current live status.`,
  };
}

// Flight reliability: each measure in the latest year as a % change from the year before.
// The figures come from src/lib/aviation/metrics.mjs, which also guards the inputs.
export function aviationEvidence(martMonthCsv) {
  const rows = parseMonths(martMonthCsv);
  const m = matched(rows);
  const span = monthSpan(m.months);
  const o = overview(rows);
  const bars = changeBars(m);
  const canc = bars.find((b) => b.key === 'cancellation_rate');
  const delay = bars.find((b) => b.key === 'mean_signed_delay');
  return {
    title: 'Flight reliability: change from the year before',
    subtitle: `${span} ${m.years[1]} against ${span} ${m.years[0]} · ${fmt(o.flights)} US flights, ${o.from} to ${o.to}`,
    source: 'data/aviation-reliability/mart_month.csv',
    provenance: 'In source',
    unit: '%',
    diverging: true,
    axis: `% change from ${span} ${m.years[0]} · bars scaled to the largest change`,
    bars: bars.map((b) => ({ key: b.key, label: b.label, value: b.change, percent: b.percent, tone: 'neutral', text: b.text })),
    summary: `Cancellations ${canc.text}, while the average arrival delay moved ${delay.text}. Each bar is the ${m.years[1]} value as a change from ${m.years[0]}.`,
  };
}

const signed = (pct) => `${pct < 0 ? '\u2212' : pct > 0 ? '+' : ''}${Math.abs(pct).toFixed(1)}%`;
const money = (value) => new Intl.NumberFormat('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value);

export function pldEvidence(data) {
  const s = data?.summary;
  const rows = (s?.yearly ?? []).filter((y) => y.submarket === 'SUDESTE').sort((a, b) => a.year - b.year);
  if (rows.length === 0 || rows.some((y) => !Number.isFinite(y.mean) || y.mean <= 0)) {
    throw new Error('No usable SUDESTE yearly means in the PLD evidence');
  }
  const max = Math.max(...rows.map((y) => y.mean));
  const lastYear = String(rows[rows.length - 1].year);
  const toDate = s.last.startsWith(lastYear) && !s.last.endsWith('-12-31');
  const label = (y) => (toDate && String(y.year) === lastYear ? `${y.year} to date` : String(y.year));
  const first = rows[0];
  const last = rows[rows.length - 1];
  return {
    title: 'Brazil power price: yearly mean, SUDESTE',
    subtitle: `Mean hourly PLD, ${s.first} to ${s.last} · ${fmt(s.days)} days of CCEE files`,
    source: 'data/ccee-pld/results.json',
    provenance: 'In source',
    unit: 'R$/MWh',
    axis: 'Mean hourly price, read as R$/MWh · bars scaled to the highest year',
    bars: rows.map((y) => ({ key: String(y.year), label: label(y), value: y.mean, percent: (y.mean / max) * 100, tone: 'neutral', text: money(y.mean) })),
    summary: `The yearly mean of hourly prices in SUDESTE moved from ${money(first.mean)} in ${first.year} to ${money(last.mean)} in ${label(last)}.`,
  };
}

export function dstEvidence(r) {
  const groups = [
    { key: 'april', label: 'Change in April, 1996–\u20602006', e: r?.eras?.[0] },
    { key: 'march', label: 'Change in March, 2007–\u20602024', e: r?.eras?.[1] },
    { key: 'standard', label: 'Arizona and Hawaii, no\u00a0change', e: r?.standard },
  ];
  if (groups.some((g) => !Number.isFinite(g.e?.rateRatio)) || !Number.isFinite(r?.main?.rateRatio)) {
    throw new Error('Missing rate ratios in the clock-change evidence');
  }
  const bars = groups.map((g) => ({ ...g, change: (g.e.rateRatio - 1) * 100 }));
  const maxAbs = Math.max(...bars.map((b) => Math.abs(b.change)));
  const m = r.main;
  const st = r.standard;
  const pct = (x) => ((x - 1) * 100).toFixed(1);
  const change = (x) => signed((x - 1) * 100);
  return {
    title: 'The lost hour: fatal crashes after the spring change',
    subtitle: 'Work week after the change against the same weekdays in nearby weeks · US FARS, 1996 to 2024 without 2020',
    source: 'data/dst-crashes/results.json',
    provenance: 'In source',
    unit: '%',
    diverging: true,
    axis: '% change against nearby weeks · bars scaled to the largest change',
    bars: bars.map((b) => ({ key: b.key, label: b.label, value: b.change, percent: (b.change / maxAbs) * 100, tone: b.change > 0 ? 'negative' : 'neutral', text: signed(b.change) })),
    summary: `In states that change their clocks, fatal crashes were ${pct(m.rateRatio)}% higher in that work week (95% interval ${pct(m.interval95[0])}% to ${pct(m.interval95[1])}%), about ${Math.round(m.excessDeathsPerYear)} extra deaths a year. In Arizona and Hawaii, which do not change their clocks: ${change(st.rateRatio)} (95% interval ${change(st.interval95[0])} to ${change(st.interval95[1])}), from ${fmt(st.treat)} work-week crashes.`,
  };
}

// Lockdown and power load: Brazil's deepest fall in load at each level of detail, from the hour to
// the whole period, from data/power-lockdown/results.json.
export function powerEvidence(r) {
  const L = r?.levels?.BR;
  const levels = [
    { key: 'hour', label: 'Hour' },
    { key: 'day', label: 'Day' },
    { key: 'week', label: 'Week' },
    { key: 'month', label: 'Month' },
    { key: 'quarter', label: 'Quarter' },
    { key: 'window', label: '16 Mar to 30 Jun' },
  ];
  if (!L || levels.some((l) => !Number.isFinite(L[l.key]?.fall_pct))) throw new Error('Missing levels in the power-load evidence');
  const maxAbs = Math.max(...levels.map((l) => Math.abs(L[l.key].fall_pct)));
  const same = r.estimates?.capacity?.same_day;
  if (!same) throw new Error('Missing the dose estimate in the power-load evidence');
  return {
    title: 'Lockdowns and power load: the fall depends on the level of detail',
    subtitle: 'Brazil, deepest fall from 16 March to 30 June 2020 against the same weekdays and months of 2018 and 2019 · ONS hourly load',
    source: 'data/power-lockdown/results.json',
    provenance: 'In source',
    unit: '%',
    diverging: true,
    axis: '% change against 2018–19 · bars scaled to the largest fall',
    bars: levels.map((l) => {
      const v = L[l.key].fall_pct;
      return { key: l.key, label: l.label, value: v, percent: (v / maxAbs) * 100, tone: 'neutral', text: signed(v) };
    }),
    summary: `The deepest hour was ${signed(L.hour.fall_pct)}, the deepest day ${signed(L.day.fall_pct)}, April ${signed(L.month.fall_pct)} and the whole period ${signed(L.window.fall_pct)}. Subsystems compared on the same day: ${signed(same.per10_pct)} per 10 points of stringency (95% interval ${signed(same.low_pct)} to ${signed(same.high_pct)}), so harder lockdowns are not shown to have cut more.`,
  };
}
