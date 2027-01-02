// /lab/brazil-gsf: what its page gives the picture (public/js/story-gsf.js), the picture in words, and the still shown with
// no JavaScript. Every number comes from data/brazil-gsf/story.json, written by pipelines/brazil-gsf/model.py.
export const script = 'story-gsf';

/** The years when the rivers brought the whole guarantee, give or take 1%, and the dams still fell short. */
export const wetYears = ({ years }) => years.filter((y) => y.brought >= 99).map((y) => y.year);

const list = (items) => `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`;

/** The picture in words, for a screen reader. */
export const describe = (story) => {
  const { years } = story;
  return `Eight glasses, one for each year from ${years[0].year} to ${years.at(-1).year}, under one line: 100% of the power Brazil's big dams may sell. The black in each glass is the GSF, the share they really delivered: ${years.map((y) => `${Math.round(y.delivered)}% in ${y.year}`).join(', ')}. In ${list(wetYears(story))} orange fills the rest, up to the line: water that came and never became power.`;
};

/** What the page hands to the script. */
export const picture = (story) => story;

const INK = '#191919', ORANGE = '#D23E20', GROUND = '#FBFAF7';
const f1 = (v) => String(Math.round(v * 10) / 10);

/** The eight glasses as a drawing. */
function drawing(story, { width = 400, height, left, right, line, base, gap, words }) {
  const { years } = story, cell = (width - left - right) / years.length, tall = (base - line) / 100, w = cell - gap, wave = w / 9;
  const glasses = years.map((y, i) => {
    const x = left + i * cell + gap / 2, top = base - y.delivered * tall, up = top - y.orange * tall;
    const surface = (at) => `M${f1(x)} ${f1(at)}q${f1(w / 4)} ${f1(-wave)} ${f1(w / 2)} 0t${f1(w / 2)} 0`;
    const water = (at, fill) => `<path d="${surface(at)}V${f1(base)}h${f1(-w)}z" fill="${fill}"/>`;
    return `${y.orange >= 0.5 ? water(up, ORANGE) : ''}${water(top, INK)}<path d="M${f1(x)} ${f1(line - 9)}V${f1(base)}h${f1(w)}V${f1(line - 9)}" fill="none" stroke="${INK}" stroke-width="1.1"/>${words ? `<text x="${f1(x + w / 2)}" y="${f1(top + 24)}" text-anchor="middle" fill="${GROUND}">${Math.round(y.delivered)}%</text><text x="${f1(x + w / 2)}" y="${f1(base + 20)}" text-anchor="middle">’${String(y.year).slice(2)}</text>` : ''}`;
  }).join('');
  const said = words ? `<text x="${left}" y="${line - 17}">100%: all they may sell</text>` : '';
  return `<svg class="story-drawing" viewBox="0 0 ${width} ${height}" role="img" aria-label="${describe(story)}" xmlns="http://www.w3.org/2000/svg"><rect width="${width}" height="${height}" fill="${GROUND}"/><g font-family="B612, system-ui, sans-serif" font-size="12.5" font-weight="700" fill="${INK}">${glasses}<path d="M${left - 6} ${line}H${width - right + 6}" stroke="${INK}" stroke-width="2" fill="none"/>${said}</g></svg>`;
}

/** The still the page shows with no JavaScript, and on paper. */
export const still = (story) => drawing(story, { height: 300, left: 14, right: 14, line: 52, base: 268, gap: 8, words: true });

/** The same glasses without their words, for the picture a shared link shows (scripts/share-images.mjs). */
export const share = (story) => drawing(story, { height: 210, left: 16, right: 16, line: 74, base: 204, gap: 9 });
