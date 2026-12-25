// The picture on /lab/brazil-power-price-contract: the days of 2025, each written the way the official file of power
// prices wrote it. The first nine days of three months carry a zero in front. The days come from the raw file, counted
// by pipelines/ccee-pld/days.mjs.
import { PHONE, WIDE, drawing, words } from './draw.mjs';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const two = (n) => String(n).padStart(2, '0');

function draw({ year, padded }, { width, height, edge, left, top, column, row, days, fade }) {
  const zero = new Set(padded);
  return drawing(width, height, MONTHS.map((name, m) => {
    const last = new Date(Date.UTC(year, m + 1, 0)).getUTCDate();
    const y = top + m * row;
    return [
      words(edge, y, name, { is: 'quiet' }),
      Array.from({ length: Math.min(days, last) }, (_, i) => {
        const date = `${year}-${two(m + 1)}-${two(i + 1)}`;
        const x = left + (i + 0.5) * column;
        return zero.has(date)
          ? words(x, y, two(i + 1), { is: 'day one', anchor: 'middle' })
          : words(x, y, String(i + 1), { is: days < 31 && i >= days - fade ? 'day faint' : 'day', anchor: 'middle' });
      }),
    ];
  }));
}

/** @param {{ year: number, padded: string[] }} spelling the days written with a zero in front */
export const zero = (spelling) => ({
  description: `A calendar of ${spelling.year} with every day written as the official file of power prices wrote it. The first nine days of August, September and October have a zero in front, 01 to 09, and every other month starts 1, 2, 3.`,
  phone: () => draw(spelling, { width: PHONE, height: 344, edge: 20, left: 54, top: 26, column: 25.4, row: 27.4, days: 13, fade: 2 }),
  wide: () => draw(spelling, { width: WIDE, height: 410, edge: 0, left: 56, top: 26, column: 30.4, row: 33.6, days: 31, fade: 0 }),
});
