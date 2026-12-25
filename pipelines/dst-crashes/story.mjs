// The picture on /lab/spring-clock-change-road-deaths, from data/dst-crashes/window.csv: road deaths on each day
// around the second Sunday of March, one state in one spring at the back, then more states and more springs piled
// on, line by line. Writes data/dst-crashes/story.json.
//
// Usage: node pipelines/dst-crashes/story.mjs   (no network)
//
// - A unit is one state in one spring. Virginia comes first, then the others from A to Z, then the next spring.
// - A line is the deaths of all units so far on each day, against an ordinary day of that weekday, minus one:
//   0.08 is 8% more deaths than on an ordinary day.
// - Ordinary days are the comparison days fixed in analyse.mjs, with their weekends. One pile's weekday pattern
//   (more deaths on Saturdays than on Tuesdays) is too noisy to read from a few crashes, so every line in a group
//   uses the pattern of the whole group.
// - "change": springs in which the clocks changed on that Sunday (2007 on, without 2020, as in analyse.mjs).
//   "none": the same Sunday while the change was still in April (1996 to 2006), so nobody's clock moved.
import { readFileSync, writeFileSync } from 'node:fs';
import { parseWindow, estimate, range, TREAT, CONTROL, EXCLUDE_YEARS } from './analyse.mjs';

const DATA = new URL('../../data/dst-crashes/', import.meta.url);
export const FROM = -14;
export const DAYS = 28;
export const FIRST_STATE = 'VA';
export const SPRINGS = { change: range(2007, 2024, EXCLUDE_YEARS), none: range(1996, 2006) };
/** The comparison weeks' weekends, which the work-week estimate has no use for. */
const WEEKENDS = [-14, -8, -7, -1, 7, 13];
const ORDINARY = [...CONTROL, ...WEEKENDS];

const sum = (v) => v.reduce((a, b) => a + b, 0);
const mod7 = (o) => ((o % 7) + 7) % 7;
const round = (x, d) => Math.round(x * 10 ** d) / 10 ** d || 0;            // never a minus zero
const at = (days, offsets) => sum(offsets.map((o) => days[o - FROM]));

/** Deaths per day for one state in one spring: [spring][state] = 28 numbers. */
export function deathsByUnit(rows, springs) {
  const mine = rows.filter((r) => r.anchor === 'march2' && r.group === 'observing');
  const states = [...new Set(mine.map((r) => r.state))].sort((a, b) => (b === FIRST_STATE) - (a === FIRST_STATE) || a.localeCompare(b));
  const table = springs.map(() => states.map(() => new Array(DAYS).fill(0)));
  for (const r of mine) {
    const s = springs.indexOf(r.year), d = r.offset - FROM;
    if (s >= 0 && d >= 0 && d < DAYS) table[s][states.indexOf(r.state)][d] += r.deaths;
  }
  return { states, table };
}

/** An ordinary week's pattern over the 28 days: the mean of the ordinary days with the same weekday, scaled to 1. */
export function weekdayPattern(total) {
  const means = Array.from({ length: 7 }, (_, w) => { const same = ORDINARY.filter((o) => mod7(o) === w); return at(total, same) / same.length; });
  const days = Array.from({ length: DAYS }, (_, d) => means[mod7(d + FROM)]);
  const level = sum(days) / DAYS;
  return days.map((v) => v / level);
}

/** Which piles get a line: the first unit, then every second one for the first 48, then every eighth. */
export const keeps = (k) => k === 1 || (k <= 48 ? k % 2 === 0 : k % 8 === 0);

/** The lines, back to front. */
export function pileUp(table) {
  const units = table.flat();
  const total = units.reduce((a, u) => a.map((v, i) => v + u[i]), new Array(DAYS).fill(0));
  const pattern = weekdayPattern(total);
  const share = at(pattern, ORDINARY);
  const run = new Array(DAYS).fill(0);
  const lines = [];
  units.forEach((u, i) => {
    u.forEach((v, d) => { run[d] += v; });
    if (keeps(i + 1)) { const level = at(run, ORDINARY) / share; lines.push(run.map((v, d) => round(v / (level * pattern[d]) - 1, 3))); }
  });
  return lines;
}

/** Deaths from Monday to Friday against an ordinary Monday to Friday, spring by spring and as springs pile up. */
export function bySpring(table) {
  const springs = table.map((states) => states.reduce((a, u) => a.map((v, i) => v + u[i]), new Array(DAYS).fill(0)));
  const ordinary = (days) => (at(days, CONTROL) * TREAT.length) / CONTROL.length;
  const pile = new Array(DAYS).fill(0);
  return {
    extra: springs.map((days) => round(at(days, TREAT) - ordinary(days), 1)),
    share: springs.map((days) => { days.forEach((v, i) => { pile[i] += v; }); return round(at(pile, TREAT) / ordinary(pile) - 1, 4); }),
  };
}

export function story(rows) {
  const out = { lines: {}, springs: SPRINGS, extra: {}, share: {}, facts: {} };
  for (const [name, springs] of Object.entries(SPRINGS)) {
    const { states, table } = deathsByUnit(rows, springs);
    out.lines[name] = pileUp(table);
    const s = bySpring(table);
    out.extra[name] = s.extra; out.share[name] = s.share;
    const e = estimate(rows, { label: name === 'change' ? 'Second Sunday of March, the clocks change' : 'Second Sunday of March, the clocks do not change', field: 'deaths', years: springs, filter: (r) => r.group === 'observing' && r.anchor === 'march2' });
    out.facts[name] = {
      label: e.label, years: e.years, springs: e.nYears, states: states.length,
      deaths: e.treat, days: e.treatDays, ordinaryDeaths: e.control, ordinaryDays: e.controlDays,
      ratio: e.rateRatio, interval95: e.interval95,
      week: round(e.treat / e.nYears, 1), ordinaryWeek: round((e.control * TREAT.length) / CONTROL.length / e.nYears, 1),
      extraPerSpring: e.excessPerYear, extraInterval95: e.excessInterval95,
      extraPerState: round(e.excessPerYear / states.length, 2),
    };
  }
  return out;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const out = story(parseWindow(readFileSync(new URL('window.csv', DATA), 'utf8')));
  writeFileSync(new URL('story.json', DATA), `${JSON.stringify(out)}\n`);
  console.log(JSON.stringify({ ...out, lines: Object.fromEntries(Object.entries(out.lines).map(([k, v]) => [k, v.length])) }, null, 1));
}
