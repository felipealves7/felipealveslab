// The saved results behind the pictures on the home page, each from the file its own page reads.
import power from '../../../data/power-by-hour/story.json' with { type: 'json' };
import crashes from '../../../data/dst-crashes/story.json' with { type: 'json' };
import lockdown from '../../../data/power-lockdown/story.json' with { type: 'json' };
import lengths from '../../../data/airport-contract/runway-lengths.json' with { type: 'json' };
import flights from '../../../data/aviation-reliability/analysis-results.json' with { type: 'json' };
import scores from '../../../data/ask-benchmark/2026-12/run.scores.json' with { type: 'json' };
import figures from '../../../data/sinalvo/figures.json' with { type: 'json' };

/** January to August of both years: the average arrival delay in minutes, and the flights cancelled. */
export function twoYears(results) {
  const [a, b] = [results.jan_aug_2025, results.jan_aug_2026];
  return { delay: [a.mean_signed_delay, b.mean_signed_delay], cancelled: [a.cancelled, b.cancelled] };
}

export const homeData = () => ({ power, crashes, lockdown, lengths, flights: twoYears(flights), scores, figures: figures.models });
