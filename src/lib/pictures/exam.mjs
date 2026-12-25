// The picture on /lab/ask-the-ledger: the same exam sat twice by one AI, a dot for each of its 60 answers. A full dot
// is a right answer. The numbers are the December benchmark's own (data/ask-benchmark/2026-12/run.scores.json).
import { PHONE, WIDE, drawing, el, words } from './draw.mjs';

/** Right answers to the questions on public numbers, out of how many, for one of the benchmark's sets of tools. */
export function publicScore(scores, setup) {
  const s = scores.setups[setup];
  return { right: s.right_public_fact + s.right_relationship, of: s.n_public_fact + s.n_relationship };
}

function draw(scores, { width, height, columns, pitch, radius, blocks, size, drop }) {
  const sat = [
    { ...publicScore(scores, 'B'), label: 'right, with the whole web to search', one: true },
    { ...publicScore(scores, 'D'), label: 'right, with five files from the source', one: false },
  ];
  return drawing(width, height, sat.map(({ right, of, label, one }, k) => {
    const [left, top] = blocks[k];
    return [
      words(left, top, String(right), { is: one ? 'big one' : 'big' }),
      words(left + String(right).length * size * 0.63 + size * 0.24, top - size * 0.06, label),
      Array.from({ length: of }, (_, i) => el('circle', {
        class: i >= right ? 'p-blank' : one ? 'p-one-disc' : 'p-people',
        cx: left + radius + (i % columns) * pitch,
        cy: top + drop + radius + Math.floor(i / columns) * pitch,
        r: i >= right ? radius - 0.7 : radius,
      })),
    ];
  }));
}

/** @param {any} scores the benchmark's scores, as saved */
export const exam = (scores) => {
  const [web, files] = [publicScore(scores, 'B'), publicScore(scores, 'D')];
  return {
    description: `Two sets of ${web.of} dots, one for each answer an AI gave to the same questions on public numbers. With the whole web to search, ${web.right} are filled in: right answers. With five files from the people who publish the numbers, all ${files.right} are.`,
    phone: () => draw(scores, { width: PHONE, height: 410, columns: 12, pitch: 29.6, radius: 12, size: 30, drop: 18, blocks: [[20, 32], [20, 244]] }),
    wide: () => draw(scores, { width: WIDE, height: 272, columns: 12, pitch: 39.8, radius: 16, size: 44, drop: 24, blocks: [[0, 48], [530, 48]] }),
  };
};
