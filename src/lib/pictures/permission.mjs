// The picture on /work/aviation-platform: every bag of one synthetic flight as a line, from hand-over to the hold.
// Time runs across and the journey runs down, through a scan that every bag has to pass. One bag is refused. The bags
// come from src/lib/case-studies/one-flight.mjs.
import { FLIGHT, buildFlight, checkFlight } from '../case-studies/one-flight.mjs';
import { PHONE, WIDE, drawing, el, steps, words } from './draw.mjs';

const START = 212; // minutes before departure, at the left edge

function draw({ width, height, levels, band, gate, floor, pile, slope, edge, refused, wide }) {
  const bags = buildFlight();
  checkFlight(bags);
  const x = (before) => (1 - before / START) * (width - edge);
  // Each bag keeps a place in the bundle at every level: in the order it gets there, so the bundle reads as a queue.
  const order = (key) => new Map([...bags].sort((a, b) => b[key] - a[key]).map((b, i) => [b.tag, i]));
  const [handed, entered, out] = ['handed', 'entered', 'out'].map(order);
  // The hold fills from the floor up, one bag on top of the last.
  const loaded = new Map(bags.filter((b) => b.loaded).sort((a, b) => b.scanned - a.scanned).map((b, i) => [b.tag, i]));
  const lane = (map, b, level, every) => levels[level] + ((map.get(b.tag) * 7) % every) * (band / every);
  const line = (b) => {
    const y = [lane(handed, b, 0, 19), lane(entered, b, 1, 23), lane(out, b, 2, 17)];
    const last = b.loaded ? floor - (loaded.get(b.tag) / loaded.size) * pile : gate - (wide ? 7 : 5);
    return steps([[x(b.handed), y[0]], [x(b.entered), y[1]], [x(b.out), y[2]], [x(b.scanned), last], [width + 6, last]], slope);
  };
  const one = bags.find((b) => !b.loaded);
  const rest = bags.filter((b) => b !== one);
  return drawing(width, height, [
    el('path', { class: 'p-line p-line--fine', d: rest.map(line).join('') }),
    el('path', { class: 'p-rule', d: `M0 ${gate}H${width}` }),
    el('path', { class: 'p-one-line p-draw', 'stroke-width': wide ? 6 : 4.5, pathLength: 1, d: line(one) }),
    [['Handed over'], ['On the belts'], wide ? ['Waiting to be loaded'] : ['Waiting to', 'be loaded']].map((lines, i) =>
      words(wide ? 0 : 20, levels[i] - (wide ? 10 : 6) - 18 * (lines.length - 1), lines, { leading: 18 })),
    words(wide ? 0 : 20, gate + (wide ? 28 : 20), ['Scanned: load it,', 'or don’t'], { leading: wide ? 23 : 18 }),
    words(refused.x, refused.y, refused.lines, { is: 'one', anchor: 'end', leading: wide ? 23 : 18 }),
    words(width - 20, floor - pile * 0.45, 'On the plane', { is: 'on-ink', anchor: 'end' }),
  ]);
}

export const permission = {
  description: `The 180 bags of one synthetic flight, one line each, from hand-over through the belts to a scan before loading. 179 pass the scan and fill the hold before the flight leaves at ${FLIGHT.departs}. One is refused, because its owner isn’t flying, and stays behind.`,
  phone: () => draw({ width: PHONE, height: 440, levels: [34, 116, 200], band: 26, gate: 272, floor: 432, pile: 126, slope: 13, edge: 0, refused: { x: 370, y: 192, lines: ['This one', 'stays. Its', 'owner isn’t', 'flying.'] } }),
  wide: () => draw({ width: WIDE, height: 480, levels: [38, 126, 216], band: 30, gate: 296, floor: 474, pile: 146, slope: 30, edge: 0, refused: { x: 1000, y: 246, lines: ['This one stays.', 'Its owner isn’t flying.'] }, wide: true }),
};
