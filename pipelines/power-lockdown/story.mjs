// The picture on /lab/brazil-lockdown-power-load: what day it looked like to the grid. Every day of 2020 is set
// beside an ordinary workday, Saturday and Sunday of the same month in 2018 and 2019, hour by hour, and takes the
// name of the one it is closest to. Writes data/power-lockdown/story.json.
//
// Usage: node pipelines/power-lockdown/story.mjs   (no network)
//
// - A day is a line of 24 values: Brazil's load, the four subsystems summed, one value per hour. A day with an
//   empty or zero hour is left out, as in analyse.mjs.
// - Ordinary days are the days of 2018 and 2019 with no national holiday, bridge day, Carnival or Easter day
//   (calendar.mjs). An ordinary line is the average of one kind of day in one month.
// - Closest means the smallest typical gap between two lines: the square root of the mean squared difference over
//   the 24 hours. How much power a day used and when it used it both count.
// - The test: every ordinary day of 2019 read with the lines of 2018 alone, and the other way round.
// - The yardsticks: the same reading with other reference days and other ways of measuring the gap.
import { readFileSync, writeFileSync } from 'node:fs';
import { dayNumber, isoDay, weekday, holidayOf } from './calendar.mjs';
import { readHourly, SUBSYSTEMS } from './load.mjs';

const DATA = new URL('../../data/power-lockdown/', import.meta.url);
export const KINDS = ['workday', 'saturday', 'sunday'];
export const YEARS = ['2018', '2019'];
/** The clocks of 2018, 2019 and 2020 agree from March to October: daylight saving was over by then, and not back. */
export const MONTHS = ['03', '04', '05', '06', '07', '08', '09', '10'];
/** The weeks in the picture, Monday to Sunday. */
export const SHOWN = { from: '2020-03-02', to: '2020-07-26' };
/** The month the story takes its busiest hours and its "from zero" from. */
export const FOCUS = '04';

const mean = (v) => v.reduce((a, b) => a + b, 0) / v.length;
const round = (x, d = 0) => Math.round(x * 10 ** d) / 10 ** d || 0;
const averageLine = (lines) => lines[0].map((_, h) => mean(lines.map((l) => l[h])));

/** The kind of day the calendar says it is, or null for a holiday-type day. */
export const kindOf = (date) => (holidayOf(date) ? null : weekday(date) === 0 ? 'sunday' : weekday(date) === 6 ? 'saturday' : 'workday');

/** Brazil's load by day: date → 24 values in MW. */
export function nationalDays(rows) {
  const days = new Map();
  for (const r of rows) {
    if (!days.has(r.date)) days.set(r.date, { mw: new Array(24).fill(0), whole: 0 });
    const d = days.get(r.date);
    d.mw[r.hour] += r.mw;
    if (r.mw > 0) d.whole += 1;
  }
  return new Map([...days].filter(([, d]) => d.whole === 24 * SUBSYSTEMS.length).map(([date, d]) => [date, d.mw]));
}

// ---------- How far apart two days are ----------
export const GAPS = {
  /** Both the amount of power and its hours. */
  typical: (a, b) => Math.sqrt(mean(a.map((v, h) => (v - b[h]) ** 2))),
  /** The same, without giving a big miss in one hour extra weight. */
  average: (a, b) => mean(a.map((v, h) => Math.abs(v - b[h]))),
  /** Only the amount. */
  amount: (a, b) => Math.abs(mean(a) - mean(b)),
  /** Only the hours: each day divided by its own average. */
  hours: (a, b) => { const [m, n] = [mean(a), mean(b)]; return Math.sqrt(mean(a.map((v, h) => (v / m - b[h] / n) ** 2))); },
};

// ---------- What it is compared with ----------
/** Ordinary lines by calendar month: date → { workday, saturday, sunday }. */
export function byMonth(days, years = YEARS) {
  const cache = new Map();
  return (date) => {
    const month = date.slice(5, 7);
    if (!cache.has(month)) {
      cache.set(month, Object.fromEntries(KINDS.map((kind) => [kind, averageLine(ordinary(days, month, kind, years))])));
    }
    return cache.get(month);
  };
}
/** The ordinary days of a kind in a calendar month, as lines. */
export const ordinary = (days, month, kind, years = YEARS) =>
  [...days].filter(([d]) => years.includes(d.slice(0, 4)) && d.slice(5, 7) === month && kindOf(d) === kind).map(([, line]) => line);

/** Ordinary lines from the days up to `reach` days before and after the same date of 2018 and 2019. */
export function around(days, reach) {
  return (date) => Object.fromEntries(KINDS.map((kind) => {
    const lines = YEARS.flatMap((y) => {
      const middle = dayNumber(`${y}${date.slice(4)}`);
      return Array.from({ length: 2 * reach + 1 }, (_, i) => isoDay(middle - reach + i)).filter((d) => days.has(d) && kindOf(d) === kind).map((d) => days.get(d));
    });
    return [kind, averageLine(lines)];
  }));
}

/** The kind of ordinary day a line is closest to. */
export function looksLike(line, lines, gap = GAPS.typical) {
  return KINDS.map((kind) => [kind, gap(line, lines[kind])]).sort((a, b) => a[1] - b[1])[0][0];
}

/** The longest stretch of days with not one that looks like a workday. */
export function longestWeekend(readings) {
  let best = { from: null, to: null, days: 0 }, from = null;
  for (const [date, looks] of readings) {
    if (looks === 'workday') { from = null; continue; }
    from ??= date;
    const n = dayNumber(date) - dayNumber(from) + 1;
    if (n > best.days) best = { from, to: date, days: n };
  }
  return best;
}

/** How often the reading is right on ordinary days: each year read with the other year's lines. */
export function tryOnOrdinaryDays(days, gap = GAPS.typical) {
  const seen = { days: 0, right: 0, workOrWeekend: 0, workdays: 0, workdaysAsWeekend: [], longest: {} };
  for (const [learn, test] of [[...YEARS].reverse(), YEARS]) {
    const lines = byMonth(days, [learn]), readings = [];
    for (const [date, line] of days) {
      if (!date.startsWith(test) || !MONTHS.includes(date.slice(5, 7))) continue;
      const kind = kindOf(date), looks = looksLike(line, lines(date), gap);
      readings.push([date, looks]);
      if (!kind) continue;
      seen.days += 1;
      seen.right += looks === kind;
      seen.workOrWeekend += (looks === 'workday') === (kind === 'workday');
      if (kind === 'workday') { seen.workdays += 1; if (looks !== 'workday') seen.workdaysAsWeekend.push(date); }
    }
    seen.longest[test] = longestWeekend(readings);
  }
  return seen;
}

const busiest = (line) => line.indexOf(Math.max(...line));
const gw = (line) => line.map((v) => round(v / 1000, 1));

export function story(rows) {
  const days = nationalDays(rows);
  const year = [...days].filter(([d]) => d >= '2020-03-01' && d <= '2020-10-31');
  const read = (lines, gap, scale = 1) => year.map(([d, line]) => [d, looksLike(line.map((v) => v * scale), lines(d), gap)]);
  const lines = byMonth(days), readings = read(lines), looks = new Map(readings);
  const weekend = longestWeekend(readings), inside = readings.filter(([d]) => d >= weekend.from && d <= weekend.to);
  const workdays = (from, to) => readings.filter(([d]) => d >= from && d <= to && kindOf(d) === 'workday');
  const asWeekend = (list) => list.filter(([, l]) => l !== 'workday').length;

  // The same question with other yardsticks: which days it is compared with, and how the gap is measured.
  const references = {
    'the same month of 2018 and 2019': lines, 'the same month of 2018': byMonth(days, ['2018']), 'the same month of 2019': byMonth(days, ['2019']),
    'the three weeks either side': around(days, 21), 'the two weeks either side': around(days, 14),
  };
  const yardsticks = Object.entries(references).flatMap(([against, r]) => ['typical', 'average', 'amount'].map((gap) => ({ against, gap, ...longestWeekend(read(r, GAPS[gap])) })));

  // By its hours alone, each day divided by its own average.
  const hours = read(lines, GAPS.hours), first = hours.filter(([d]) => d >= '2020-03-20' && d <= '2020-04-17' && kindOf(d) === 'workday');

  const focus = { normal: ordinary(days, FOCUS, 'workday'), saturdays: ordinary(days, FOCUS, 'saturday'), lockdown: year.filter(([d]) => d.slice(5, 7) === FOCUS && kindOf(d) === 'workday').map(([, l]) => l) };
  const [was, now] = [averageLine(focus.normal), averageLine(focus.lockdown)], falls = now.map((v, h) => 100 * (v / was[h] - 1));
  const saturday = mean(focus.saturdays.map(mean));
  const peaks = (list) => { const n = {}; for (const l of list) n[busiest(l)] = (n[busiest(l)] ?? 0) + 1; return n; };

  const months = [...new Set(year.map(([d]) => d).filter((d) => d >= SHOWN.from && d <= SHOWN.to).map((d) => d.slice(5, 7)))];
  return {
    weekend: { ...weekend, workdays: inside.filter(([d]) => kindOf(d) === 'workday').length },
    after: { from: isoDay(dayNumber(weekend.to) + 1), workdays: workdays(isoDay(dayNumber(weekend.to) + 1), '2020-10-31').length, asWeekend: workdays(isoDay(dayNumber(weekend.to) + 1), '2020-10-31').filter(([, l]) => l !== 'workday').map(([d]) => d) },
    before: { workdays: workdays('2020-03-01', isoDay(dayNumber(weekend.from) - 1)).length, asWeekend: asWeekend(workdays('2020-03-01', isoDay(dayNumber(weekend.from) - 1))) },
    test: { typical: tryOnOrdinaryDays(days), amount: tryOnOrdinaryDays(days, GAPS.amount), hours: tryOnOrdinaryDays(days, GAPS.hours) },
    yardsticks,
    scaled: [0.97, 0.98, 0.99, 1.01, 1.02, 1.03].map((scale) => ({ scale, ...longestWeekend(read(lines, GAPS.typical, scale)) })),
    byHoursAlone: { from: '2020-03-20', to: '2020-04-17', workdays: first.length, asWeekend: asWeekend(first), after: { workdays: hours.filter(([d]) => d >= '2020-04-22' && d <= weekend.to && kindOf(d) === 'workday').length, asWeekend: asWeekend(hours.filter(([d]) => d >= '2020-04-22' && d <= weekend.to && kindOf(d) === 'workday')) } },
    april: {
      normalWorkdays: focus.normal.length, workdays: focus.lockdown.length, saturdays: focus.saturdays.length,
      busiestHour: { normalWorkdays: peaks(focus.normal), workdays: peaks(focus.lockdown), saturdays: peaks(focus.saturdays) },
      underAnAverageSaturday: focus.lockdown.filter((l) => mean(l) < saturday).length,
      fallPct: round(100 * (mean(now) / mean(was) - 1), 2), fallByHourPct: falls.map((v) => round(v, 1)),
      lines: { normal: gw(was), lockdown: gw(now) },
    },
    // What the picture draws, in GW: the ordinary days of each month, then the days of 2020 with what each looked like.
    ordinary: Object.fromEntries(months.map((m) => [m, { workday: ordinary(days, m, 'workday').map(gw), saturday: ordinary(days, m, 'saturday').map(gw), sunday: ordinary(days, m, 'sunday').map(gw) }])),
    days: year.filter(([d]) => d >= SHOWN.from && d <= SHOWN.to).map(([d, line]) => [d, looks.get(d), gw(line)]),
  };
}

/** The four yearly files, read and joined. */
export const loadRows = () => [2018, 2019, 2020].flatMap((y) => readHourly(readFileSync(new URL(`raw/ons/CURVA_CARGA_${y}.csv`, DATA), 'utf8'), y).rows);

if (import.meta.url === `file://${process.argv[1]}`) {
  const out = story(loadRows());
  writeFileSync(new URL('story.json', DATA), `${JSON.stringify(out)}\n`);
  const { ordinary: o, days, ...facts } = out;
  console.log(JSON.stringify({ ...facts, ordinary: Object.fromEntries(Object.entries(o).map(([m, k]) => [m, Object.fromEntries(Object.entries(k).map(([a, b]) => [a, b.length]))])), days: days.length }, null, 1));
}
