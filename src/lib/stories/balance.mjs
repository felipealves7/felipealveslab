// /lab/aviation-reliability: what its page gives the picture (public/js/story-balance.js), the picture in words,
// and the still shown with no JavaScript. Every number comes from data/aviation-minutes/story.json, written by
// pipelines/aviation-reliability/minutes.py.

export const script = 'story-balance';

/** Flights to a dot, in the pictures of eight months. */
export const DOT = 1000;
/** The ruler, in minutes: from an hour early to three hours late, and a last stretch for everything later. */
const FROM = -60, LATE = 180, END = 192;
export const RULER = { from: FROM, late: LATE, end: END };

const whole = (n) => n.toLocaleString('en-US');
const years = (story) => Object.keys(story.years).sort();
export const latest = (story) => ({ year: years(story).at(-1), ...story.years[years(story).at(-1)] });
export const meanOf = ({ delaySum, landed }) => delaySum / landed;
/** On time, out of every hundred flights that were due to go. */
export const keptOf = ({ onTime, scheduled }) => ((100 * onTime) / scheduled).toFixed(1);
/** An average in words: "9.33 min late". */
export const inWords = (mean, places = 2) => `${Math.abs(mean).toFixed(places)} min ${mean < 0 ? 'early' : 'late'}`;

/** The picture in words, for a screen reader. */
export const describe = (story) => {
  const y = latest(story);
  return `A pile of dots standing on a ruler that is marked in minutes, from an hour early to three hours late. Each dot is ${whole(DOT)} US flights of ${story.months} ${y.year}, at the minute they landed. Most stand on the early side, and a long thin tail runs out to the late side. The ruler balances at ${inWords(meanOf(y)).replace(' min ', ' minutes ')}, the average. Under it lie the ${whole(y.cancelled)} cancelled flights, which have no place on the ruler.`;
};

/** What the page hands to the script. */
export function picture(story) {
  const { day } = story, [hours, mins] = [(t) => Number(t.slice(0, 2)), (t) => Number(t.slice(3))];
  return {
    from: FROM, late: LATE, end: END, dot: DOT, months: story.months, kept: keptOf(latest(story)),
    day: { landed: day.landed, cancelled: day.cancelled, sum: day.delaySum, flights: day.flights.map(([time, city, late]) => [hours(time) * 60 + mins(time), city, late]) },
    years: years(story).map((year) => {
      const y = story.years[year];
      return { year: Number(year), landed: y.landed, sum: y.delaySum, cancelled: y.cancelled, minutes: y.perMinute, before: [y.before.flights, y.before.sum], after: [y.after.flights, y.after.sum] };
    }),
  };
}

const INK = '#191919', ORANGE = '#D23E20', GROUND = '#FBFAF7';
const f1 = (v) => String(Math.round(v * 10) / 10);

/** How many dots stand in each column of the ruler, `across` minutes wide: whole dots, one for each `dot` flights that landed. */
export function columns(y, across, dot = DOT) {
  const per = [...y.perMinute], sums = [0];
  per[0] += y.before.flights;
  for (const n of per) sums.push(sums.at(-1) + n);
  const by = (m) => {
    const i = Math.min(per.length, Math.max(0, m - FROM)), k = Math.floor(i);
    return i < per.length ? sums[k] + per[k] * (i - k) : sums.at(-1) + y.after.flights * Math.min(1, Math.max(0, (m - LATE) / (END - LATE)));
  };
  const exact = Array.from({ length: Math.round((END - FROM) / across) }, (_, c) => (by(FROM + (c + 1) * across) - by(FROM + c * across)) / dot);
  const out = exact.map(Math.floor), left = Math.round(y.landed / dot) - out.reduce((a, b) => a + b, 0);
  exact.map((n, c) => [n % 1, c]).sort((a, b) => b[0] - a[0]).slice(0, left).forEach(([, c]) => { out[c] += 1; });
  return out;
}

/** The latest year on its ruler, as a drawing. A column of dots is one dotted line. */
function drawing(story, { width = 400, height, left, right, top, rule, foot, words }) {
  const y = latest(story), minute = (width - left - right) / (END - FROM), X = (m) => left + (m - FROM) * minute;
  const g = Math.sqrt(((rule - top) * minute * DOT) / Math.max(...y.perMinute)), pile = columns(y, g / minute), mean = meanOf(y);
  const dotted = (size, gap) => `fill="none" stroke-linecap="round" stroke-width="${f1(size)}" stroke-dasharray="0 ${gap}"`;
  const gap = Math.round(g * 1000) / 1000;
  const dots = pile.map((n, c) => (n ? `M${f1(left + (c + 0.5) * g)} ${f1(rule - g / 2)}v-${f1((n - 1) * g + 0.05)}` : '')).join('');
  const lost = Math.round(y.cancelled / DOT), row = (width - left - right) / 120, tall = words ? 26 : 14, px = X(mean), under = rule + tall;
  const ticks = Array.from({ length: 25 }, (_, i) => `M${f1(X(FROM + i * 10))} ${rule}v${f1(tall * (i % 6 ? 0.2 : 0.34))}`).join('');
  const text = (tx, ty, size, said, more = '') => `<text x="${f1(tx)}" y="${f1(ty)}" font-size="${size}"${more}>${said}</text>`;
  const said = words ? `<g font-family="B612, system-ui, sans-serif" font-weight="700" fill="${INK}">${
    [[FROM, '1 h early', 'start'], [0, 'on time', 'middle'], [60, '1 h late', 'middle'], [120, '2 h', 'middle'], [LATE, '3 h+', 'middle']].map(([m, name, anchor]) => text(X(m) + (m === LATE ? 3 : 0), rule + tall - 6.5, 13, name, ` text-anchor="${anchor}"`)).join('')
  }${text(px, under + 38, 19, inWords(mean), ' text-anchor="middle"')}${text(px, under + 54, 13, 'on average', ' text-anchor="middle"')}${text(left, foot - 12, 16, `${whole(y.cancelled)} cancelled`, ` fill="${ORANGE}"`)}</g>` : '';
  return `<svg class="story-drawing" viewBox="0 0 ${width} ${height}" role="img" aria-label="${describe(story)}" xmlns="http://www.w3.org/2000/svg"><rect width="${width}" height="${height}" fill="${GROUND}"/><path d="M${f1(X(0))} ${top}V${rule}" stroke="${INK}" stroke-opacity=".28"/><path d="${dots}" stroke="${INK}" ${dotted(g * 0.9, gap)}/><rect x="${f1(left - 6)}" y="${rule}" width="${f1(width - left - right + 12)}" height="${tall}" rx="3" fill="${GROUND}" stroke="${INK}" stroke-width="1.5"/><path d="${ticks}" stroke="${INK}"/><path d="M${f1(px)} ${under}l10 14h-20z" fill="${INK}"/><path d="M${f1(left + row / 2)} ${foot}h${f1((lost - 1) * row + 0.05)}" stroke="${ORANGE}" ${dotted(words ? g * 0.9 : row * 0.7, Math.round(row * 1000) / 1000)}/>${said}</svg>`;
}

/** The still the page shows with no JavaScript, and on paper. */
export const still = (story) => drawing(story, { height: 450, left: 12, right: 12, top: 14, rule: 316, foot: 434, words: true });

/** The same pile from side to side and without its words, for the picture a shared link shows (scripts/share-images.mjs). There
 *  the cancelled flights are drawn big enough to be seen. */
export const share = (story) => drawing(story, { height: 210, left: 22, right: 22, top: 66, rule: 166, foot: 202, words: false });
