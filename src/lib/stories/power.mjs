// /lab/brazil-power-lunch-and-dinner: what its page gives the picture (public/js/story-power.js), the picture in
// words, and the still shown with no JavaScript. Every number comes from data/power-by-hour, written by
// pipelines/power-by-hour/analyse.mjs.
import { landscape, spread } from './landscape.mjs';

export const script = 'story-power';

/** The picture in words, for a screen reader. */
export const describe = (story) => {
  const years = Object.keys(story.flat);
  return `A landscape made of ${story.rows.length} lines, one for each Tuesday from January ${years[0]} to November ${years.at(-1)}. The oldest lines are nearly flat. The newest sink into a canyon around lunch and rise into tall peaks at six in the evening.`;
};

/** What the page hands to the script: the Tuesdays, the two days, and what R$1 per megawatt-hour adds to a shower, in cents. */
export function picture(story, results) {
  const { watts, minutes } = results.shower;
  return { rows: story.rows, flat: story.flat, days: story.days, cents: (watts * minutes) / 60 / 1e4, roofs: results.roofs.from };
}

// The landscape as a drawing: a Tuesday in thirteen while the price was flat, more of them as it starts to climb,
// and the one the story follows in orange.
function drawing(story, { height, horizon, base, tall, sun, words }) {
  const { rows } = story, day = rows.findIndex((r) => r[0] === story.days.tuesday.date), last = rows.length - 1;
  const top = Math.max(...rows.map((r) => Math.max(...r[1]) - Math.min(...r[1])));
  const every = (date) => (date < '2025' ? 13 : date < '2026' ? 5 : 3);
  const lines = rows.flatMap(([date, prices], i) => {
    if (i !== day && (i % every(date) || Math.abs(i - day) === 1)) return [];
    const low = Math.min(...prices);
    // 48 or 96 steps a day, so that every hour is on one and a peak keeps its tip.
    return [{ v: spread(prices.map((p) => (p - low) / top), date < '2026' ? 48 : 96), at: i / last, mark: i === day }];
  });
  const x = (h) => ((h + 0.5) / 24) * 400;
  return landscape({
    lines, height, tall, horizon, base, label: describe(story),
    sky: '#FBFAF7', ground: '#FBFAF7', ink: '#191919', mark: '#D23E20',
    under: `<circle cx="${x(12)}" cy="${sun[0]}" r="${sun[1]}" fill="#F7BC2F"/>`,
    over: words ? `<g font-family="B612, system-ui, sans-serif" font-size="13.5" font-weight="700" fill="#191919" text-anchor="middle"><text x="${x(12)}" y="${height - 10}">lunch</text><text x="${x(18)}" y="${height - 10}">dinner</text></g>` : '',
  });
}

/** The still the page shows with no JavaScript, and on paper. */
export const still = (story) => drawing(story, { height: 300, horizon: 150, base: 268, tall: 170, sun: [46, 15], words: true });

/** The same landscape, lower and without its words, for the story's card on /lab. */
export const card = (story) => drawing(story, { height: 200, horizon: 88, base: 188, tall: 132, sun: [30, 12] });
