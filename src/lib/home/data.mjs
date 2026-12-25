// The saved results behind the pictures on the home page, each from the file its own page reads.
import power from '../../../data/power-by-hour/story.json' with { type: 'json' };
import crashes from '../../../data/dst-crashes/story.json' with { type: 'json' };
import lockdown from '../../../data/power-lockdown/story.json' with { type: 'json' };
import lengths from '../../../data/airport-contract/runway-lengths.json' with { type: 'json' };
import flights from '../../../data/aviation-minutes/story.json' with { type: 'json' };
import scores from '../../../data/ask-benchmark/2026-12/run.scores.json' with { type: 'json' };
import figures from '../../../data/sinalvo/figures.json' with { type: 'json' };

export const homeData = () => ({ power, crashes, lockdown, lengths, flights, scores, figures: figures.models });
