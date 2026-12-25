// The days behind the picture on /lab/brazil-power-price-contract: which days of the 2025 file CCEE wrote with a zero
// in front (01) in a file that writes the others without one (1).
//   node pipelines/ccee-pld/days.mjs     reads data/ccee-pld-horario/pld_horario_2025.csv, saves data/ccee-pld/days-2025.json
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parsePldFile, rowDate } from './load.mjs';

const YEAR = 2025;
const IN = new URL(`../../data/ccee-pld-horario/pld_horario_${YEAR}.csv`, import.meta.url);
const OUT = new URL(`../../data/ccee-pld/days-${YEAR}.json`, import.meta.url);

/** The days written with a zero in front, in order, and how many rows they fill. A day is written one way in all its rows. */
export function paddedDays(rows) {
  const ways = new Map();
  let count = 0;
  for (const r of rows) {
    const date = rowDate(r);
    const padded = /^0\d$/.test(r.DIA);
    if (padded) count += 1;
    if (ways.has(date) && ways.get(date) !== padded) throw new Error(`${date} is written both ways`);
    ways.set(date, padded);
  }
  return { padded: [...ways].filter(([, p]) => p).map(([date]) => date).sort(), rows: count };
}

/** What the picture draws, as saved. */
export const daysOf = (text, year = YEAR) => ({ year, source: `CCEE, PLD_HORARIO, pld_horario_${year}.csv, CC BY 4.0`, ...paddedDays(parsePldFile(text).rows) });

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const days = daysOf(readFileSync(IN, 'utf8'));
  writeFileSync(OUT, `${JSON.stringify(days)}\n`);
  console.log(`${days.padded.length} days written with a zero in front, in ${days.rows} rows: ${days.padded[0]} to ${days.padded.at(-1)}`);
}
