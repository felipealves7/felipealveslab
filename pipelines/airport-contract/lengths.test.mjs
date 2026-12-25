// Tests for the runway lengths behind the page's picture. Offline: the rows here are synthetic, and the saved file is
// checked against itself; the page's words and the drawing are checked in scripts/pictures.test.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { EVERY, runwayLengths } from './lengths.mjs';

const list = (...feet) => feet.map((length_ft) => ({ length_ft: String(length_ft) }));

test('lengths: longest first, one for every few runways, with the zeros and the blanks counted apart', () => {
  const got = runwayLengths(list(100, '', 700, 0, 300, 500, 200, 0, 600, 400), 3);
  // Seven lengths: 700 600 500 | 400 300 200 | 100. The middle one of each three stands for its three.
  assert.deepEqual(got, { runways: 10, unknown: 1, zero: 2, middle: 400, every: 3, lengths: [600, 300] });
  assert.throws(() => runwayLengths(list('', 0)), /No runway on the list has a length/);
});

test('the saved lengths are whole: every runway is counted once, and one line stands for each 400', () => {
  const saved = JSON.parse(readFileSync(new URL('../../data/airport-contract/runway-lengths.json', import.meta.url), 'utf8'));
  assert.equal(saved.every, EVERY);
  assert.equal(saved.synthetic, false);
  const known = saved.runways - saved.unknown - saved.zero;
  assert.equal(saved.lengths.length, Math.floor((known - 1 - EVERY / 2) / EVERY) + 1);
  saved.lengths.forEach((ft, i) => assert.ok(Number.isFinite(ft) && ft > 0 && (i === 0 || ft <= saved.lengths[i - 1]), `line ${i + 1}`));
  // Half the runways are as long as the middle one or shorter, so half the lines are.
  const half = saved.lengths.filter((ft) => ft <= saved.middle).length;
  assert.ok(Math.abs(half - saved.lengths.length / 2) <= 1);
});
