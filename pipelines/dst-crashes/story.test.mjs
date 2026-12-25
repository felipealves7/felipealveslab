// Tests for the picture on /lab/spring-clock-change-road-deaths: how the states and springs are piled up, and
// the saved file it draws, data/dst-crashes/story.json.
// Run: node --test pipelines/dst-crashes/story.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseWindow, TREAT, CONTROL } from './analyse.mjs';
import { DAYS, FIRST_STATE, FROM, SPRINGS, bySpring, deathsByUnit, keeps, pileUp, story, weekdayPattern } from './story.mjs';

const read = (p) => readFileSync(new URL(`../../data/dst-crashes/${p}`, import.meta.url), 'utf8');
const rows = parseWindow(read('window.csv'));
const saved = JSON.parse(read('story.json'));
const days = (f) => Array.from({ length: DAYS }, (_, i) => f(i + FROM));
const near = (a, b, by = 1e-9) => assert.ok(Math.abs(a - b) <= by, `${a} is not ${b}`);

test('units: one state in one spring, the first state first and the others from A to Z', () => {
  const row = (state, year, offset, deaths, over = {}) => ({ anchor: 'march2', group: 'observing', state, year, offset, deaths, ...over });
  const { states, table } = deathsByUnit([row('WY', 2007, 1, 2), row('AL', 2007, 1, 3), row(FIRST_STATE, 2008, -14, 4), row('AL', 2007, 1, 9, { group: 'standard' }), row('AL', 2007, 1, 9, { anchor: 'april1' }), row('AL', 2006, 1, 9)], [2007, 2008]);
  assert.deepEqual(states, [FIRST_STATE, 'AL', 'WY']);
  assert.equal(table[0][1][1 - FROM], 3, 'other groups, other weeks and other years are left out');
  assert.equal(table[0][2][1 - FROM], 2);
  assert.equal(table[1][0][0], 4);
});

test('an ordinary week keeps its weekdays: a Saturday that is always worse is not a peak', () => {
  const saturday = (o) => (((o % 7) + 7) % 7 === 6 ? 2 : 1);
  const pattern = weekdayPattern(days((o) => saturday(o) * 10));
  near(pattern.reduce((a, b) => a + b, 0) / DAYS, 1);
  near(pattern[6 - FROM] / pattern[1 - FROM], 2);
  for (const line of pileUp([[days((o) => saturday(o) * 5), days((o) => saturday(o) * 5)]])) for (const v of line) near(v, 0);
});

test('a rise from Monday to Friday stands out by its own size', () => {
  const unit = days((o) => (TREAT.includes(o) ? 110 : 100));
  const line = pileUp([[unit, unit]]).at(-1);
  line.forEach((v, i) => near(v, TREAT.includes(i + FROM) ? 0.1 : 0, 1e-3));
  assert.deepEqual(bySpring([[unit], [unit]]), { extra: [50, 50], share: [0.1, 0.1] });
});

test('the comparison days are the ones the main test uses, so the five days are never compared with themselves', () => {
  assert.ok(CONTROL.every((o) => !TREAT.includes(o)));
  const odd = days((o) => (TREAT.includes(o) ? 999 : 100));
  near(weekdayPattern(odd)[3 - FROM], 1);
});

test('saved picture: a rerun on the saved deaths reproduces story.json', () => {
  assert.ok(JSON.stringify(story(rows)) === JSON.stringify(saved), 'story.json is not what story.mjs writes: run node pipelines/dst-crashes/story.mjs');
});

test('saved picture: the lines are piles that grow by the same states every spring', () => {
  for (const [name, springs] of Object.entries(SPRINGS)) {
    const units = saved.facts[name].states * springs.length;
    assert.equal(saved.lines[name].length, Array.from({ length: units }, (_, i) => i + 1).filter(keeps).length, name);
    assert.ok(keeps(units), `${name}: the front line holds every unit`);
    assert.ok(saved.lines[name].every((l) => l.length === DAYS && l.every(Number.isFinite)), name);
    assert.deepEqual([saved.extra[name].length, saved.share[name].length], [springs.length, springs.length]);
  }
  // The first line is Virginia alone, in the first spring.
  const { states, table } = deathsByUnit(rows, SPRINGS.change);
  assert.equal(states[0], 'VA');
  assert.equal(states.length, 48);
  assert.ok(table[0][0].reduce((a, b) => a + b, 0) > 20);
});

test('saved picture: the front line stands as high as the page says, and agrees with the main results', () => {
  const { change, none } = saved.facts;
  const five = (line) => TREAT.reduce((a, o) => a + line[o - FROM], 0) / TREAT.length;
  near(five(saved.lines.change.at(-1)), change.ratio - 1, 0.004);
  near(five(saved.lines.none.at(-1)), none.ratio - 1, 0.004);
  near(saved.share.change.at(-1), change.ratio - 1, 0.001);
  near(saved.share.none.at(-1), none.ratio - 1, 0.001);
  near(change.week - change.ordinaryWeek, change.extraPerSpring, 0.15);
  // The same days, counted in crashes in the main results, rise by about as much.
  const era = JSON.parse(read('results.json')).eras.find((e) => e.years[0] === 2007 && e.years[1] === 2024);
  assert.deepEqual([era.treatDays, era.controlDays], [change.days, change.ordinaryDays]);
  near(era.rateRatio, change.ratio, 0.01);
});
