// Tests for the picture on /lab/brazil-lockdown-power-load: how a day gets its name, and the saved file the picture
// draws, data/power-lockdown/story.json.
// Run: node --test pipelines/power-lockdown/story.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dayNumber, isoDay, weekday } from './calendar.mjs';
import { SUBSYSTEMS } from './load.mjs';
import { GAPS, SHOWN, around, byMonth, kindOf, loadRows, longestWeekend, looksLike, nationalDays, ordinary, story, tryOnOrdinaryDays } from './story.mjs';

const saved = JSON.parse(readFileSync(new URL('../../data/power-lockdown/story.json', import.meta.url), 'utf8'));
/** A day with one value all day long, a higher one from `from` to `to`. */
const line = (low, high = low, from = 8, to = 18) => Array.from({ length: 24 }, (_, h) => (h >= from && h < to ? high : low));
/** Every day of a span, drawn by its kind. */
const span = (from, to, draw) => new Map(Array.from({ length: dayNumber(to) - dayNumber(from) + 1 }, (_, i) => isoDay(dayNumber(from) + i)).map((d) => [d, draw(d)]));
const LINES = { workday: line(50, 80), saturday: line(50, 70), sunday: line(45, 55) };
const drawn = (d) => LINES[kindOf(d) ?? 'sunday'];

test('a day is the four regions added up, and a day with an empty hour is left out', () => {
  const rows = ['2020-04-14', '2020-04-15'].flatMap((date) => SUBSYSTEMS.flatMap((s) => Array.from({ length: 24 }, (_, hour) => ({ date, hour, subsystem: s, mw: 10 }))));
  rows.at(-1).mw = 0;
  const days = nationalDays(rows);
  assert.deepEqual([...days.keys()], ['2020-04-14']);
  assert.deepEqual(days.get('2020-04-14'), new Array(24).fill(10 * SUBSYSTEMS.length));
});

test('the calendar’s own name for a day, and none for a holiday, a bridge day or Carnival', () => {
  assert.deepEqual(['2020-04-14', '2020-04-18', '2020-04-19'].map(kindOf), ['workday', 'saturday', 'sunday']);
  assert.deepEqual(['2020-04-10', '2020-04-20', '2020-04-21', '2020-02-25', '2020-04-12'].map(kindOf), [null, null, null, null, null]);
});

test('a day takes the name of the line it is closest to, by how much and by when', () => {
  assert.equal(looksLike(line(50, 78), LINES), 'workday');
  assert.equal(looksLike(line(47, 58), LINES), 'sunday');
  // As much power as a Saturday, at a workday’s hours: the amount calls it a Saturday, the hours alone a workday.
  const quiet = LINES.workday.map((v) => v * (GAPS.amount(LINES.saturday, line(0)) / GAPS.amount(LINES.workday, line(0))));
  assert.equal(looksLike(quiet, LINES, GAPS.amount), 'saturday');
  assert.equal(looksLike(quiet, LINES, GAPS.hours), 'workday');
  assert.equal(GAPS.typical(line(50), line(53)), 3);
  assert.equal(GAPS.average(line(50, 60), line(50)), (10 * 10) / 24);
});

test('ordinary lines come from the right days: the month, the years, and no holiday', () => {
  const days = new Map([...span('2018-01-01', '2018-12-31', drawn), ...span('2019-01-01', '2019-12-31', (d) => drawn(d).map((v) => v + 2)), ...span('2020-01-01', '2020-12-31', () => line(999))]);
  assert.deepEqual(byMonth(days)('2020-04-14').workday, LINES.workday.map((v) => v + (ordinary(days, '04', 'workday', ['2019']).length * 2) / ordinary(days, '04', 'workday').length));
  assert.deepEqual(byMonth(days, ['2018'])('2020-04-14').workday, LINES.workday);
  assert.equal(ordinary(days, '04', 'workday').length, 20 + 21, '2020 is not among them, nor are Easter, Tiradentes and its bridge day');
  const near = around(days, 14)('2020-04-14');
  near.saturday.forEach((v, h) => assert.ok(Math.abs(v - (LINES.saturday[h] + 1)) < 1e-9, 'the same Saturdays of both years'));
});

test('the longest weekend is the longest run without a workday', () => {
  const read = (from, names) => [...names].map((c, i) => [isoDay(dayNumber(from) + i), c === 'w' ? 'workday' : 'saturday']);
  assert.deepEqual(longestWeekend(read('2020-03-02', 'wwwwwss')), { from: '2020-03-07', to: '2020-03-08', days: 2 });
  assert.deepEqual(longestWeekend(read('2020-03-02', 'sswsssswss')), { from: '2020-03-05', to: '2020-03-08', days: 4 });
  assert.deepEqual(longestWeekend(read('2020-03-02', 'www')), { from: null, to: null, days: 0 });
});

test('the trial on ordinary days never reads a year with its own days', () => {
  // The two years are the same but for one quiet week in 2019: read with 2018, its five workdays are misses.
  const quiet = (d) => d >= '2019-08-05' && d <= '2019-08-09';
  const days = new Map([...span('2018-01-01', '2018-12-31', drawn), ...span('2019-01-01', '2019-12-31', (d) => (quiet(d) ? LINES.sunday : drawn(d)))]);
  const seen = tryOnOrdinaryDays(days);
  assert.equal(seen.right, seen.days - 5);
  assert.deepEqual(seen.workdaysAsWeekend, ['2019-08-05', '2019-08-06', '2019-08-07', '2019-08-08', '2019-08-09']);
  assert.deepEqual(seen.longest['2019'], { from: '2019-08-03', to: '2019-08-11', days: 9 });
});

// ---------- The saved file ----------
test('saved picture: a rerun on the saved hours reproduces story.json', () => {
  assert.ok(JSON.stringify(story(loadRows())) === JSON.stringify(saved), 'story.json is not what story.mjs writes: run node pipelines/power-lockdown/story.mjs');
});

test('saved picture: whole weeks, Monday to Sunday, every day with 24 hours and a name', () => {
  const { days, weekend } = saved;
  assert.deepEqual([days[0][0], days.at(-1)[0]], [SHOWN.from, SHOWN.to]);
  assert.equal(days.length % 7, 0);
  assert.equal(weekday(SHOWN.from), 1);
  days.forEach(([d, looks, mw], i) => {
    assert.equal(d, isoDay(dayNumber(SHOWN.from) + i), 'no day is missing');
    assert.ok(mw.length === 24 && mw.every((v) => v > 30 && v < 100), d);
    if (d >= weekend.from && d <= weekend.to) assert.notEqual(looks, 'workday', d);
  });
  // It is the longest: the days on either side look like workdays.
  const looks = Object.fromEntries(days.map(([d, l]) => [d, l]));
  for (const d of [isoDay(dayNumber(weekend.from) - 1), isoDay(dayNumber(weekend.to) + 1)]) assert.equal(looks[d], 'workday', d);
  assert.equal(dayNumber(weekend.to) - dayNumber(weekend.from) + 1, weekend.days);
});

test('saved picture: what the page says about it holds on every yardstick', () => {
  assert.equal(saved.yardsticks.length, 15);
  for (const y of saved.yardsticks) assert.ok(y.from === '2020-03-21' && y.days >= 74 && y.days <= 80, `${y.against}, ${y.gap}: ${y.days} days from ${y.from}`);
  for (const [gap, t] of Object.entries(saved.test)) assert.ok(t.right / t.days > 0.88, `${gap}: ${t.right} of ${t.days} ordinary days`);
  // In an ordinary year nothing comes near it.
  assert.ok(Object.values(saved.test.typical.longest).every((l) => l.days < saved.weekend.days / 4));
});
