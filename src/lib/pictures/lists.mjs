// The picture on /work/risk-analysis: 24 synthetic companies ranked by three teams, then by the three together. One
// company sits just under everybody's top five, and comes first when the lists are joined. The ranks are the ones of
// the page's worked example (src/lib/artifacts/risk-signals.mjs).
import { CUT, SIGNALS, rankings } from '../artifacts/risk-signals.mjs';
import { PHONE, WIDE, drawing, el, words } from './draw.mjs';

const NAMES = { audit: 'Audit', security: 'Security', dataChecks: 'Data checks' };
const ordinal = (n) => `${n}${n % 100 > 10 && n % 100 < 14 ? 'th' : { 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] ?? 'th'}`;

function draw({ width, height, columns, head, top, row, bend, dot, box, first, wide }) {
  const companies = rankings();
  const keys = [...SIGNALS.map((s) => s.key), 'together'];
  const y = (rank) => top + row * (rank - 1);
  const thread = (c) => keys.map((k, i) => {
    const [px, py] = [columns[i], y(c.ranks[k])];
    if (i === 0) return `M${px} ${py}`;
    return `C${columns[i - 1] + bend} ${y(c.ranks[keys[i - 1]])} ${px - bend} ${py} ${px} ${py}`;
  }).join('');
  const one = companies.find((c) => c.hidden);
  const rest = companies.filter((c) => c !== one);
  const lead = wide ? 24 : 18;
  return drawing(width, height, [
    columns.map((cx) => el('rect', { class: 'p-box', x: cx - box, y: y(1) - box, width: box * 2, height: row * (CUT - 1) + box * 2, rx: box })),
    rest.map((c) => el('path', { class: 'p-thread', d: thread(c) })),
    rest.map((c) => keys.map((k, i) => el('circle', { class: c.ranks[k] <= CUT ? 'p-dot' : 'p-dot p-dot--far', cx: columns[i], cy: y(c.ranks[k]), r: dot }))),
    el('path', { class: 'p-one-line p-draw', 'stroke-width': wide ? 6 : 4.5, pathLength: 1, d: thread(one) }),
    keys.map((k, i) => el('circle', { class: 'p-one-dot', cx: columns[i], cy: y(one.ranks[k]), r: dot * 2.1 })),
    SIGNALS.flatMap((s, i) => {
      const [x, anchor] = i === 0 && !wide ? [columns[0] - box, 'start'] : [columns[i], 'middle'];
      return [words(x, head, NAMES[s.key], { anchor }), words(x, head + lead, 'top five', { is: 'quiet', anchor })];
    }),
    words(columns[3], head, ['All three', 'together'], { anchor: 'middle', leading: lead }),
    SIGNALS.map((s, i) => words(columns[i] + (wide ? 20 : 11), y(one.ranks[s.key]) + (wide ? 34 : 25), ordinal(one.ranks[s.key]), { is: 'one' })),
    words(first.x, first.y, ordinal(one.ranks.together), { is: 'one big' }),
  ]);
}

export const lists = {
  description: () => {
    const { ranks } = rankings().find((c) => c.hidden);
    return `24 synthetic companies, ranked by three teams and then by the three together. One company is ${ordinal(ranks.audit)} for audit, ${ordinal(ranks.security)} for security and ${ordinal(ranks.dataChecks)} for data checks, so it is in nobody’s top five. Together, it is ${ordinal(ranks.together)}.`;
  },
  phone: () => draw({ width: PHONE, height: 412, columns: [29, 126, 223, 320], head: 24, top: 72, row: 13.8, bend: 46, dot: 3.2, box: 10, first: { x: 336, y: 82 } }),
  wide: () => draw({ width: WIDE, height: 500, columns: [90, 350, 610, 870], head: 30, top: 92, row: 16.6, bend: 120, dot: 4.6, box: 15, first: { x: 896, y: 107 }, wide: true }),
};
