// Ask the Lab v1: answers from governed rows, written from templates.
//
// router.mjs turns a checked request into a plan: which governed rows to read and which approved
// calculation to run. This module reads them from D1 (or a local SQLite copy of it, in the test run)
// and writes the answer from templates: the figure, the definition used, the period and the source,
// with what the figure cannot show. Every number comes from a governed row, or from an approved
// calculation's SQL (sql/*.sql) run over governed rows. None comes from the model.

import { PUBLISHED as P, parsePeriod, covered, sectionsFor } from './router.mjs';

const VIEW = /^lab_rows_[0-9a-f]{12}$/.test(P.view) ? P.view : null;
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const LEDGER_GRAINS = "('month', 'quarter', 'year', 'months')";

/** Thrown when the build's rows are not in the database yet. */
export class NotLoaded extends Error {}

async function all(db, sql, params) {
  try {
    const out = await db.prepare(sql.replaceAll('{rows}', VIEW)).bind(...params).all();
    return out.results ?? [];
  } catch (err) {
    if (/no such (table|view)/i.test(String(err?.message ?? err))) throw new NotLoaded(String(err?.message ?? err));
    throw err;
  }
}

/** Whether this build's governed rows are in the database: one row read. */
export async function loaded(db) {
  try {
    await all(db, 'SELECT 1 AS ok FROM {rows} LIMIT 1', []);
    return true;
  } catch (err) {
    if (err instanceof NotLoaded) return false;
    throw err;
  }
}

// Words ------------------------------------------------------------------------------------------
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const monthName = (ym) => `${MONTHS[+ym.slice(5, 7) - 1]} ${ym.slice(0, 4)}`;
const dayName = (d) => `${+d.slice(8, 10)} ${MONTHS[+d.slice(5, 7) - 1]} ${d.slice(0, 4)}`;

function grouped(n, decimals) {
  const [whole, frac] = Math.abs(n).toFixed(decimals).split('.');
  const body = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (frac ? `.${frac}` : '');
  return (n < 0 && Number(body.replace(/,/g, '')) !== 0 ? '−' : '') + body;
}

/** A value in its unit, rounded for reading; the response keeps the exact value too. */
export function show(value, unit, metric = '') {
  if (value === null || value === undefined) return 'no value';
  switch (unit) {
    case 'AED thousand': return `AED ${grouped(value, 0)} thousand`;
    case '%': return `${grouped(value, metric === 'gross_margin' ? 1 : 2)}%`;
    case 'MWmed': return `${grouped(value, 2)} MWmed`;
    case 'MWh': return `${grouped(value, 0)} MWh`;
    case 'days': return `${grouped(value, 0)} days`;
    case 'index (2022 = 100)': return `${grouped(value, 2)} (index, 2022 = 100)`;
    case 'index, 0 to 100': return `${grouped(value, 2)} out of 100`;
    case 'percentage points': return `${grouped(value, 2)} percentage points`;
    case 'r': return grouped(value, 3);
    default: return `${grouped(value, 2)} ${unit}`;
  }
}

/** A period's name without a preposition: 15 April 2020, April 2020, 2020-Q2, March to June 2019. */
export function periodName(start, end, label = '') {
  if (start === end) return dayName(start);
  const p = parsePeriod(label);
  if (p?.grain === 'week') return `the week of ${dayName(start)} (${label})`;
  const [ys, ms, ye, me] = [start.slice(0, 4), start.slice(5, 7), end.slice(0, 4), end.slice(5, 7)];
  const fullMonths = start.endsWith('-01') && parsePeriod(end.slice(0, 7))?.end === end;
  if (!fullMonths) return `${dayName(start)} to ${dayName(end)}`;
  if (ys === ye && ms === me) return monthName(start.slice(0, 7));
  if (ys === ye && ms === '01' && me === '12') return ys;
  if (ys === ye && p?.grain === 'quarter') return `${label} (${MONTHS[+ms - 1]} to ${MONTHS[+me - 1]} ${ys})`;
  if (ys === ye) return `${MONTHS[+ms - 1]} to ${MONTHS[+me - 1]} ${ys}`;
  return `${monthName(start.slice(0, 7))} to ${monthName(end.slice(0, 7))}`;
}

const periodWords = (start, end, label) => {
  const name = periodName(start, end, label);
  if (start === end) return `on ${name}`;
  if (/^\d{1,2} [A-Z][a-z]+ \d{4} to /.test(name)) return `from ${name}`;  // a run of days
  return / to /.test(name) && !/^(\d|the )/.test(name) ? `from ${name}` : `in ${name}`;
};

function areaWords(s) {
  const ledger = P.metrics[s.metric].dataset === 'ledger';
  switch (s.dimension) {
    case 'all': return ledger ? 'for all companies' : 'in Brazil';
    case 'company': return `for ${s.label}`;
    case 'except': return `for all companies except ${s.label}`;
    case 'account': return `on the ${s.label} account`;
    case 'subsystem': return `in the ${P.areas.subsystem.values[s.label]} subsystem`;
    default: return `in ${P.areas.state.values[s.label]} state`;
  }
}

/** A series as the subject of a sentence: Brazil's electricity demand, North Hub's revenue. */
function owner(s) {
  const say = P.metrics[s.metric].say;
  switch (s.dimension) {
    case 'all': return P.metrics[s.metric].dataset === 'ledger' ? `all companies' ${say}` : `Brazil's ${say}`;
    case 'company': return `${s.label}'s ${say}`;
    case 'except': return `${say} for all companies except ${s.label}`;
    case 'account': return `${say} on the ${s.label} account`;
    case 'subsystem': return `the ${P.areas.subsystem.values[s.label]} subsystem's ${say}`;
    default: return `${P.areas.state.values[s.label]} state's ${say}`;
  }
}

const labelOf = (dimension, label) => (dimension === 'subsystem' ? P.areas.subsystem.values[label] : dimension === 'state' ? P.areas.state.values[label] : label);
const definition = (metric) => `${P.metrics[metric].label}: ${P.metrics[metric].definition}`;

// What an answer cannot show ------------------------------------------------------------------------
/** The limits of the metrics an answer uses: those with a start date only when its period reaches it. */
function limits(metrics, lastDay) {
  const seen = new Set();
  const out = [];
  for (const m of metrics) {
    for (const id of P.metrics[m].limits) {
      const l = P.limits[id];
      if (seen.has(id) || (l.from && lastDay && lastDay < l.from)) continue;
      seen.add(id);
      out.push(l.text);
    }
  }
  return out;
}

const whyCaveat = (metric) => `These figures can't prove what caused the change: another factor could explain it, such as ${P.other_factor[P.metrics[metric].dataset]}.`;

// Responses ----------------------------------------------------------------------------------------
function base(plan, request) {
  return { outcome: 'answer', text: '', value: null, rows: null, unit: null, definition: null, period: null, source: null,
    caveat: null, assumption: null, synthetic: false, request, build: P.build };
}

function decline(text, { request, metrics = [], lastDay = null, extra = [] } = {}) {
  const caveat = [...extra, ...limits(metrics, lastDay)].join(' ') || null;
  return { ...base(null, request), outcome: 'decline', text, caveat, synthetic: metrics.some((m) => P.metrics[m].synthetic) };
}

function finish(out, { metrics, lastDay, why = false, extra = [] }) {
  const first = metrics[0];
  const caveats = [...(why ? [whyCaveat(first)] : []), ...extra, ...limits(metrics, lastDay)];
  out.caveat = caveats.join(' ') || null;
  out.definition = [...new Set(metrics)].map(definition).join(' ');
  out.source = [...new Set(metrics.map((m) => P.metrics[m].source))].join('; ');
  out.synthetic = metrics.some((m) => P.metrics[m].synthetic);
  if (why) out.text = `The data can show what changed, not why. ${out.text}`;
  return out;
}

/** What there is to ask about, in plain words: the ledger when the question is about it, Brazil otherwise. */
const holds = (question) => (sectionsFor(question).join() === 'ledger'
  ? `It holds ${P.datasets.ledger.name}: ${P.datasets.ledger.about}.`
  : "It holds three things: how strict the lockdown rules were in each Brazilian state (2020 and 2021), how much power each region of the grid used (2018 to 2021), and how Brazil's economy moved (2017 to 2021).");

/** A decline that says which figures there are: at the level of detail asked when it has one. */
function outside(series, start, end, request, grain = null, label = '') {
  const spec = P.metrics[series.metric];
  const byGrain = spec.coverage[series.dimension] ?? spec.coverage.all;
  const meta = { request, metrics: [series.metric], lastDay: end };
  if (grain && byGrain[grain] === undefined && spec.dataset !== 'ledger') {
    return decline(`Ask the Lab has no figures for ${spec.say} ${areaWords(series)} by ${grain}. It has them by ${Object.keys(byGrain).join(', ')}.`, meta);
  }
  const cov = grain && byGrain[grain] ? [byGrain[grain]] : Object.values(byGrain);
  const first = cov.map((c) => c[0]).sort()[0];
  const last = cov.map((c) => c[1]).sort().at(-1);
  const whose = grain && byGrain[grain] ? `its figures by ${grain}` : 'its figures';
  return decline(
    `Ask the Lab has no figure for ${spec.say} ${areaWords(series)} ${periodWords(start, end, label)}: ${whose} run from ${dayName(first)} to ${dayName(last)}.`,
    meta,
  );
}

// Reading governed rows ----------------------------------------------------------------------------
async function ledgerRow(db, s, start, end) {
  const rows = await all(db, `SELECT * FROM {rows} WHERE metric = ?1 AND grain IN ${LEDGER_GRAINS} AND dimension = ?2 AND label = ?3
    AND period_start = ?4 AND period_end = ?5 AND hour = ''`, [s.metric, s.dimension, s.label, start, end]);
  return rows[0] ?? null;
}

async function powerRow(db, s, grain, label) {
  const rows = await all(db, `SELECT * FROM {rows} WHERE metric = ?1 AND grain = ?2 AND dimension = ?3 AND label = ?4 AND period = ?5 AND hour = ''`,
    [s.metric, grain, s.dimension, s.label, label]);
  return rows[0] ?? null;
}

/** The ledger's run of months for a plan, clipped to the months it covers, or null when outside. */
function ledgerMonths(period) {
  const start = period.start < period.coverStart ? period.coverStart : period.start;
  const end = period.end > period.coverEnd ? period.coverEnd : period.end;
  if (start > end) return null;
  return { start, end, clipped: start !== period.start || end !== period.end };
}

async function figureRow(db, s, period) {
  if (period.ledger) {
    const m = ledgerMonths(period);
    if (!m) return { outside: true };
    return { row: await ledgerRow(db, s, m.start, m.end), ...m };
  }
  return { row: await powerRow(db, s, period.grain, period.label), start: period.start, end: period.end };
}

// Answers ------------------------------------------------------------------------------------------
async function figure(db, plan, request, question) {
  const s = plan.series;
  const spec = P.metrics[s.metric];
  if (plan.period.span) {
    if (!plan.period.grain) return decline('Ask for one period, or a span given at one level of detail.', { request });
    return list(db, { ...plan, type: 'list', by: plan.period.grain, span: plan.period, sort: null, top: null }, request,
      [`Ask the Lab keeps ${spec.say} by ${plan.period.grain}; it has no single figure for ${periodName(plan.period.start, plan.period.end, plan.period.label)}, so these are the ${plan.period.grain}s in it.`]);
  }
  const got = await figureRow(db, s, plan.period);
  if (got.outside) return outside(s, plan.period.start, plan.period.end, request, plan.period.grain, plan.period.label);
  if (!got.row) {
    if (spec.dataset !== 'ledger') {
      const c = covered(s, plan.period.grain);
      if (!c || plan.period.end < c.start || plan.period.start > c.end) return outside(s, plan.period.start, plan.period.end, request, plan.period.grain, plan.period.label);
    }
    const kept = ['except', 'account'].includes(s.dimension) ? ' Figures by account, and for all companies but one, are kept for calendar months, quarters and years.' : '';
    return decline(`Ask the Lab has no figure for ${spec.say} ${areaWords(s)} ${periodWords(plan.period.start, plan.period.end, plan.period.label)}.${kept}`,
      { request, metrics: [s.metric], lastDay: plan.period.end });
  }
  const r = got.row;
  const out = base(plan, request);
  out.value = r.value;
  out.unit = r.unit;
  out.period = periodName(r.period_start, r.period_end, r.period);
  out.text = `${cap(spec.say)} ${areaWords(s)} ${periodWords(r.period_start, r.period_end, r.period)}: ${show(r.value, r.unit, s.metric)}.`;
  const extra = [];
  if (got.clipped) extra.push(`The ledger runs from ${monthName(plan.period.coverStart.slice(0, 7))} to ${monthName(plan.period.coverEnd.slice(0, 7))}, so this covers ${out.period}.`);
  const metrics = [s.metric];
  if (plan.reading) {
    // The other reading of an ambiguous word: the same question, read with the other metric or period.
    const said = plan.reading.word && question.toLowerCase().includes(plan.reading.word.toLowerCase());
    const word = said ? `“${plan.reading.word}”` : 'The question';
    const alt = plan.reading.series;
    if (alt.metric !== s.metric) {
      const other = await figureRow(db, alt, plan.period);
      const name = P.metrics[alt.metric].say;
      out.assumption = `${word} can mean more than one figure. This answer reads it as ${spec.say}.`;
      out.other_readings = other.row ? [{ reading: name, value: other.row.value, unit: other.row.unit }] : [];
      out.text += ` ${out.assumption} ${other.row ? `Read as ${name}, it is ${show(other.row.value, other.row.unit, alt.metric)}.` : `Read as ${name}, Ask the Lab has no figure for that period.`}`;
      metrics.push(alt.metric);
    } else {
      const q = plan.reading.p;
      const per = spec.dataset === 'ledger'
        ? { ledger: true, start: q.start, end: q.end, coverStart: plan.period.coverStart, coverEnd: plan.period.coverEnd, label: q.label }
        : { grain: q.grain, label: q.label, start: q.start, end: q.end };
      const other = await figureRow(db, s, per);
      const name = periodName(q.start, q.end, q.label);
      out.assumption = `${word} can mean more than one period. This answer reads it as ${out.period}.`;
      out.other_readings = other.row ? [{ reading: name, value: other.row.value, unit: other.row.unit }] : [];
      out.text += ` ${out.assumption} ${other.row ? `For ${name}, it is ${show(other.row.value, other.row.unit, s.metric)}.` : `For ${name}, Ask the Lab has no figure.`}`;
    }
  }
  return finish(out, { metrics, lastDay: r.period_end, why: plan.why, extra });
}

async function list(db, plan, request, notes = []) {
  const s = plan.series;
  const spec = P.metrics[s.metric];
  const dir = plan.sort === 'asc' ? 'ASC' : 'DESC';
  const limit = plan.top ?? 200;
  let rows;
  let start;
  let end;
  let what;
  if (['company', 'account', 'subsystem', 'state'].includes(plan.by)) {
    const order = plan.sort ? `value ${dir}, label ASC` : 'label ASC';
    if (plan.period.ledger) {
      const m = ledgerMonths(plan.period);
      if (!m) return outside(s, plan.period.start, plan.period.end, request);
      [start, end] = [m.start, m.end];
      rows = await all(db, `SELECT * FROM {rows} WHERE metric = ?1 AND grain IN ${LEDGER_GRAINS} AND dimension = ?2 AND period_start = ?3
        AND period_end = ?4 AND hour = '' ORDER BY ${order} LIMIT ?5`, [s.metric, plan.by, start, end, limit]);
      if (m.clipped) notes.push(`The ledger runs from ${monthName(plan.period.coverStart.slice(0, 7))} to ${monthName(plan.period.coverEnd.slice(0, 7))}.`);
    } else {
      [start, end] = [plan.period.start, plan.period.end];
      rows = await all(db, `SELECT * FROM {rows} WHERE metric = ?1 AND grain = ?2 AND dimension = ?3 AND period = ?4 AND hour = ''
        ORDER BY ${order} LIMIT ?5`, [s.metric, plan.period.grain, plan.by, plan.period.label, limit]);
    }
    what = `${spec.say} by ${plan.by} ${periodWords(start, end, rows[0]?.period ?? plan.period.label)}`;
  } else if (plan.by === 'hour') {
    [start, end] = [plan.period.start, plan.period.end];
    const order = plan.sort ? `value ${dir}, hour ASC` : 'hour ASC';
    rows = await all(db, `SELECT * FROM {rows} WHERE metric = ?1 AND grain = ?2 AND dimension = ?3 AND label = ?4 AND period = ?5 AND hour <> ''
      ORDER BY ${order} LIMIT ?6`, [s.metric, plan.period.grain, s.dimension, s.label, plan.period.label, limit]);
    what = `${spec.say} ${areaWords(s)}, by hour of the day, ${periodWords(start, end, plan.period.label)}`;
  } else {
    const span = spec.dataset === 'ledger' ? ledgerMonths({ ...plan.span, ...coverOf(s) }) : plan.span;
    if (!span) return outside(s, plan.span.start, plan.span.end, request, spec.dataset === 'ledger' ? null : plan.by);
    [start, end] = [span.start, span.end];
    const order = plan.sort ? `value ${dir}, period_start ASC` : 'period_start ASC';
    rows = await all(db, `SELECT * FROM {rows} WHERE metric = ?1 AND grain = ?2 AND dimension = ?3 AND label = ?4 AND hour = ''
      AND period_start >= ?5 AND period_end <= ?6 ORDER BY ${order} LIMIT ?7`, [s.metric, plan.by, s.dimension, s.label, start, end, limit]);
    what = `${spec.say} ${areaWords(s)} by ${plan.by}, ${periodWords(start, end)}`;
  }
  if (!rows.length) {
    const level = plan.by === 'hour' || ['company', 'account', 'subsystem', 'state'].includes(plan.by) ? plan.period.grain ?? 'month' : plan.by;
    const c = covered(s, level);
    if (!c || end < c.start || start > c.end) return outside(s, start, end, request, spec.dataset === 'ledger' ? null : level);
    return decline(`Ask the Lab has no figures for ${spec.say} ${areaWords(s)} by ${plan.by} ${periodWords(start, end)}.`, { request, metrics: [s.metric], lastDay: end });
  }
  const out = base(plan, request);
  const label = (r) => (plan.by === 'hour' ? `${r.hour}:00` : ['company', 'account', 'subsystem', 'state'].includes(plan.by) ? labelOf(plan.by, r.label) : r.period);
  out.rows = rows.map((r) => ({ label: label(r), value: r.value }));
  out.unit = rows[0].unit;
  out.period = periodName(start, end);
  const order = plan.sort ? (plan.sort === 'desc' ? ', highest first' : ', lowest first') : '';
  out.text = `${cap(what)}${order}: ${rows.map((r) => `${label(r)}: ${show(r.value, r.unit, s.metric)}`).join('; ')}.`;
  return finish(out, { metrics: [s.metric], lastDay: end, why: plan.why, extra: notes });
}

function coverOf(s) {
  const cov = Object.values(P.metrics[s.metric].coverage.all);
  return { coverStart: cov.map((c) => c[0]).sort()[0], coverEnd: cov.map((c) => c[1]).sort().at(-1) };
}

/** Whether a series has figures at a grain for a whole window; the window's day range otherwise. */
function within(s, grain, start, end) {
  const c = covered(s, grain);
  return Boolean(c) && start >= c.start && end <= c.end;
}

const pct = (v) => (v === null || v === undefined ? 'no change (it starts from zero)' : show(v, '%'));

/** Which way two changes went, with the larger one as the subject: X fell less than Y. */
export function compareWords(a, b, ca, cb) {
  const [hi, lo, chi, clo] = ca >= cb ? [a, b, ca, cb] : [b, a, cb, ca];
  let words;
  if (chi < 0 && clo < 0) words = `${hi} fell less than ${lo}`;
  else if (chi > 0 && clo > 0) words = `${hi} rose more than ${lo}`;
  else if (chi > 0 && clo < 0) words = `${hi} rose while ${lo} fell`;
  else if (chi === 0 && clo < 0) words = `${hi} held steady while ${lo} fell`;
  else if (chi > 0 && clo === 0) words = `${hi} rose while ${lo} held steady`;
  else words = `${hi} and ${lo} changed by the same amount`;
  return `${cap(words)}: ${pct(chi)} against ${pct(clo)}, a gap of ${show(Math.abs(chi - clo), 'percentage points')}`;
}

async function calc(db, plan, request) {
  const s = plan.series;
  const o = plan.other;
  const metrics = [s.metric, ...(o ? [o.metric] : [])];
  const sql = P.calculations[plan.calc];
  const out = base(plan, request);
  const extra = [];
  const grain = plan.grain;
  for (const x of [s, ...(o ? [o] : [])]) {
    if (!covered(x, grain)) {
      return decline(`Ask the Lab has no figures for ${P.metrics[x.metric].say} ${areaWords(x)} by ${grain}. It has them by ${Object.keys(P.metrics[x.metric].coverage[x.dimension] ?? {}).join(', ')}.`,
        { request, metrics: [x.metric] });
    }
  }

  if (plan.calc === 'change') {
    const { base: b, compared: c } = plan;
    for (const x of [s, ...(o ? [o] : [])]) {
      for (const w of [b, c]) if (!within(x, grain, w.start, w.end)) return outside(x, w.start, w.end, request, grain, w.label);
    }
    const [r] = await all(db, sql, [grain, s.metric, s.dimension, s.label, b.start, b.end, c.start, c.end, o?.metric ?? null, o?.dimension ?? null, o?.label ?? null]);
    if (!r.rows_base || r.rows_base !== r.rows_compared) {
      return decline(`The two periods hold ${r.rows_base} and ${r.rows_compared} ${grain}s with figures: compare like with like.`, { request, metrics });
    }
    if (o && (r.other_rows_base !== r.rows_base || r.other_rows_compared !== r.rows_compared)) {
      return decline(`${cap(owner(o))} has no figure for every ${grain} used, so the two changes cannot be set side by side.`, { request, metrics });
    }
    const span = `comparing ${periodName(c.start, c.end, c.label)} with ${periodName(b.start, b.end, b.label)}`;
    const means = r.rows_base > 1 ? ` Each side is the mean of its ${r.rows_base} ${grain}s.` : '';
    out.period = `${periodName(b.start, b.end, b.label)} and ${periodName(c.start, c.end, c.label)}`;
    if (o && r.change_pct !== null && r.other_change_pct !== null) {
      out.value = r.gap_pp;
      out.unit = 'percentage points';
      out.text = `${compareWords(owner(s), owner(o), r.change_pct, r.other_change_pct)}, ${span}.${means}`;
      out.parts = [{ series: owner(s), change_pct: r.change_pct, from: r.from_mean, to: r.to_mean }, { series: owner(o), change_pct: r.other_change_pct, from: r.other_from_mean, to: r.other_to_mean }];
    } else {
      out.value = r.change_pct;
      out.unit = '%';
      out.text = `${cap(owner(s))} changed by ${pct(r.change_pct)}, ${span}: from ${show(r.from_mean, P.metrics[s.metric].unit, s.metric)} to ${show(r.to_mean, P.metrics[s.metric].unit, s.metric)}.${means}`;
      if (o) extra.push(`${cap(owner(o))} starts from zero, so its change has no percentage.`);
    }
    return finish(out, { metrics, lastDay: c.end > b.end ? c.end : b.end, why: plan.why, extra });
  }

  const { start, end } = plan.span;
  for (const x of [s, ...(o ? [o] : [])]) {
    const cv = covered(x, grain);
    if (end < cv.start || start > cv.end) return outside(x, start, end, request, grain);
  }
  if (plan.calc === 'growth') {
    const rows = await all(db, sql, [grain, s.metric, s.dimension, s.label, start, end]);
    if (!rows.length) return decline(`Growth needs at least two ${grain}s with figures ${periodWords(start, end)}.`, { request, metrics });
    out.rows = rows.map((r) => ({ label: r.label, value: r.growth_pct, from: r.from_value, to: r.to_value }));
    out.unit = '%';
    out.period = periodName(start, end);
    out.text = `${cap(owner(s))}, change from each ${grain} to the next, ${periodWords(start, end)}: ${rows.map((r) => `${r.label}: ${pct(r.growth_pct)}`).join('; ')}.`;
    return finish(out, { metrics, lastDay: end, why: plan.why, extra });
  }
  if (plan.calc === 'correlation') {
    const [r] = await all(db, sql, [grain, s.metric, s.dimension, s.label, o.metric, o.dimension, o.label, start, end]);
    if (r.n < 3) return decline(`A correlation needs at least three ${grain}s with both figures; ${periodWords(start, end)} has ${r.n}.`, { request, metrics });
    if (r.r === null) return decline('The correlation is undefined: one of the two series does not vary.', { request, metrics });
    out.value = r.r;
    out.unit = 'r';
    out.period = periodName(start, end);
    out.text = `The correlation (Pearson's r) between ${owner(s)} and ${owner(o)}, ${grain} by ${grain} ${periodWords(start, end)}: ${show(r.r, 'r')}, over ${r.n} ${grain}s. It runs from −1 (opposite moves) to 1 (moving together).`;
    extra.push(`Correlation is not causation: two series can move together because of a third, such as ${P.other_factor[P.metrics[s.metric].dataset]}.`);
    return finish(out, { metrics, lastDay: end, why: plan.why, extra });
  }
  // before_after
  const split = plan.split;
  const [r] = await all(db, sql, [grain, s.metric, s.dimension, s.label, start, end, split.start, o?.metric ?? null, o?.dimension ?? null, o?.label ?? null]);
  if (!r.split_found || !r.rows_before) return decline(`The split must be one of the ${grain}s with figures, with at least one before it.`, { request, metrics });
  if (o && r.control_rows !== r.n) return decline(`${cap(owner(o))} has no figure for every ${grain} used, so it cannot serve as the control.`, { request, metrics });
  const unit = P.metrics[s.metric].unit;
  out.period = periodName(start, end);
  const rel = P.metrics[s.metric].is_change ? '' : ` (${pct(r.difference_pct)})`; // no % of a % change
  out.text = `${cap(owner(s))}: a mean of ${show(r.mean_before, unit, s.metric)} over the ${r.rows_before} ${grain}s before ${split.label} and ${show(r.mean_after, unit, s.metric)} over the ${r.rows_after} from it on, a difference of ${show(r.difference, unit, s.metric)}${rel}.`;
  if (o) {
    const cu = P.metrics[o.metric].unit;
    out.text += ` For the control, ${owner(o)}: ${show(r.control_mean_before, cu, o.metric)} before and ${show(r.control_mean_after, cu, o.metric)} after, a difference of ${show(r.control_difference, cu, o.metric)}. The difference in differences: ${show(r.difference_in_differences, unit, s.metric)}.`;
    out.value = r.difference_in_differences;
  } else {
    out.value = r.difference;
  }
  out.unit = unit;
  return finish(out, { metrics, lastDay: end, why: plan.why, extra });
}

/** The answer to a checked plan, from governed rows. Throws NotLoaded when the build is not in the database. */
export async function answer(db, plan, request, question = '') {
  if (!VIEW) throw new Error('published.json names no valid view');
  if (plan.type === 'decline') {
    if (!plan.closest) return decline(`This lab has no figure for that. ${holds(question)}`, { request });
    const c = P.metrics[plan.closest];
    return { ...decline(`This lab has no figure for that. The closest it has is ${c.say}.`, { request, metrics: [plan.closest] }), definition: definition(plan.closest) };
  }
  if (plan.type === 'figure') return figure(db, plan, request, question);
  if (plan.type === 'list') return list(db, plan, request);
  return calc(db, plan, request);
}

/** A refused request, as an answer: what to change in plain words, with the check's own message as the detail. */
export function refused(message, request) {
  const named = [request?.metric, request?.with?.metric].filter((m) => typeof m === 'string' && P.metrics[m]);
  const extra = request?.kind === 'why' && named.length ? [whyCaveat(named[0])] : [];
  const hint = /^Name a period|needs a span/.test(message) ? 'Say when, such as April 2020.' : 'Try one place, one thing to measure and one month or year.';
  return { ...decline(`This lab could not match that question to its figures. ${hint}`, { request, metrics: named, extra }), detail: message };
}
