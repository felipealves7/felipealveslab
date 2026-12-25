// The picture on /work/bags-at-risk: 40 synthetic flights in the order they leave, grouped by how far along their
// handling is. A flight that needs nobody is a small dot, one that needs a look stands up, and one that needs somebody
// now is big enough to say why. The flights are the ones of the page's explainer
// (src/lib/case-studies/flights-by-stage.mjs).
import { NOW, buildFlights, isLate } from '../case-studies/flights-by-stage.mjs';
import { PHONE, WIDE, drawing, el, words } from './draw.mjs';

const STAGE_WORDS = { departed: 'gone', closeout: 'closing', execution: 'loading', planning: 'still planning' };
/** What is wrong on each critical flight, in the few words its disc has room for: the numbers are the flight's own. */
const SHORT = {
  '2 ULDs not closed': ['2 ULDs', 'not', 'closed'],
  '18 bags at the carousel, not loaded': ['18 bags', 'not', 'loaded'],
  '1 bag to take off, still loaded': ['1 bag', 'to take', 'off'],
};

function draw({ width, height, left, gap, line, stand, dot, discs, radius, leading, wide }) {
  const flights = buildFlights().map((f, i) => ({ ...f, x: left + gap * i }));
  const critical = flights.filter((f) => f.status === 'Critical');
  const look = flights.filter((f) => isLate(f) && f.status !== 'Critical');
  const stages = Object.keys(STAGE_WORDS).map((id) => {
    const here = flights.filter((f) => f.stage === id);
    return { id, from: here[0].x - gap / 2 + 1.5, to: here.at(-1).x + gap / 2 - 1.5 };
  });
  return drawing(width, height, [
    stages.map((s) => [
      el('path', { class: 'p-rule', d: `M${s.from} ${line + (wide ? 30 : 20)}H${s.to}` }),
      words((s.from + s.to) / 2, line + (wide ? 58 : 40), STAGE_WORDS[s.id], { is: 'quiet', anchor: 'middle' }),
    ]),
    critical.map((f, k) => el('path', { class: 'p-one-stem', d: `M${f.x} ${line}C${f.x} ${line - stand * 2.4} ${discs[k][0]} ${discs[k][1] + radius * 1.9} ${discs[k][0]} ${discs[k][1]}` })),
    flights.filter((f) => !isLate(f)).map((f) => el('circle', { class: 'p-dot p-dot--far', cx: f.x, cy: line, r: dot })),
    look.map((f) => [el('path', { class: 'p-stem', d: `M${f.x} ${line}V${line - stand}` }), el('circle', { class: 'p-dot', cx: f.x, cy: line - stand, r: dot * 1.7 })]),
    critical.map((f, k) => [
      el('circle', { class: 'p-one-dot', cx: f.x, cy: line, r: dot * 1.5 }),
      el('circle', { class: 'p-one-disc', cx: discs[k][0], cy: discs[k][1], r: radius }),
      words(discs[k][0], discs[k][1] - leading + (wide ? 7 : 5), SHORT[f.why], { is: 'on-one', anchor: 'middle', leading }),
    ]),
  ]);
}

export const forty = {
  description: `40 synthetic flights at ${NOW}, in the order they leave, from gone to still being planned. 30 need nobody, and 7 need a look. Three stand out: one with 2 ULDs not closed, one with 18 bags at the carousel that nobody has loaded, and one with a loaded bag that has to come off.`,
  phone: () => draw({ width: PHONE, height: 336, left: 19.5, gap: 9, line: 280, stand: 30, dot: 3, discs: [[66, 82], [195, 62], [324, 82]], radius: 52, leading: 19 }),
  wide: () => draw({ width: WIDE, height: 440, left: 32, gap: 24, line: 360, stand: 46, dot: 6, discs: [[200, 112], [420, 90], [640, 112]], radius: 80, leading: 27, wide: true }),
};
