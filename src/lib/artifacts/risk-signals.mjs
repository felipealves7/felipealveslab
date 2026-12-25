// The example on /work/risk-analysis: what changes when three separate warning lists become one ranking?
//
// All data is synthetic: 24 synthetic companies, and three generic kinds of warning (audit findings, security
// alerts, data-check failures). It does not reproduce the framework, its metrics, or the 32% figure on the page.
// The picture above the page's words (src/lib/pictures/lists.mjs) and the tables in its folds both come from here.

import { makeRng } from './prng.mjs';

export const SIGNALS = [
  { key: 'audit', label: 'Audit findings', weight: 0.4 },
  { key: 'security', label: 'Security alerts', weight: 0.35 },
  { key: 'dataChecks', label: 'Data-check failures', weight: 0.25 },
];

/** How far down its own list each team looks. */
export const CUT = 5;
/** The market the page shows. It is picked: one company sits just under every team's five and comes first overall. */
const SHOWN = 11949;

export function buildParticipants({ seed = SHOWN, participants = 24 } = {}) {
  const rng = makeRng(seed);
  const rows = [];
  for (let i = 1; i <= participants; i++) {
    // Each list is owned by a different team and looks at a different slice, so counts are independent.
    rows.push({
      name: `Company ${String.fromCharCode(64 + i)}`,
      audit: rng.int(0, 6),
      security: rng.int(0, 9),
      dataChecks: rng.int(0, 14),
    });
  }
  return rows;
}

/** Rank of each value inside one signal, scaled to 0..1 (highest count = 1). Ties share the average rank. */
export function scaledRanks(values) {
  const order = values.map((v, i) => ({ v, i })).sort((a, b) => a.v - b.v);
  const ranks = new Array(values.length);
  let k = 0;
  while (k < order.length) {
    let end = k;
    while (end + 1 < order.length && order[end + 1].v === order[k].v) end++;
    const avg = (k + end) / 2;
    for (let m = k; m <= end; m++) ranks[order[m].i] = avg;
    k = end + 1;
  }
  const max = values.length - 1;
  return ranks.map((r) => (max === 0 ? 0 : r / max));
}

export function integratedScores(rows, signals = SIGNALS) {
  const scaled = {};
  for (const s of signals) scaled[s.key] = scaledRanks(rows.map((r) => r[s.key]));
  return rows.map((r, i) => ({
    ...r,
    score: signals.reduce((sum, s) => sum + s.weight * scaled[s.key][i], 0),
  }));
}

const topNames = (rows, key, n) =>
  [...rows]
    .sort((a, b) => b[key] - a[key] || a.name.localeCompare(b.name))
    .slice(0, n)
    .map((r) => r.name);

/** Whether a company is out of every team's five on its count alone, so that no tie decides it. */
const inNobodysFive = (row, rows) =>
  SIGNALS.every((s) => row[s.key] < rows.map((r) => r[s.key]).sort((a, b) => b - a)[CUT - 1]);

/**
 * Every company with its place on each team's list and on the three together. `hidden` marks the best placed of those
 * in nobody's five.
 */
export function rankings(options) {
  const rows = integratedScores(buildParticipants(options));
  const place = (key) => new Map([...rows].sort((a, b) => b[key] - a[key] || a.name.localeCompare(b.name)).map((r, i) => [r.name, i + 1]));
  const places = Object.fromEntries([...SIGNALS.map((s) => s.key), 'score'].map((key) => [key, place(key)]));
  const companies = rows.map((r) => ({
    name: r.name,
    ranks: { ...Object.fromEntries(SIGNALS.map((s) => [s.key, places[s.key].get(r.name)])), together: places.score.get(r.name) },
    nobodys: inNobodysFive(r, rows),
  }));
  const hidden = companies.filter((c) => c.nobodys).sort((a, b) => a.ranks.together - b.ranks.together)[0];
  return companies.map(({ nobodys, ...c }) => ({ ...c, hidden: c.name === hidden?.name }));
}

/**
 * In how many random markets a company in nobody's five makes the joined five, and in how many it comes first. The
 * market the page shows is picked; these are not.
 */
export function howOften(markets = 10000) {
  let inFive = 0;
  let first = 0;
  for (let seed = 1; seed <= markets; seed++) {
    const best = rankings({ seed }).find((c) => c.hidden)?.ranks.together ?? Infinity;
    if (best <= CUT) inFive += 1;
    if (best === 1) first += 1;
  }
  return { markets, inFive, first };
}

export function riskIllustration(options, topN = CUT) {
  const rows = buildParticipants(options);
  const scored = integratedScores(rows);
  const perList = Object.fromEntries(SIGNALS.map((s) => [s.key, topNames(rows, s.key, topN)]));
  const integrated = [...scored]
    .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name))
    .slice(0, topN);

  const onAnyList = new Set(Object.values(perList).flat());
  const appearances = (name) => SIGNALS.filter((s) => perList[s.key].includes(name)).length;
  const onMoreThanOne = [...onAnyList].filter((n) => appearances(n) > 1).length;
  // Participants the combined ranking puts in its top N although at most one single list does.
  const surfacedByCombining = integrated.filter((r) => appearances(r.name) <= 1).map((r) => r.name);

  return {
    participants: rows.length,
    topN,
    perList,
    integrated: integrated.map((r) => ({ name: r.name, score: r.score, lists: appearances(r.name) })),
    distinctOnLists: onAnyList.size,
    onMoreThanOne,
    surfacedByCombining,
  };
}
