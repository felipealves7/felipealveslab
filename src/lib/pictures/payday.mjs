// The picture on /work/finance-forecasting: fourteen paydays, one a month, on a synthetic payroll. One month pays
// early, and the old rule keeps expecting the early day until the rule changes. Both rules are the ones the page's
// test compares (src/lib/artifacts/payroll-rule.mjs).
import { earliestDay, mostFrequentDay } from '../artifacts/payroll-rule.mjs';
import { PHONE, WIDE, drawing, el, words } from './draw.mjs';

const USUAL = 25;
const EARLY = 22;
const MONTHS = 14;
/** Which month pays early, and from which month the forecast uses the new rule (counted from 0). */
const ONCE = 3;
const CHANGED = 10;

/** The day each month pays, and the day the forecast expected: worked out from the months before it. */
export function paydays() {
  const paid = Array.from({ length: MONTHS }, (_, i) => (i === ONCE ? EARLY : USUAL));
  const expected = paid.map((_, i) => {
    const before = paid.slice(0, i);
    if (!before.length) return USUAL;
    return i < CHANGED ? earliestDay(before) : mostFrequentDay(before);
  });
  return { paid, expected, once: ONCE, changed: CHANGED, usual: USUAL, early: EARLY };
}

function draw({ width, height, left, gap, top, low, dot, soft, label, wide }) {
  const { paid, expected } = paydays();
  const x = (i) => left + gap * i;
  const y = (day) => (day === USUAL ? top : low);
  const [down, up] = [ONCE + 1, CHANGED];
  const bend = (from, to) => `C${x(from) + soft} ${y(expected[from])} ${x(to) - soft} ${y(expected[to])} ${x(to)} ${y(expected[to])}`;
  const dip = `${bend(ONCE, down)}H${x(up - 1)}${bend(up - 1, up)}`;
  return drawing(width, height, [
    el('path', { class: 'p-one-wash', d: `M${x(ONCE)} ${top}${dip}Z` }),
    // How far off the forecast was, month by month.
    paid.map((day, i) => day !== expected[i] && i !== ONCE && el('path', { class: 'p-one-miss', d: `M${x(i)} ${y(day)}V${y(expected[i])}` })),
    el('path', { class: 'p-one-line p-draw', 'stroke-width': wide ? 7 : 5, pathLength: 1, d: `M${x(0) - gap} ${top}H${x(ONCE)}${dip}H${width + 8}` }),
    paid.map((day, i) => el('circle', { class: 'p-dot', cx: x(i), cy: y(day), r: dot })),
    words(label.usual[0], label.usual[1], 'Payday, the 25th'),
    words(x(ONCE) - (wide ? 28 : 18), low - (wide ? 2 : 4), ['Once,', 'the 22nd'], { anchor: 'end', leading: wide ? 24 : 19 }),
    words(x(down) - (wide ? 10 : 6), low + (wide ? 48 : 34), wide ? 'What the forecast expected, every month after' : ['What the forecast expected,', 'every month after'], { is: 'one', leading: 20 }),
    words(label.rule[0], label.rule[1], 'I changed the rule', { anchor: 'middle' }),
    el('path', { class: 'p-rule', d: `M${x(CHANGED)} ${label.rule[1] + 8}V${top - dot - 6}` }),
  ]);
}

export const payday = {
  description: 'Fourteen synthetic paydays, one a month. All fall on the 25th except the fourth, paid on the 22nd. After it the forecast expects the 22nd for six months, until the rule changes and it goes back to the 25th.',
  phone: () => draw({ width: PHONE, height: 300, left: 26, gap: 26, top: 74, low: 226, dot: 8.6, soft: 15, label: { usual: [20, 36], rule: [286, 36] } }),
  wide: () => draw({ width: WIDE, height: 400, left: 48, gap: 69.5, top: 104, low: 300, dot: 15, soft: 38, label: { usual: [33, 50], rule: [743, 50] }, wide: true }),
};
