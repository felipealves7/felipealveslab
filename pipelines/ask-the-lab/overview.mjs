// The answers a visitor gets without a question of their own: an overview of each place in 2020, and
// the starter questions shown on /lab/brazil-lockdown-power-load.
//
//   node pipelines/ask-the-lab/overview.mjs            # writes overviews.json and cities.json
//   node pipelines/ask-the-lab/overview.mjs --check    # exit 1 if either saved file differs
//
// Every figure is read from the governed rows (governed.sql) and worded by the templates below; no
// model is called. The page shows these answers as they are and the Worker returns them for a general
// question ("How was Santa Catarina?"), so neither uses up the day's questions.
//
// cities.json lists Brazil's cities by state, from data/reference/cities.csv (IBGE), for places.mjs.

import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { PUBLISHED as P } from './router.mjs';
import { show } from './answer.mjs';
import { openGoverned } from './local-d1.mjs';

const ROOT = new URL('../../', import.meta.url);
const OVERVIEWS = new URL('./overviews.json', import.meta.url);
const CITIES = new URL('./cities.json', import.meta.url);
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const APRIL = '2020-04';

const month = (label) => `${MONTHS[+label.slice(5, 7) - 1]} ${label.slice(0, 4)}`;
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const score = (v) => v.toFixed(0);
const fall = (v) => (v < 0 ? `${show(-v, '%')} below normal` : `${show(v, '%')} above normal`);
const ordinal = (n) => `${n}${n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;
const NORMAL = 'Normal is the average of the same month in 2018 and 2019.';
const RULES = 'The rules score runs from 0 to 100. It counts what governments ordered, not what people did.';
const NATIONAL = 'This lab has the economy for Brazil as a whole only.';

const csv = (path) => {
  const [head, ...lines] = readFileSync(new URL(path, ROOT), 'utf8').trim().split('\n').map((l) => l.split(','));
  return lines.map((l) => Object.fromEntries(head.map((k, i) => [k, l[i]])));
};

/** Each state's part of the power grid, as the page's bridge table assigns it. */
export const gridRegions = () => Object.fromEntries(csv('data/power-lockdown/bridge.csv').map((r) => [r.state, r.subsystem]).sort());

/** {SC: ["Abdon Batista", ...], ...} from the reference table. */
export function citiesByState() {
  const out = {};
  for (const { city, state } of csv('data/reference/cities.csv')) (out[state] ??= []).push(city);
  return Object.fromEntries(Object.entries(out).sort().map(([s, names]) => [s, names.sort()]));
}

export async function buildOverviews(db = openGoverned()) {
  const rows = async (sql, ...params) => (await db.prepare(sql.replaceAll('{rows}', P.view)).bind(...params).all()).results;
  /** A metric's months of 2020 for one area: {'2020-04': value}. */
  const months = async (metric, dimension, label) => Object.fromEntries((await rows(
    `SELECT period, value FROM {rows} WHERE metric = ?1 AND grain = 'month' AND dimension = ?2 AND label = ?3 AND period LIKE '2020-%' AND hour = '' ORDER BY period`,
    metric, dimension, label)).map((r) => [r.period, r.value]));
  const ranked = await rows(`SELECT label, value, RANK() OVER (ORDER BY value DESC) AS place, COUNT(*) OVER (PARTITION BY value) AS sharing, COUNT(*) OVER () AS states
    FROM {rows} WHERE metric = 'state_stringency' AND grain = 'month' AND dimension = 'state' AND period = ?1 AND hour = '' ORDER BY value DESC, label`, APRIL);
  const stateName = { ...P.areas.state.values, DF: 'the Federal District' }; // in English, as the page writes it
  const gridName = P.areas.subsystem.values;
  const grid = gridRegions();
  const sources = (...metrics) => [...new Set(metrics.map((m) => P.metrics[m].source))].join('; ');
  const SOURCE = sources('state_stringency', 'load_change_calendar_pct', 'activity_change_pct');

  const load = { BR: await months('load_change_calendar_pct', 'all', 'Brazil') };
  const rules = { BR: await months('state_stringency', 'all', 'Brazil') };
  for (const g of Object.keys(gridName)) load[g] = await months('load_change_calendar_pct', 'subsystem', g);
  for (const g of Object.keys(gridName)) rules[`grid ${g}`] = await months('stringency', 'subsystem', g);
  for (const s of Object.keys(stateName)) rules[s] = await months('state_stringency', 'state', s);
  const economy = await months('activity_change_pct', 'all', 'Brazil');

  const strictest = (series) => Object.entries(series).reduce((a, b) => (b[1] > a[1] ? b : a));
  /** When power use was next at or above normal, after April. */
  const back = (series) => Object.keys(series).find((p) => p > APRIL && series[p] >= 0) ?? null;
  const recovery = (who, series) => (back(series) ? ` ${who} was back to normal or above in ${month(back(series))}.` : ` ${who} stayed below normal for the rest of the year.`);
  const economyLine = `Brazil's economic activity was ${fall(economy[APRIL])} in April 2020. ${NATIONAL}`;

  const states = {};
  for (const [s, name] of Object.entries(stateName)) {
    const r = ranked.find((x) => x.label === s);
    const [top] = strictest(rules[s]);
    const g = grid[s];
    // Counted from the nearer end: 2nd strictest, 3rd loosest.
    const fromBottom = r.states - r.place - r.sharing + 2;
    const [n, end] = r.place <= fromBottom ? [r.place, 'strictest'] : [fromBottom, 'loosest'];
    const place = `${r.sharing > 1 ? 'joint ' : ''}${n === 1 ? '' : `${ordinal(n)} `}${end}`;
    states[s] = {
      title: `${cap(name)} in 2020`,
      facts: [
        ['Lockdown rules', `${cap(name)} had the ${place} rules of Brazil's ${r.states} states in April 2020: ${score(r.value)} out of 100, against an average of ${score(rules.BR[APRIL])}. ${top === APRIL ? 'That was its strictest month of the year.' : `Its strictest month of the year was ${month(top)}.`}`],
        ['Power use', `Power is published for four regions of the grid, not for each state. ${cap(name)} is in the ${gridName[g]} region, where April's power use was ${fall(load[g][APRIL])}. Brazil's was ${fall(load.BR[APRIL])}.${recovery('The region', load[g])}`],
        ['The economy', economyLine],
      ],
      note: `${NORMAL} ${RULES}`,
      source: SOURCE,
    };
  }
  const regions = {};
  for (const [g, name] of Object.entries(gridName)) {
    const members = Object.keys(grid).filter((s) => grid[s] === g).map((s) => stateName[s]).sort((a, b) => a.localeCompare(b, 'pt'));
    regions[g] = {
      title: `The ${name} in 2020`,
      facts: [
        ['Lockdown rules', `The ${name}'s rules scored ${score(rules[`grid ${g}`][APRIL])} out of 100 in April 2020. Its states are weighted by the size of their power grid.`],
        ['Power use', `April's power use was ${fall(load[g][APRIL])}. Brazil's was ${fall(load.BR[APRIL])}.${recovery('The region', load[g])}`],
        ['The economy', economyLine],
        ['States in it', `${cap(members.join(', '))}.`],
      ],
      note: `${NORMAL} ${RULES}`,
      source: sources('stringency', 'load_change_calendar_pct', 'activity_change_pct'),
    };
  }
  const first = ranked[0];
  const last = ranked.at(-1);
  const brazil = {
    title: 'Brazil in 2020',
    facts: [
      ['Lockdown rules', `The average state scored ${score(rules.BR[APRIL])} out of 100 in April 2020. ${stateName[first.label]} had the strictest rules, at ${score(first.value)}, and ${stateName[last.label]} the loosest, at ${score(last.value)}.`],
      ['Power use', `April's power use was ${fall(load.BR[APRIL])}.${recovery('It', load.BR)}`],
      ['The economy', `Economic activity was ${fall(economy[APRIL])} in April 2020, a deeper fall than power use.`],
    ],
    note: `${NORMAL} ${RULES}`,
    source: SOURCE,
  };
  if (!(economy[APRIL] < load.BR[APRIL])) throw new Error("Brazil's overview says activity fell further than power use; the figures no longer do");

  // The starter questions: what most people would ask first, answered from the same rows.
  const byRules = Object.keys(gridName).sort((a, b) => rules[`grid ${b}`][APRIL] - rules[`grid ${a}`][APRIL]);
  const byFall = Object.keys(gridName).sort((a, b) => load[a][APRIL] - load[b][APRIL]);
  const [strict, deep] = [byRules[0], byFall[0]];
  if (strict === deep) throw new Error('The strictest region is now the one whose power use fell most; reword the starter');
  const starters = [
    { question: 'What fell more, power use or the economy?',
      text: `The economy. In April 2020 Brazil's economic activity was ${fall(economy[APRIL])}, and its power use ${fall(load.BR[APRIL])}.`,
      note: NORMAL, source: sources('activity_change_pct', 'load_change_calendar_pct') },
    { question: 'Which states had the strictest and the loosest rules?',
      text: `In April 2020 ${stateName[first.label]} had the strictest, at ${score(first.value)} out of 100, then ${stateName[ranked[1].label]} at ${score(ranked[1].value)} and ${stateName[ranked[2].label]} at ${score(ranked[2].value)}. The loosest was ${stateName[last.label]}, at ${score(last.value)}. The average was ${score(rules.BR[APRIL])}.`,
      note: RULES, source: sources('state_stringency') },
    { question: 'Did stricter places use less power?',
      text: `This data can't show that they did. Of the four regions the grid reports, the ${gridName[strict]} had the strictest rules in April 2020 (${score(rules[`grid ${strict}`][APRIL])} out of 100), yet power use fell further in the ${gridName[deep]}: ${fall(load[deep][APRIL])}, against ${show(-load[strict][APRIL], '%')} in the ${gridName[strict]}.`,
      note: `Four regions are too few to settle it. ${NORMAL}`, source: sources('stringency', 'load_change_calendar_pct') },
    { question: 'When did power use get back to normal?',
      text: `In ${month(back(load.BR))}, when Brazil's power use was ${fall(load.BR[back(load.BR)])}. In April 2020, the deepest month, it was ${fall(load.BR[APRIL])}.`,
      note: NORMAL, source: sources('load_change_calendar_pct') },
  ];
  if (Object.entries(load.BR).some(([, v]) => v < load.BR[APRIL])) throw new Error('April 2020 is no longer the deepest month; reword the starter');
  return { about: "Overviews and starter answers. Written by pipelines/ask-the-lab/overview.mjs from governed.sql; do not edit by hand.", build: P.build, grid, starters, brazil, states, regions };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const files = [[OVERVIEWS, JSON.stringify(await buildOverviews(), null, 1) + '\n'], [CITIES, JSON.stringify(citiesByState()).replaceAll('],', '],\n') + '\n']];
  for (const [url, text] of files) {
    const name = url.pathname.split('/').at(-1);
    if (!process.argv.includes('--check')) { writeFileSync(url, text); console.log(`wrote pipelines/ask-the-lab/${name}`); }
    else if (readFileSync(url, 'utf8') !== text) { console.error(`${name} is stale: run node pipelines/ask-the-lab/overview.mjs`); process.exitCode = 1; }
    else console.log(`${name} is up to date`);
  }
}
