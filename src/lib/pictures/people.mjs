// The picture on /work/baggage-discovery: 116 people, one for each person interviewed, in the shape of one suitcase.
import { PHONE, WIDE, at, drawing, el } from './draw.mjs';

export const PEOPLE = 116;

/** The places in a suitcase: a block of rows by columns with its four corners rounded off. */
export function suitcase(columns, rows) {
  const corner = (c, r) => (c === 0 || c === columns - 1) && (r === 0 || r === rows - 1);
  return Array.from({ length: columns * rows }, (_, i) => [i % columns, Math.floor(i / columns)]).filter(([c, r]) => !corner(c, r));
}

// Head and shoulders, about its middle, in a square of the given size.
const person = (x, y, s) =>
  `M${at(x)} ${at(y - s * 0.4)}a${at(s * 0.18)} ${at(s * 0.18)} 0 1 1 -.01 0z`
  + `M${at(x - s * 0.34)} ${at(y + s * 0.4)}v${at(-s * 0.09)}c0 ${at(-s * 0.19)} ${at(s * 0.13)} ${at(-s * 0.27)} ${at(s * 0.34)} ${at(-s * 0.27)}s${at(s * 0.34)} ${at(s * 0.08)} ${at(s * 0.34)} ${at(s * 0.27)}v${at(s * 0.09)}z`;

function draw({ width, height, columns, rows, pitch, top, size, line }) {
  const places = suitcase(columns, rows);
  if (places.length !== PEOPLE) throw new Error(`the suitcase holds ${places.length} people, not ${PEOPLE}`);
  const left = (width - (columns - 1) * pitch) / 2;
  const pad = pitch * 0.62;
  const [w, h] = [(columns - 1) * pitch + pad * 2, (rows - 1) * pitch + pad * 2];
  const [grip, rise, mid] = [pitch * 2, pitch * 1.05, width / 2];
  const base = top + h;
  return drawing(width, height, [
    // The handle and the wheels, then the case itself.
    el('path', { class: 'p-one-line', 'stroke-width': line, d: `M${at(mid - grip)} ${at(top)}v${at(-rise * 0.55)}q0 ${at(-rise * 0.45)} ${at(rise * 0.45)} ${at(-rise * 0.45)}h${at(grip * 2 - rise * 0.9)}q${at(rise * 0.45)} 0 ${at(rise * 0.45)} ${at(rise * 0.45)}v${at(rise * 0.55)}` }),
    [0.16, 0.84].map((k) => el('path', { class: 'p-one-line', 'stroke-width': line * 2.1, d: `M${at(left - pad + w * k - pitch * 0.32)} ${at(base + line * 1.7)}h${at(pitch * 0.64)}` })),
    el('rect', { class: 'p-one-line', 'stroke-width': line, x: left - pad, y: top, width: w, height: h, rx: pitch * 1.15 }),
    el('path', { class: 'p-people', d: places.map(([c, r]) => person(left + c * pitch, top + pad + r * pitch, size)).join('') }),
  ]);
}

export const people = {
  description: '116 small figures, one for each person interviewed, fill the shape of one suitcase.',
  phone: () => draw({ width: PHONE, height: 366, columns: 12, rows: 10, pitch: 28.4, top: 38, size: 24.5, line: 5 }),
  wide: () => draw({ width: WIDE, height: 446, columns: 15, rows: 8, pitch: 43, top: 54, size: 37, line: 7 }),
};
