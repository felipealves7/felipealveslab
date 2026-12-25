// The picture on /work/flight-status: the twelve bags of one synthetic flight, one line each. Time runs across and
// the bag's journey runs down, and one bag goes into the baggage system and never comes out. The bags and their events
// are the ones of the page's explainer (src/lib/case-studies/flight-bags.mjs).
import { BAGS, FLIGHT, INBOUND } from '../case-studies/flight-bags.mjs';
import { PHONE, WIDE, drawing, el, steps, words } from './draw.mjs';

const minutes = (hhmm) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3));
const PLACES = ['In the air', 'Just landed', 'In the baggage system', 'At the carousel', 'Loaded'];

/** The bag that went in and is not out by the time the flight leaves. */
export const stuckBag = () => BAGS.find((b) => b.entered && !b.out);

function draw({ width, height, from, places, spread, slope, clock, wide }) {
  const start = minutes(from);
  const end = minutes(FLIGHT.departs);
  const x = (time) => ((minutes(time) - start) / (end - start)) * width;
  const y = (place, i) => places[place] + (i - (BAGS.length - 1) / 2) * spread;
  const journey = (b, i) => {
    const marks = [
      ...(b.from ? [[0, null], [1, INBOUND[b.from]]] : []),
      [2, b.entered], [3, b.out], [4, b.loaded],
    ].filter(([p, t]) => p === 0 || t);
    const first = marks.filter(([, t]) => t === null || minutes(t) <= start).at(-1) ?? marks[0];
    const points = [[-6, y(first[0], i)]];
    for (const [place, time] of marks) if (time && minutes(time) > start) points.push([x(time), y(place, i)]);
    points.push([b.off ? x(b.off) : width + 6, points.at(-1)[1]]);
    return points;
  };
  const stuck = stuckBag();
  const all = BAGS.map((b, i) => ({ b, i, d: steps(journey(b, i), slope) }));
  const one = all.find((a) => a.b === stuck);
  const off = all.find((a) => a.b.off);
  return drawing(width, height, [
    all.filter((a) => a !== one).map((a) => el('path', { class: 'p-line', d: a.d })),
    el('path', { class: 'p-one-line p-draw', 'stroke-width': wide ? 7 : 5, pathLength: 1, d: one.d }),
    // The one line that stops: a bag taken off again.
    el('circle', { class: 'p-dot', cx: x(off.b.off), cy: y(4, off.i), r: wide ? 5 : 4 }),
    words(x(off.b.off) + (wide ? 5 : 4), places[4] + 5.5 * spread + (wide ? 28 : 20), 'One comes off: its owner isn’t flying', { is: 'quiet', anchor: 'end' }),
    PLACES.map((p, k) => words(wide ? 0 : 20, places[k] - 6.5 * spread - (wide ? 8 : 5), p)),
    words(clock.x, clock.y, clock.lines, { is: 'one', anchor: clock.anchor, leading: 20 }),
  ]);
}

export const stuck = {
  description: `The twelve bags of one synthetic flight, as lines from landing or check-in to loaded. Ten are loaded, and one is taken off again because its passenger isn’t flying. The last goes into the baggage system at ${stuckBag().entered} and is still there when the flight leaves at ${FLIGHT.departs}.`,
  phone: () => draw({ width: PHONE, height: 432, from: '13:35', places: [46, 128, 210, 292, 384], spread: 3, slope: 26, clock: { x: 370, y: 176, anchor: 'end', lines: ['In at 14:48.', 'Never out.'] } }),
  wide: () => draw({ width: WIDE, height: 492, from: '13:35', places: [56, 146, 236, 326, 426], spread: 4.2, slope: 56, clock: { x: 1000, y: 200, anchor: 'end', lines: ['In at 14:48. Never out.'] }, wide: true }),
};
