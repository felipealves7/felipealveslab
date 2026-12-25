// The saved results behind the pictures on the home page, each from the file its own page reads.
import { readFileSync } from 'node:fs';
import power from '../../../data/power-by-hour/story.json' with { type: 'json' };
import crashes from '../../../data/dst-crashes/story.json' with { type: 'json' };
import flights from '../../../data/aviation-reliability/analysis-results.json' with { type: 'json' };
import benchmark from '../../../data/ask-benchmark/2026-12/run.scores.json' with { type: 'json' };
import figures from '../../../data/sinalvo/figures.json' with { type: 'json' };

const read = (path) => readFileSync(`${process.cwd().replace(/\/$/, '')}/data/${path}`, 'utf8');
const rows = (csv) => { const [head, ...body] = csv.trim().split('\n').map((l) => l.split(',')); return body.map((r) => Object.fromEntries(head.map((k, i) => [k, r[i]]))); };

/** The exam on public numbers with the whole web to search: right answers, out of how many. */
export function webScore(scores) {
  const s = scores.setups.B;
  return { right: s.right_public_fact + s.right_relationship, of: s.n_public_fact + s.n_relationship };
}

/** January to August of both years: the average arrival delay in minutes, and the flights cancelled. */
export function twoYears(results) {
  const [a, b] = [results.jan_aug_2025, results.jan_aug_2026];
  return { delay: [a.mean_signed_delay, b.mean_signed_delay], cancelled: [a.cancelled, b.cancelled] };
}

export const homeData = () => ({
  power,
  crashes,
  load: rows(read('power-lockdown/daily_load.csv')),
  lengths: JSON.parse(readFileSync('/tmp/air/lengths.json', 'utf8')),
  flights: twoYears(flights),
  benchmark: webScore(benchmark),
  figures: figures.models,
});
