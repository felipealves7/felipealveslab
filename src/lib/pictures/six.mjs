// The picture on /work/uld-planning: the six ULDs a synthetic flight needs, and the six it has. The flight and its
// ULDs are the ones of the page's explainer (src/lib/case-studies/uld-mix.mjs).
import { CLASSES, START, classAt, countMix, slotsFor } from '../case-studies/uld-mix.mjs';
import { PHONE, WIDE, at, drawing, el, words } from './draw.mjs';

/** The class of each ULD: what the flight needs, and what the six on it are set to, in the same order. */
export function sixes() {
  const needs = slotsFor(CLASSES).map((s) => s.cls);
  const has = START.map((u) => classAt(u.at)).sort((a, b) => CLASSES.findIndex((c) => c.id === a) - CLASSES.findIndex((c) => c.id === b));
  return { needs, has, wrong: has.findIndex((c, i) => c !== needs[i]), mix: countMix(CLASSES, START) };
}

// The commonest ULD: a box with one lower corner cut away, to follow the curve of the aircraft, and a door in front.
const uld = (x, y, w, h, is) => el('g', { class: `p-uld p-uld--${is}` }, [
  el('path', { d: `M${at(x)} ${at(y)}h${at(w)}v${at(h * 0.58)}l${at(-w * 0.27)} ${at(h * 0.42)}h${at(-w * 0.73)}z` }),
  el('path', { class: 'p-uld-door', d: `M${at(x + w * 0.14)} ${at(y + h * 0.17)}h${at(w * 0.52)}v${at(h * 0.66)}h${at(-w * 0.52)}zM${at(x + w * 0.4)} ${at(y + h * 0.17)}v${at(h * 0.66)}` }),
].join(''));

function draw({ width, height, left, w, h, gap, rows, heads, brace, note, wide }) {
  const { needs, has, wrong, mix } = sixes();
  const x = (i) => left + (w + gap) * i;
  const row = (classes, y) => classes.map((c, i) => uld(x(i), y, w, h, classes === has && i === wrong ? 'wrong' : c));
  // A line over each class, with how many there are.
  const count = (classes, y) => CLASSES.map((c) => {
    const [first, last] = [classes.indexOf(c.id), classes.lastIndexOf(c.id)];
    return [
      el('path', { class: 'p-rule', d: `M${x(first)} ${y}H${x(last) + w}` }),
      words(x(first), y - brace, `${last - first + 1} ${c.name.toLowerCase()}`),
    ];
  });
  const over = wide ? 16 : 10;
  return drawing(width, height, [
    words(left, heads[0], `The flight needed ${mix.needed}`, { is: 'head' }),
    count(needs, rows[0] - over),
    row(needs, rows[0]),
    words(left, heads[1], `It had ${mix.registered}`, { is: 'head' }),
    count(has, rows[1] - over),
    row(has, rows[1]),
    words(note.x, rows[1] + h + note.dy, note.lines, { is: 'one', anchor: note.anchor, leading: 20 }),
  ]);
}

export const six = {
  description: 'A synthetic flight needs six ULDs, four economy and two mixed. It has six, three economy and three mixed. One was set to mixed by hand, so the total is right and the flight is one economy ULD short.',
  phone: () => draw({ width: PHONE, height: 366, left: 20, w: 51, h: 46, gap: 8.8, heads: [26, 196], rows: [82, 252], brace: 7, note: { x: 370, dy: 26, anchor: 'end', lines: ['This one was set to mixed.', 'The flight is one economy short.'] } }),
  wide: () => draw({ width: WIDE, height: 496, left: 1, w: 142, h: 114, gap: 29.2, heads: [30, 266], rows: [96, 332], brace: 10, note: { x: 999, dy: 34, anchor: 'end', lines: 'This one was set to mixed. The flight is one economy short.' }, wide: true }),
};
