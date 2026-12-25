// The runway lengths behind the picture on /lab/airport-data-contract: one length for every 400 runways on the list,
// longest first, with how many the list says are zero feet long and how many it gives no length.
//   node pipelines/airport-contract/lengths.mjs                 download runways.csv and save the lengths (needs network)
//   node pipelines/airport-contract/lengths.mjs --file <csv>    read a copy of runways.csv instead
// Saved output: data/airport-contract/runway-lengths.json. Run it when the page's picture should follow a newer list.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseCsv } from './csv.mjs';
import { BASE_URL } from './load.mjs';

export const EVERY = 400;
const OUTPUT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'data/airport-contract/runway-lengths.json');

/** The lengths of a list of runways, in feet, one for every `every` of them. rows: runways.csv, parsed. */
export function runwayLengths(rows, every = EVERY) {
  const known = rows.filter((r) => r.length_ft !== '').map((r) => Number(r.length_ft));
  const feet = known.filter((ft) => ft > 0).sort((a, b) => b - a);
  if (!feet.length) throw new Error('No runway on the list has a length');
  return {
    runways: rows.length,
    unknown: rows.length - known.length,
    zero: known.filter((ft) => ft === 0).length,
    middle: feet[Math.floor(feet.length / 2)],
    every,
    // The middle one of each group stands for its group, so the first line is not one odd entry.
    lengths: feet.filter((_, i) => i % every === Math.floor(every / 2)),
  };
}

async function main(argv) {
  const file = argv[0] === '--file' ? argv[1] : undefined;
  let text;
  let listed;
  if (file) {
    text = readFileSync(file, 'utf8');
    listed = argv[argv.indexOf('--listed') + 1];
  } else {
    const res = await fetch(`${BASE_URL}runways.csv`);
    if (!res.ok) throw new Error(`runways.csv returned HTTP ${res.status}`);
    listed = new Date(res.headers.get('last-modified')).toISOString().slice(0, 10);
    text = await res.text();
  }
  const out = {
    source: `OurAirports open data, https://ourairports.com/data/ (runways.csv from ${BASE_URL})`,
    licence: 'Public Domain',
    synthetic: false,
    listed,
    ...runwayLengths(parseCsv(text).rows),
  };
  writeFileSync(OUTPUT, `${JSON.stringify(out)}\n`);
  console.log(`${out.runways} runways on the list of ${out.listed}: ${out.lengths.length} lengths saved, ${out.zero} at zero feet, ${out.unknown} with no length`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main(process.argv.slice(2));
