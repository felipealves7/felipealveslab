// /lab/spring-clock-change-road-deaths: what its page gives the picture (public/js/story-clock.js), the picture in
// words, and the still shown with no JavaScript. Every number comes from data/dst-crashes/story.json, written by
// pipelines/dst-crashes/story.mjs.
import { landscape, spread } from './landscape.mjs';

export const script = 'story-clock';

/** The picture in words, for a screen reader. */
export const describe = (story) => `A clock over a landscape made of ${story.lines.change.length} lines, each showing road deaths on the 28 days around the spring clock change. The line at the back is one state in one spring and jumps up and down. Every line in front of it has more states and more springs piled on, up to ${story.facts.change.states} of them over ${story.springs.change.length} springs, and gets calmer. In the front line only one hill is left: the five days from Monday to Friday, right after the change.`;

/** What the page hands to the script. */
export const picture = ({ lines, springs, extra, share }) => ({ lines, springs, extra, share });

// The landscape as a drawing: one pile in five, the five days after the change in orange, and the clock at three.
function drawing(story, { height, horizon, base, tall, face: [cy, r], words }) {
  const all = story.lines.change, steps = 112, days = all[0].length, width = 400;
  const x = (day) => ((day + 14.5) / days) * width, slot = (day) => Math.round((x(day) / width) * steps);
  const cx = x(-0.5), hand = (a, long, w) => `<path d="M${cx} ${cy}L${cx + Math.sin(a) * long * r} ${cy - Math.cos(a) * long * r}" stroke="#10141B" stroke-width="${w}" stroke-linecap="round"/>`;
  return landscape({
    lines: all.flatMap((v, i) => (i % 5 ? [] : [{ v: spread(v, steps), at: i / (all.length - 1), from: slot(0.5), to: slot(5.5) }])),
    tall, horizon, base, height, label: describe(story),
    sky: '#1C2637', ground: '#0B0F15', ink: '#FFFFFF', mark: '#FF704A',
    under: `<circle cx="${cx}" cy="${cy}" r="${r}" fill="#F4F6FA"/>${hand(Math.PI / 2, 0.5, 3.4)}${hand(0, 0.735, 2.2)}`,
    over: words ? `<path d="M${cx} ${cy + r + 4}V${height - 4}" stroke="#FFFFFF" stroke-opacity=".45" stroke-width=".8"/><g font-family="B612, system-ui, sans-serif" font-size="12.5" font-weight="700"><text x="${cx - 6}" y="${height - 9}" fill="#FFFFFF" text-anchor="end">the clocks change</text><text x="${cx + 6}" y="${height - 9}" fill="#FF704A">Monday to Friday</text></g>` : '',
  });
}

/** The still the page shows with no JavaScript, and on paper. */
export const still = (story) => drawing(story, { height: 300, horizon: 128, base: 258, tall: 460, face: [50, 34], words: true });

/** The same landscape, wider and without its words, for the picture a shared link shows (scripts/share-images.mjs). */
export const share = (story) => drawing(story, { height: 210, horizon: 130, base: 195, tall: 262, face: [106, 21] });
