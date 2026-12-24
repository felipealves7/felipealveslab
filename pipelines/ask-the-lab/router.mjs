// Ask the Lab v1: the router's prompt, and the check every request must pass.
//
// A model turns a question into a JSON request. This module writes the model's prompt from the
// published lists (published.json, which build_governed.py writes from lists.yaml and the semantic
// layer), and checks the request the model returns against those same lists. A request that names
// anything else is refused with the valid names, the way pipelines/semantic-layer/semantic_query.py
// refuses. A request that passes becomes a plan: which governed rows to read, and which approved
// calculation to run. The model never writes SQL and never supplies a number.

import P from './published.json' with { type: 'json' };

export const PUBLISHED = P;
export const FIELDS = ['kind', 'metric', 'company', 'account', 'subsystem', 'state', 'except', 'period', 'from', 'to',
  'by', 'sort', 'top', 'calc', 'with', 'base', 'compared', 'split', 'reading', 'closest'];
const AREA_FIELDS = ['company', 'account', 'subsystem', 'state', 'except'];
const KINDS = ['figure', 'why', 'decline'];
const CALCS = ['growth', 'change', 'correlation', 'before_after'];
const GRAINS = ['day', 'week', 'month', 'quarter', 'year'];
const BY = ['company', 'account', 'subsystem', 'state', 'hour', ...GRAINS];
const MAX_TOP = 100;

// Words that point a question at one of the two datasets. They only decide which half of the lists
// the prompt carries, to keep each call small; a question that matches both, or neither, gets both.
const WORDS = {
  ledger: ['revenue', 'sales', 'turnover', 'cost', 'opex', 'expense', 'profit', 'margin', 'ebitda', 'ledger', 'compan',
    'entit', 'aed', 'account', 'payroll', 'rent', 'marketing', 'labour', 'materials', 'income', 'earning'],
  power: ['electric', 'power', 'load', 'demand', 'energy', 'grid', 'mwmed', 'mwh', 'lockdown', 'stringen', 'restriction',
    'covid', 'pandemic', 'rules', 'ibc', 'econom', 'activity', 'gdp', 'subsystem', 'brazil', 'state', 'ons', 'oxcgrt'],
};

const lower = (s) => String(s ?? '').toLowerCase();
const escapeRe = (s) => s.replace(/[.*+?^$()|[\]\\{}]/g, '\\$&');
const norm = (s) => lower(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '');

/** Which datasets' lists the prompt for this question carries: one, or both when in doubt. */
export function sectionsFor(question) {
  const q = norm(question);
  const names = (ds) => [
    ...(ds === 'ledger' ? [...P.areas.company.values, ...Object.keys(P.areas.account.values)] : Object.values(P.areas.state.values)),
  ].map(norm);
  const word = (w) => new RegExp(w.length <= 3 ? `\\b${w}\\b` : `\\b${w}`).test(q);
  const name = (n) => n.length > 3 && new RegExp(`\\b${escapeRe(n)}\\b`).test(q);
  const hit = (ds) => WORDS[ds].some(word) || names(ds).some(name);
  const found = ['ledger', 'power'].filter(hit);
  return found.length === 1 ? found : ['ledger', 'power'];
}

// The prompt -------------------------------------------------------------------------------------
function periodsLine(m) {
  const spec = P.metrics[m];
  if (spec.dataset === 'ledger') return '';
  const cov = spec.coverage.all;
  const byYears = {};
  for (const g of GRAINS) {
    if (!cov[g]) continue;
    const [y0, y1] = [cov[g][0].slice(0, 4), cov[g][1].slice(0, 4)];
    (byYears[y0 === y1 ? y0 : `${y0}-${y1}`] ??= []).push(g);
  }
  const parts = Object.entries(byYears).map(([y, gs]) => `${gs.join(', ')} ${y}`);
  if (spec.hours.length) parts.push(`by hour of the day for a ${spec.hours.join(' or ')}`);
  return ` [${parts.join('; ')}]`;
}

const EXAMPLES = {
  ledger: [
    ['Gross profit of North Hub by quarter in 2025', { metric: 'gross_profit', company: 'North Hub', from: '2025-01', to: '2025-12', by: 'quarter' }],
    ['Which two companies spent least on operating expenses last quarter?', { metric: 'opex', period: '2026-Q3', by: 'company', sort: 'asc', top: 2 }],
    ['Revenue in Q2 2025 without Orchard Foods', { metric: 'revenue', except: 'Orchard Foods', period: '2025-Q2' }],
    ['Payroll in Q1 2026', { metric: 'opex', account: 'Payroll', period: '2026-Q1' }],
    ['What were costs in 2025?', { metric: 'cost_of_sales', period: '2025', reading: { word: 'costs', metric: 'opex' } }],
    ['Opex in June', { metric: 'opex', period: '2026-06', reading: { word: 'June', period: '2025-06' } }],
    ['How many employees does Summit Logistics have?', { kind: 'decline' }],
  ],
  power: [
    ['Average electricity demand in the North grid in July 2021?', { metric: 'average_load_mwmed', subsystem: 'N', period: '2021-07' }],
    ['Which state had the strictest lockdown on 1 May 2020?', { metric: 'state_stringency', period: '2020-05-01', by: 'state', sort: 'desc', top: 1 }],
    ['Did Northeast grid demand drop more than the economy in June to August 2020, against the same months of 2019?',
      { metric: 'average_load_mwmed', subsystem: 'NE', calc: 'change', base: ['2019-06', '2019-08'], compared: ['2020-06', '2020-08'], with: { metric: 'ibcbr' } }],
    ['How far apart are Brazil\'s activity growth rates from January to February 2021 with and without seasonal adjustment?',
      { metric: 'ibcbr_sa', calc: 'change', base: '2021-01', compared: '2021-02', with: { metric: 'ibcbr' } }],
    ['How closely did Bahia\'s restrictions track Northeast grid demand, month by month in 2021?',
      { metric: 'state_stringency', state: 'BA', calc: 'correlation', with: { metric: 'average_load_mwmed', subsystem: 'NE' }, by: 'month', from: '2021', to: '2021' }],
    ['Did the slowdown make the South grid use less power in 2020?', { kind: 'why', metric: 'load_yoy_pct', subsystem: 'S', period: '2020' }],
    ['What was Brazil\'s unemployment rate in 2020?', { kind: 'decline', closest: 'ibcbr' }],
  ],
};

/** The metrics change and growth can take: levels a visitor would ask about, not changes or building blocks. */
const levels = (dataset) => Object.keys(P.metrics).filter((m) => P.metrics[m].dataset === dataset && !P.metrics[m].is_change && !P.metrics[m].building_block);

/** The system prompt for one question: the published lists of the datasets it is about. */
export function buildPrompt(sections = ['ledger', 'power']) {
  const L = [];
  const has = (ds) => sections.includes(ds);
  L.push('Turn one question into one JSON request for Ask the Lab, which answers only from governed figures.');
  L.push('Reply with the JSON only. Never answer the question and never put a figure in the request.');
  L.push('');
  if (has('ledger')) {
    L.push(`LEDGER: ${P.datasets.ledger.about}. Asked in October 2026: last month 2026-09, last quarter 2026-Q3, this year 2026 (January to September), last year 2025.`);
    L.push(`Metrics, any months: ${Object.keys(P.metrics).filter((m) => P.metrics[m].dataset === 'ledger').map((m) => `${m} (${P.metrics[m].plain})`).join('; ')}.`);
    L.push(`company: ${P.areas.company.values.join('; ')}. except: a company to leave out.`);
    const byMetric = {};
    for (const [a, m] of Object.entries(P.areas.account.values)) (byMetric[m] ??= []).push(a);
    L.push(`account (calendar months, quarters, years): ${Object.entries(byMetric).map(([m, as]) => `${as.join(', ')} (${m})`).join('; ')}.`);
    L.push('No area means all companies.');
    L.push('');
  }
  if (has('power')) {
    L.push(`BRAZIL: ${P.datasets.power.about}. No area means Brazil as a whole.`);
    L.push(`subsystem, the grid's regions: ${Object.entries(P.areas.subsystem.values).map(([k, v]) => `${k} ${v}`).join('; ')}.`);
    L.push(`state: a two-letter code, ${Object.keys(P.areas.state.values).join(' ')}.`);
    for (const [family, heading] of Object.entries(P.families)) {
      const names = Object.keys(P.metrics).filter((m) => P.metrics[m].family === family);
      L.push(`${heading}:`);
      for (const m of names.filter((n) => !P.metrics[n].building_block)) L.push(`- ${m}: ${P.metrics[m].plain}${periodsLine(m)}`);
      const blocks = names.filter((n) => P.metrics[n].building_block);
      if (blocks.length) L.push(`- also: ${blocks.map((m) => `${m} (${P.metrics[m].plain})`).join('; ')}`);
    }
    L.push('');
  }
  L.push('PERIODS: 2020 a year, 2020-Q2 a quarter, 2020-04 a month, 2020-W16 an ISO week, 2020-04-15 a day.');
  L.push('FIELDS, only these:');
  L.push('kind: "figure" (default); "why" if it asks whether something caused something; "decline" if no metric measures what is asked.');
  L.push('metric; at most one area field; period, or from and to for a span.');
  L.push('by: an area field, hour, day, week, month, quarter or year, to list figures; sort "asc"/"desc" and top n rank them.');
  L.push('calc: growth (each period against the last; needs by); change (base to compared, each a period or [first, last]; with a second series it gives the gap between the changes); correlation (metric against with; needs by and a span); before_after (split: first period after; with: a control).');
  L.push('with: the second series, {"metric": ..., plus its area}.');
  if (has('power')) {
    L.push(`change and growth take levels (${levels('power').join(', ')}), never a metric that is already a % change or a gap. To compare how two series moved, use calc change with both as levels.`);
  }
  L.push('reading: if a word fits two readings, use one and give the other: {"word": ..., "metric": ...} or {"word": ..., "period": ...}.');
  L.push('closest: with "decline", the nearest metric, if any.');
  L.push('');
  L.push('EXAMPLES');
  for (const ds of ['ledger', 'power']) {
    if (has(ds)) for (const [q, r] of EXAMPLES[ds]) L.push(`${q}\n${JSON.stringify(r)}`);
  }
  return L.join('\n');
}

// Reading the model's reply ----------------------------------------------------------------------
/** The first balanced {...} from position `from`, skipping braces inside JSON strings. */
function balancedObject(text, from) {
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = from; i < text.length; i++) {
    const c = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (c === '\\') escaped = true;
      else if (c === '"') inString = false;
    } else if (c === '"') inString = true;
    else if (c === '{') depth++;
    else if (c === '}' && --depth === 0) return text.slice(from, i + 1);
  }
  return null;
}

/** The request object in a model reply (an object, or text with one JSON object in it), or null. */
export function readRequest(reply) {
  if (reply && typeof reply === 'object' && !Array.isArray(reply)) return reply;
  if (typeof reply !== 'string') return null;
  for (let i = reply.indexOf('{'), tries = 0; i !== -1 && tries < 20; i = reply.indexOf('{', i + 1), tries++) {
    const candidate = balancedObject(reply, i);
    if (!candidate) continue;
    try {
      const o = JSON.parse(candidate);
      if (o && typeof o === 'object' && !Array.isArray(o)) return o;
    } catch {
      // try the next "{"
    }
  }
  return null;
}

// Periods ----------------------------------------------------------------------------------------
const pad = (n) => String(n).padStart(2, '0');
const iso = (d) => d.toISOString().slice(0, 10);
const lastOfMonth = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();

/** A period label as {grain, label, start, end}, or null when it is not one of the five forms. */
/** What a request said, quoted and cut to 40 characters: a refusal repeats a name, never a message. */
const quoted = (x) => {
  const s = JSON.stringify(x ?? null) ?? 'null';
  return s.length > 42 ? `${s.slice(0, 40)}…"` : s;
};

export function parsePeriod(text) {
  const s = String(text ?? '').trim();
  let m;
  if ((m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s))) {
    const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    if (iso(d) !== s) return null;
    return { grain: 'day', label: s, start: s, end: s };
  }
  if ((m = /^(\d{4})-W(\d{1,2})$/i.exec(s))) {
    const y = +m[1];
    const w = +m[2];
    const jan4 = new Date(Date.UTC(y, 0, 4));
    const monday = new Date(jan4.getTime() - ((jan4.getUTCDay() + 6) % 7) * 864e5 + (w - 1) * 7 * 864e5);
    const thursday = new Date(monday.getTime() + 3 * 864e5);
    if (w < 1 || thursday.getUTCFullYear() !== y) return null;
    return { grain: 'week', label: `${y}-W${pad(w)}`, start: iso(monday), end: iso(new Date(monday.getTime() + 6 * 864e5)) };
  }
  if ((m = /^(\d{4})-(\d{2})$/.exec(s))) {
    const y = +m[1];
    const mo = +m[2];
    if (mo < 1 || mo > 12) return null;
    return { grain: 'month', label: s, start: `${s}-01`, end: `${s}-${pad(lastOfMonth(y, mo))}` };
  }
  if ((m = /^(\d{4})-Q([1-4])$/i.exec(s))) {
    const y = +m[1];
    const q = +m[2];
    return { grain: 'quarter', label: `${y}-Q${q}`, start: `${y}-${pad(3 * q - 2)}-01`, end: `${y}-${pad(3 * q)}-${pad(lastOfMonth(y, 3 * q))}` };
  }
  if ((m = /^(\d{4})$/.exec(s))) return { grain: 'year', label: s, start: `${s}-01-01`, end: `${s}-12-31` };
  return null;
}

// Checking a request ------------------------------------------------------------------------------
class Refusal extends Error {}
const refuse = (message) => {
  throw new Refusal(message);
};
const list = (xs) => xs.join(', ');

/** Every governed metric, with what it covers for one area dimension: {grain: [first day, last day]}. */
const coverage = (metric, dimension) => P.metrics[metric].coverage[dimension] ?? {};

function metricOf(name) {
  if (typeof name !== 'string' || !P.metrics[name]) refuse(`Unknown metric ${quoted(name)}. Ask the Lab's metrics: ${list(Object.keys(P.metrics))}.`);
  return name;
}

function findValue(values, given, what) {
  const keys = Array.isArray(values) ? values : Object.keys(values);
  const g = norm(given);
  const hit = keys.find((k) => norm(k) === g) ?? (Array.isArray(values) ? null : keys.find((k) => norm(values[k]) === g));
  if (!hit) refuse(`No ${what} called ${quoted(given)} in the data. Valid values: ${list(Array.isArray(values) ? keys : keys.map((k) => `${k} (${values[k]})`))}.`);
  return hit;
}

/** {metric, dimension, label} for a request (or a `with`) and its area fields. */
export function seriesOf(obj, metric) {
  const spec = P.metrics[metric];
  const given = AREA_FIELDS.filter((f) => obj[f] !== undefined && obj[f] !== null && obj[f] !== '');
  if (given.length > 1) refuse(`Name at most one area; this names ${list(given)}.`);
  if (!given.length) {
    const all = spec.dataset === 'ledger' ? P.areas.company.all : 'Brazil';
    return { metric, dimension: 'all', label: all };
  }
  const field = given[0];
  if (!spec.areas.includes(field)) {
    refuse(`${metric} has no figures by ${field}. ${spec.areas.length ? `Its areas: ${list(spec.areas)}.` : 'It is for Brazil as a whole.'}`);
  }
  const what = field === 'except' ? 'company' : field;
  const label = findValue(P.areas[field].values, obj[field], what);
  if (field === 'account' && P.areas.account.values[label] !== metric) {
    refuse(`${label} is an account of ${P.areas.account.values[label]}, not of ${metric}.`);
  }
  return { metric, dimension: field, label };
}

const spanOfMonths = (a, b) => ({ start: a.start, end: b.end });

/** The period or span a request names: {kind: 'one'|'span', grain, start, end, label, first, last}. */
function periodsOf(req) {
  if (req.period !== undefined && (req.from !== undefined || req.to !== undefined)) refuse('Give period, or from and to, not both.');
  if (req.period !== undefined) {
    const p = parsePeriod(req.period);
    if (!p) refuse(`Unknown period ${quoted(req.period)}. Periods look like 2020, 2020-Q2, 2020-04, 2020-W16 or 2020-04-15.`);
    return { kind: 'one', ...p, first: p, last: p };
  }
  if (req.from !== undefined || req.to !== undefined) {
    const a = parsePeriod(req.from ?? req.to);
    const b = parsePeriod(req.to ?? req.from);
    if (!a || !b) refuse('from and to must each be a period: 2020, 2020-Q2, 2020-04, 2020-W16 or 2020-04-15.');
    if (a.start > b.end) refuse(`from (${a.label}) comes after to (${b.label}).`);
    return { kind: 'span', grain: a.grain === b.grain ? a.grain : null, label: `${a.label} to ${b.label}`, ...spanOfMonths(a, b), first: a, last: b };
  }
  return null;
}

/** A span given as one label or as [first, last], for change's base and compared. */
function windowOf(value, name) {
  const pair = Array.isArray(value) ? value : [value, value];
  if (pair.length !== 2) refuse(`${name} must be a period or [first, last].`);
  const a = parsePeriod(pair[0]);
  const b = parsePeriod(pair[1]);
  if (!a || !b) refuse(`${name} must be periods like 2020, 2020-Q2, 2020-04, 2020-W16 or 2020-04-15.`);
  if (a.grain !== b.grain) refuse(`${name} must give both ends at the same level of detail.`);
  if (a.start > b.end) refuse(`${name} starts after it ends.`);
  return { grain: a.grain, start: a.start, end: b.end, label: a.label === b.label ? a.label : `${a.label} to ${b.label}` };
}

function topOf(req) {
  if (req.sort !== undefined && !['asc', 'desc'].includes(req.sort)) refuse('sort must be "asc" or "desc".');
  if (req.top === undefined) return null;
  if (!Number.isInteger(req.top) || req.top < 1 || req.top > MAX_TOP) refuse(`top must be a whole number from 1 to ${MAX_TOP}.`);
  return req.top;
}

/** The governed data's first and last day for a series at a grain, or null when it has none. */
export function covered(series, grain) {
  const c = coverage(series.metric, series.dimension)[grain];
  return c ? { start: c[0], end: c[1] } : null;
}

function ledgerSpan(series, p) {
  // The ledger is monthly: a year, quarter or month, or a run of whole months.
  if (['day', 'week'].includes(p.first.grain) || ['day', 'week'].includes(p.last.grain)) {
    refuse('The ledger has monthly figures; ask for months, quarters or years.');
  }
  const all = Object.values(coverage(series.metric, 'all'));
  const coverStart = all.map((c) => c[0]).sort()[0];
  const coverEnd = all.map((c) => c[1]).sort().at(-1);
  return { start: p.start, end: p.end, coverStart, coverEnd };
}

/** The request without fields left empty: null or "" means not given. */
function given(o) {
  if (!o || typeof o !== 'object' || Array.isArray(o)) return o;
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== null && v !== ''));
}

/** A checked request as a plan the answer code can run, or a Refusal. */
export function plan(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) refuse('The request must be one JSON object.');
  const req = given(raw);
  if (req.with !== undefined) req.with = given(req.with);
  if (req.reading !== undefined) req.reading = given(req.reading);
  if (typeof req.top === 'string' && /^\d+$/.test(req.top)) req.top = Number(req.top);
  const unknown = Object.keys(req).filter((k) => !FIELDS.includes(k));
  if (unknown.length) refuse(`Unknown field ${list(unknown.map((k) => quoted(k)))}. Fields: ${list(FIELDS)}.`);
  const kind = req.kind ?? 'figure';
  if (!KINDS.includes(kind)) refuse(`kind must be one of ${list(KINDS)}.`);
  if (kind === 'decline') {
    const closest = req.closest ? metricOf(req.closest) : null;
    return { type: 'decline', closest };
  }
  const metric = metricOf(req.metric);
  const spec = P.metrics[metric];
  const series = seriesOf(req, metric);
  const why = kind === 'why';
  const top = topOf(req);

  if (req.calc !== undefined) {
    if (!CALCS.includes(req.calc)) refuse(`calc must be one of ${list(CALCS)}.`);
    const other = req.with !== undefined ? withSeries(req.with) : null;
    if (['change', 'growth'].includes(req.calc)) {
      // A metric that is already a change would give a change of a change: refused, with what to ask instead.
      for (const m of [metric, ...(other ? [other.metric] : [])]) {
        if (P.metrics[m].is_change) {
          refuse(`${m} is already a change, so ${req.calc} would give a change of a change. Ask for ${m} for one period, or use ${req.calc} on a level: ${list(levels(P.metrics[m].dataset))}.`);
        }
      }
    }
    if (req.calc === 'change') {
      if (req.base === undefined || req.compared === undefined) refuse('change needs base and compared.');
      const base = windowOf(req.base, 'base');
      const compared = windowOf(req.compared, 'compared');
      if (base.grain !== compared.grain) refuse('base and compared must be at the same level of detail.');
      if (base.end >= compared.start && compared.end >= base.start) refuse('base and compared must not overlap.');
      return { type: 'calc', calc: 'change', why, series, other, grain: base.grain, base, compared };
    }
    const p = periodsOf(req);
    if (!p) refuse(`${req.calc} needs a span: from and to, or one period to look inside.`);
    const grain = req.by;
    if (!GRAINS.includes(grain)) refuse(`${req.calc} needs by: ${list(GRAINS)}.`);
    if (req.calc === 'correlation' && !other) refuse('correlation needs with: the second series.');
    const out = { type: 'calc', calc: req.calc, why, series, other, grain, span: { start: p.start, end: p.end, label: p.label } };
    if (req.calc === 'before_after') {
      const split = parsePeriod(req.split);
      if (!split || split.grain !== grain) refuse(`before_after needs split: the first ${grain} after the change.`);
      out.split = split;
    }
    return out;
  }
  if (req.with !== undefined || req.base !== undefined || req.compared !== undefined || req.split !== undefined) {
    refuse('with, base, compared and split go with calc.');
  }

  const p = periodsOf(req);
  if (!p) refuse('Name a period: period, or from and to.');
  const reading = readingOf(req, metric, series, p);

  if (req.by !== undefined) {
    if (!BY.includes(req.by)) refuse(`by must be one of ${list(BY)}.`);
    if (['company', 'account', 'subsystem', 'state'].includes(req.by)) {
      if (!spec.areas.includes(req.by)) refuse(`${metric} has no figures by ${req.by}. ${spec.areas.length ? `Its areas: ${list(spec.areas)}.` : 'It is for Brazil as a whole.'}`);
      if (series.dimension !== 'all') refuse(`Listing by ${req.by} covers every ${req.by}; leave the ${series.dimension} out.`);
      const per = one(series, p, spec);
      if (per.span) refuse(`Listing by ${req.by} takes one period; ${p.label} is more than one. Ask for one year, quarter, month, week or day.`);
      return { type: 'list', by: req.by, why, series, period: per, sort: req.sort ?? null, top };
    }
    if (req.by === 'hour') {
      if (!spec.hours.length) refuse(`${metric} has no figures by hour of the day. ${list(Object.keys(P.metrics).filter((m) => P.metrics[m].hours.length))} do.`);
      const per = one(series, p, spec);
      if (!spec.hours.includes(per.grain)) refuse(`${metric} is by hour of the day for a ${list(spec.hours)} only.`);
      return { type: 'list', by: 'hour', why, series, period: per, sort: req.sort ?? null, top };
    }
    if (!covered(series, req.by)) refuse(`${metric} has no figures by ${req.by}. It has: ${list(Object.keys(coverage(metric, series.dimension)))}.`);
    return { type: 'list', by: req.by, why, series, span: { start: p.start, end: p.end, label: p.label }, sort: req.sort ?? null, top };
  }
  if (req.sort !== undefined || req.top !== undefined) refuse('sort and top go with by.');
  return { type: 'figure', why, series, period: one(series, p, spec), reading };
}

/** One figure's period: a ledger run of months, or a power period at one grain. */
function one(series, p, spec) {
  if (spec.dataset === 'ledger') return { ledger: true, ...ledgerSpan(series, p), label: p.label };
  if (p.kind === 'one') {
    if (!covered(series, p.grain)) {
      refuse(`${series.metric} has no figures by ${p.grain}. It has: ${list(Object.keys(coverage(series.metric, series.dimension)))}.`);
    }
    return { grain: p.grain, label: p.label, start: p.start, end: p.end };
  }
  // A span that is exactly one coarser period (2020-01 to 2020-12 is 2020) reads that period.
  for (const g of ['quarter', 'year']) {
    const whole = parsePeriod(g === 'year' ? p.start.slice(0, 4) : `${p.start.slice(0, 4)}-Q${Math.floor((+p.start.slice(5, 7) - 1) / 3) + 1}`);
    if (whole && whole.start === p.start && whole.end === p.end) return { grain: g, label: whole.label, start: whole.start, end: whole.end };
  }
  return { grain: p.grain, label: p.label, start: p.start, end: p.end, span: true };
}

function withSeries(w) {
  if (!w || typeof w !== 'object' || Array.isArray(w)) refuse('with must be an object: {"metric": ..., plus its area}.');
  const unknown = Object.keys(w).filter((k) => !['metric', ...AREA_FIELDS].includes(k));
  if (unknown.length) refuse(`with takes metric and one area only, not ${list(unknown)}.`);
  return seriesOf(w, metricOf(w.metric));
}

function readingOf(req, metric, series, p) {
  if (req.reading === undefined) return null;
  const r = req.reading;
  if (!r || typeof r !== 'object' || Array.isArray(r)) refuse('reading must be an object: {"word": ..., "metric": ...} or {"word": ..., "period": ...}.');
  const unknown = Object.keys(r).filter((k) => !['word', 'metric', 'period'].includes(k));
  if (unknown.length) refuse(`reading takes word, metric or period, not ${list(unknown)}.`);
  if ((r.metric === undefined) === (r.period === undefined)) refuse('reading gives one other metric or one other period.');
  if (r.metric !== undefined) {
    const m = metricOf(r.metric);
    if (P.metrics[m].dataset !== P.metrics[metric].dataset) refuse('reading must stay in the same data.');
    const s = seriesOf({ [series.dimension]: series.dimension === 'all' ? undefined : series.label }, m);
    return { word: typeof r.word === 'string' ? r.word : '', series: s, p };
  }
  const q = parsePeriod(r.period);
  if (!q) refuse(`Unknown period ${quoted(r.period)} in reading.`);
  return { word: typeof r.word === 'string' ? r.word : '', series, p: { kind: 'one', ...q, first: q, last: q } };
}

/** {ok: true, plan} for a request built from the published lists, or {ok: false, message}. */
export function checkRequest(req) {
  try {
    return { ok: true, plan: plan(req) };
  } catch (err) {
    if (err instanceof Refusal) return { ok: false, message: err.message };
    throw err;
  }
}
