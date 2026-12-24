// The figures and the picture on /lab/brazil-power-lunch-and-dinner, from the saved files: CCEE's hourly price
// for the southeast (data/ccee-pld-horario) beside ONS's hours (data/power-by-hour, written by fetch.mjs).
// Writes data/power-by-hour/results.json, every figure the page quotes, and story.json, what the picture draws.
//
// Usage: node pipelines/power-by-hour/analyse.mjs   (no network)
import { readFileSync, writeFileSync } from 'node:fs';
import { parsePldFile, rowDate } from '../ccee-pld/load.mjs';
import { YEARS } from './fetch.mjs';

const root = new URL('../../data/', import.meta.url);
const DATA = new URL('power-by-hour/', root);

/** An ordinary electric shower, 5,500 watts, for ten minutes: 0.917 kWh. */
export const SHOWER = { watts: 5500, minutes: 10 };
/** What a price in R$/MWh makes that shower cost, in cents. */
export const showerCents = (price) => (price * SHOWER.watts * SHOWER.minutes) / 60 / 1e6 * 100;
/** The two days the story follows: a Tuesday, and the Sunday with the most power thrown away in it. */
export const DAY = '2026-09-01';
export const SUNDAY = '2026-10-04';
/** What Brazilian homes used in 2024, in TWh (EPE, Anuário Estatístico 2025, linked on the page). */
export const HOMES_TWH = 176.5;

const HOURS = Array.from({ length: 24 }, (_, h) => h);
const sum = (v) => v.reduce((a, b) => a + b, 0);
const mean = (v) => sum(v) / v.length;
const median = (v) => { const s = [...v].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const round = (x, d = 0) => Math.round(x * 10 ** d) / 10 ** d;
export const weekday = (date) => new Date(`${date}T12:00:00Z`).getUTCDay();
const NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** Files of `date,hour,…` as a map of days, each column an array of 24 hours. */
export function readHours(text) {
  const [head, ...lines] = text.trim().split('\n');
  const [, , ...cols] = head.split(',');
  const days = new Map();
  for (const line of lines) {
    const [date, hour, ...v] = line.split(',');
    if (!days.has(date)) days.set(date, Object.fromEntries(cols.map((c) => [c, new Array(24).fill(null)])));
    cols.forEach((c, i) => { days.get(date)[c][Number(hour)] = Number(v[i]); });
  }
  return days;
}

/** The price of each hour, from CCEE's yearly files as downloaded: a map of days, 24 hours each. */
export function readPrices(texts, submarket = 'SUDESTE') {
  const days = new Map();
  for (const text of texts) {
    for (const r of parsePldFile(text).rows) {
      if (r.SUBMERCADO !== submarket) continue;
      const date = rowDate(r);
      if (!days.has(date)) days.set(date, new Array(24).fill(null));
      days.get(date)[Number(r.HORA)] = Number(r.PLD_HORA);
    }
  }
  return new Map([...days].sort(([a], [b]) => (a < b ? -1 : 1)));
}

/** A day is flat when its most expensive hour is within 10% of its cheapest. */
export const isFlat = (prices) => Math.max(...prices) / Math.min(...prices) < 1.1;

/** Working days by month: does the price climb more from lunch to dinner on the sunnier half than on the rest? */
export function sunnyDays(prices, hours, from = '2026-01-01') {
  const months = {};
  for (const [date, p] of prices) {
    const day = weekday(date);
    if (date < from || day === 0 || day === 6) continue;
    const sun = sum(hours.get(date).sun_mw.slice(9, 15));
    (months[date.slice(0, 7)] ??= []).push({ sun, climb: mean(p.slice(18, 21)) - mean(p.slice(11, 14)) });
  }
  return Object.entries(months).map(([month, days]) => {
    const middle = median(days.map((d) => d.sun));
    const of = (keep) => round(mean(days.filter(keep).map((d) => d.climb)));
    return { month, days: days.length, sunny: of((d) => d.sun >= middle), cloudy: of((d) => d.sun < middle) };
  });
}

export function analyse(prices, hours, lost, sources) {
  const dates = [...prices.keys()];
  for (const [name, days] of [['price', prices], ['use and sun', hours]]) {
    for (const d of dates) {
      const v = name === 'price' ? days.get(d) : days.get(d) && [...days.get(d).use_mw, ...days.get(d).sun_mw];
      if (!v || v.some((x) => x === null || !Number.isFinite(x))) throw new Error(`${d}: an hour of ${name} is missing`);
    }
  }
  const year = (y) => dates.filter((d) => d.startsWith(`${y}-`));
  const tuesdays = dates.filter((d) => weekday(d) === 2);
  const at = (d, h) => ({ price: prices.get(d)[h], cents: round(showerCents(prices.get(d)[h]), 1), useGw: round(hours.get(d).use_mw[h] / 1000, 1), sunGw: round(hours.get(d).sun_mw[h] / 1000, 1), sunShare: round((100 * hours.get(d).sun_mw[h]) / hours.get(d).use_mw[h], 1) });

  const now = year(2026);
  const floor = Math.min(...now.flatMap((d) => prices.get(d)));
  const ceiling = Math.max(...now.flatMap((d) => prices.get(d)));
  const climb = (days) => mean(days.map((d) => prices.get(d)[18])) / mean(days.map((d) => prices.get(d)[12]));
  const gone = (d) => HOURS.map((h) => lost.get(d).wind_mw[h] + lost.get(d).sun_mw[h]);
  for (const d of now) if (!lost.get(d) || gone(d).some((x) => !Number.isFinite(x))) throw new Error(`${d}: an hour of power thrown away is missing`);
  const goneTotal = sum(now.map((d) => sum(gone(d))));
  const goneIn = (from, to) => sum(now.map((d) => sum(gone(d).slice(from, to))));
  const lately = now.filter((d) => d >= '2026-10-01');
  const reasons = sources.thrownAwayByReasonMwh;
  const flat = Object.fromEntries(YEARS.map((y) => { const t = tuesdays.filter((d) => d.startsWith(`${y}-`)); return [y, [t.filter((d) => isFlat(prices.get(d))).length, t.length]]; }));
  const noon = at(DAY, 12), evening = at(DAY, 18);
  const sunday = at(SUNDAY, 10);
  const byWeekday = Object.fromEntries(NAMES.map((n, i) => [n, round(climb(now.filter((d) => weekday(d) === i)), 2)]));

  const results = {
    generated: sources.retrieved,
    from: dates[0], to: dates.at(-1), days: dates.length, hours: dates.length * 24, tuesdays: tuesdays.length,
    shower: { ...SHOWER, kwh: round((SHOWER.watts * SHOWER.minutes) / 60 / 1000, 3) },
    day: {
      date: DAY, weekday: NAMES[weekday(DAY)], six: at(DAY, 6), noon, evening,
      climb: round(evening.price / noon.price, 1),
      useUpPct: round(100 * (hours.get(DAY).use_mw[18] / hours.get(DAY).use_mw[12] - 1), 1),
    },
    sunday: { date: SUNDAY, weekday: NAMES[weekday(SUNDAY)], hour: 10, useGw: sunday.useGw, lostGw: round(gone(SUNDAY)[10] / 1000, 1), lostShare: round((100 * gone(SUNDAY)[10]) / hours.get(SUNDAY).use_mw[10], 1) },
    y2026: {
      days: now.length, floor, ceiling,
      noonAtFloor: now.filter((d) => prices.get(d)[12] === floor).length,
      ceilingDays: now.filter((d) => prices.get(d).includes(ceiling)),
      climbByWeekday: byWeekday,
      sinceOctoberAtFloorPct: round((100 * lately.flatMap((d) => prices.get(d)).filter((p) => p === floor).length) / (lately.length * 24)),
    },
    years: YEARS.map((y) => {
      const d = year(y);
      const spread = d.map((x) => Math.max(...prices.get(x)) / Math.min(...prices.get(x)));
      return { year: y, days: d.length, noon: round(mean(d.map((x) => prices.get(x)[12]))), evening: round(mean(d.map((x) => prices.get(x)[18]))), climb: round(climb(d), 1), spread: round(median(spread), 2), flatTuesdays: flat[y][0], tuesdays: flat[y][1] };
    }),
    thrownAway: {
      twh: round(goneTotal / 1e6, 1),
      windTwh: round(sum(now.map((d) => sum(lost.get(d).wind_mw))) / 1e6, 1),
      sunTwh: round(sum(now.map((d) => sum(lost.get(d).sun_mw))) / 1e6, 1),
      dayPct: round((100 * goneIn(7, 16)) / goneTotal),
      tenGw: round(mean(now.map((d) => gone(d)[10])) / 1000, 1),
      homesTwh: HOMES_TWH, homesPct: round((100 * goneTotal) / 1e6 / HOMES_TWH, 1),
      tooMuchPct: round((100 * reasons.ENE) / sum(Object.values(reasons))),
    },
    sunny: sunnyDays(prices, hours),
    roofs: { from: '2023-04-29', before: round(Math.max(...hours.get('2023-04-28').sun_mw) / 1000, 1), after: round(Math.max(...hours.get('2023-04-29').sun_mw) / 1000, 1) },
  };

  const gw = (v) => v.map((x) => round(x / 1000, 1));
  const story = {
    // One line per Tuesday: its date, the price of each hour in whole R$/MWh, and the sun's share of the power used, in %.
    rows: tuesdays.map((d) => [d, prices.get(d).map((p) => round(p)), HOURS.map((h) => round((100 * hours.get(d).sun_mw[h]) / hours.get(d).use_mw[h]))]),
    flat,
    // What the country used, what the sun made and what was thrown away on the two days, in GW.
    days: Object.fromEntries([['tuesday', DAY], ['sunday', SUNDAY]].map(([k, d]) => [k, { date: d, use: gw(hours.get(d).use_mw), sun: gw(hours.get(d).sun_mw), lost: gw(gone(d)) }])),
  };
  return { results, story };
}

export function load() {
  const text = (p) => readFileSync(new URL(p, root), 'utf8');
  return [
    readPrices(YEARS.map((y) => text(`ccee-pld-horario/pld_horario_${y}.csv`))),
    readHours(text('power-by-hour/hours.csv')),
    readHours(text('power-by-hour/thrown-away-2026.csv')),
    JSON.parse(text('power-by-hour/sources.json')),
  ];
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { results, story } = analyse(...load());
  writeFileSync(new URL('results.json', DATA), `${JSON.stringify(results, null, 1)}\n`);
  writeFileSync(new URL('story.json', DATA), `${JSON.stringify(story)}\n`);
  console.log(JSON.stringify(results, null, 1));
}
