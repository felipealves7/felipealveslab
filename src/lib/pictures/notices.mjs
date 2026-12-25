// The picture on /case-studies/sinalvo: a week of public notices in Brazil, a dot for each, and in orange the ones
// the product's customers could have bid on. The counts are the probe's (data/sinalvo/figures.json). A dot's place
// says nothing: the orange ones are spread evenly at random, the same way on every build.
import { makeRng } from '../artifacts/prng.mjs';
import { PHONE, WIDE, at, drawing, el, words } from './draw.mjs';

const count = (n) => n.toLocaleString('en-GB');

/** About how wide a number is in the pictures' big type: a digit takes 0.575 of the size and a comma 0.24. */
const textWidth = (text, size) => [...text].reduce((w, c) => w + (c === ',' ? 0.24 : 0.575), 0) * size;

/** All the notices of the week, and the energy ones open to bids. */
export function week({ probe }) {
  const open = probe.energyByModality.filter((m) => m.openTender).reduce((n, m) => n + m.notices, 0);
  return { all: probe.notices, open };
}

function draw(figures, { width, top, columns, dot, big, left, size, drop, id }) {
  const { all, open } = week(figures);
  const pitch = width / columns;
  const rows = Math.ceil(all / columns);
  const full = Math.floor(all / columns);
  const cell = (n) => [((n % columns) + 0.5) * pitch, top + (Math.floor(n / columns) + 0.5) * pitch];
  const { next } = makeRng(2026);
  // One orange dot in each of as many equal stretches as there are, so none hides behind another.
  const orange = Array.from({ length: open }, (_, i) => cell(Math.floor(((i + 0.15 + next() * 0.7) * all) / open)));
  const line = (y, n, label, is) => [
    words(left, y, count(n), { is: `big${is}` }),
    words(left + textWidth(count(n), size) + size * 0.26, y - size * 0.06, label),
  ];
  return drawing(width, Math.ceil(top + rows * pitch + big), [
    line(drop, all, 'public notices in one week', ''),
    line(drop + size * 1.2, open, 'a customer could bid on', ' one'),
    `<defs><pattern id="${id}" width="${at(pitch * 100) / 100}" height="${at(pitch * 100) / 100}" patternUnits="userSpaceOnUse" patternTransform="translate(0 ${top})">${el('circle', { class: 'p-people', cx: pitch / 2, cy: pitch / 2, r: dot })}</pattern></defs>`,
    el('path', { fill: `url(#${id})`, d: `M0 ${top}H${width}V${at(top + full * pitch)}H${at((all - full * columns) * pitch)}V${at(top + rows * pitch)}H0z` }),
    orange.map(([cx, cy]) => el('circle', { class: 'p-one-dot p-one-dot--tight', cx, cy, r: big })),
  ]);
}

/** @param {any} figures the page's figures, as saved */
export const notices = (figures) => {
  const { all, open } = week(figures);
  return {
    description: `${count(all)} small dots, one for each public notice in Brazil in the first week of November 2026. ${open} of them are orange: the energy tenders a customer of this product could have bid on.`,
    phone: () => draw(figures, { width: PHONE, top: 78, columns: 150, dot: 0.72, big: 3, left: 20, size: 30, drop: 26, id: 'week-phone' }),
    wide: () => draw(figures, { width: WIDE, top: 118, columns: 240, dot: 1.15, big: 5, left: 0, size: 44, drop: 40, id: 'week-wide' }),
  };
};
