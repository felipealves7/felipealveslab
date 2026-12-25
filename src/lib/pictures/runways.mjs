// The picture on /lab/airport-data-contract: the runways of the public list as lines drawn to one scale, one line for
// every 400 of them, the shortest at the top. Above them, in orange, the ones the list says are zero feet long. The
// lengths are the list's own, saved by pipelines/airport-contract/lengths.mjs.
import { PHONE, WIDE, at, drawing, el, words } from './draw.mjs';

const feet = (n) => n.toLocaleString('en-GB');

/** The saved line nearest to a length, for a label beside it. */
const nearest = (lengths, ft) => lengths.reduce((best, v, i) => (Math.abs(v - ft) < Math.abs(lengths[best] - ft) ? i : best), 0);

function draw({ lengths, zero, middle }, { width, top, step, dot, gap, leading }) {
  const short = [...lengths].reverse();
  const mid = width / 2;
  const scale = (width / 2 - 6) / short.at(-1);
  const first = top + zero * gap + gap * 0.5;
  const y = (i) => first + i * step;
  const half = (ft) => Math.max(0.5, ft * scale);
  // Beside the runway of that length, and clear of the longer ones the label's other lines reach down to.
  const beside = (ft, label) => {
    const i = nearest(short, ft);
    const widest = short[i + Math.ceil(((label.length - 1) * leading + 5) / step)];
    return words(mid + half(widest) + 10, y(i) + 5, label, { leading });
  };
  return drawing(width, Math.ceil(y(short.length - 1) + 6), [
    Array.from({ length: zero }, (_, i) => el('circle', { class: 'p-one-disc', cx: mid, cy: top + i * gap, r: dot })),
    words(mid + 16, top + ((zero - 1) * gap) / 2 + 5, 'zero feet', { is: 'one' }),
    el('path', { class: 'p-line p-line--runway', d: short.map((ft, i) => `M${at(mid - half(ft))} ${at(y(i))}H${at(mid + half(ft))}`).join('') }),
    beside(middle, [`half are ${feet(middle)}`, 'feet or shorter']),
  ]);
}

/** @param {{ lengths: number[], every: number, zero: number, middle: number }} list the saved lengths, longest first */
export const runways = (list) => ({
  description: `The world’s runways drawn to one scale as thin lines, one for every ${list.every} on a public list, the shortest at the top and the longest at the bottom. Above the shortest are ${list.zero} orange dots: the runways the list says are zero feet long.`,
  phone: () => draw(list, { width: PHONE, top: 10, step: 2.7, dot: 3.4, gap: 9, leading: 19 }),
  wide: () => draw(list, { width: WIDE, top: 12, step: 3.3, dot: 4.4, gap: 12, leading: 23 }),
});
