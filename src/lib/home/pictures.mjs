// The pictures in the home page's list, drawn at build time. One rule for all of them: ink is everything there is,
// orange is what I found, and nothing else is on the picture. A Work case keeps the picture of its own page, cropped
// and without its words, because the sentence beside it says them. The other pieces have a small drawing of their
// result. Every number comes from the data saved with the piece. Colours come from the classes in base.css.
import { spread } from '../stories/landscape.mjs';
import { permission } from '../pictures/permission.mjs';
import { people } from '../pictures/people.mjs';
import { six } from '../pictures/six.mjs';
import { forty } from '../pictures/forty.mjs';
import { stuck } from '../pictures/stuck.mjs';
import { lists } from '../pictures/lists.mjs';
import { payday } from '../pictures/payday.mjs';
import { publicScore } from '../pictures/exam.mjs';
import { drawnAs } from '../stories/weekend.mjs';
import { columns, latest, meanOf, RULER } from '../stories/balance.mjs';
import { days, outline } from './land.mjs';
import { homeData } from './data.mjs';

const f1 = (x) => String(Math.round(x * 10) / 10);
const range = (n) => Array.from({ length: n }, (_, i) => i);
const svg = (w, h, body, cls = '') => `<svg class="d${cls}" viewBox="0 0 ${w} ${h}" aria-hidden="true" focusable="false">${body}</svg>`;

// ---------- the Work cases' own pictures ----------

/** A page's picture without its words, seen through a smaller window. */
const crop = (picture, size, view, cls = '') => picture[size]()
  .replace(/<text\b[^]*?<\/text>/g, '')
  .replace(/ pathLength="1"| p-draw/g, '')
  .replace(/^<svg viewBox="[^"]*"/, `<svg class="d${cls}" viewBox="${view}"`);

// ---------- small drawings, 120 by 90 ----------

const small = (body) => svg(120, 90, body);
const dot = (x, y, r, cls) => `<circle class="${cls}" cx="${f1(x)}" cy="${f1(y)}" r="${r}"/>`;
/** So many dots in rows across the drawing. */
const grid = (n, columns, r, cls) => {
  const rows = Math.ceil(n / columns);
  return range(n).map((i) => dot(6 + ((i % columns) + 0.5) * (108 / columns), 6 + (Math.floor(i / columns) + 0.5) * (78 / rows), r, cls(i))).join('');
};

/** Flights: a dot for every 40,000 that landed, piled on a ruler at the minute they did. It balances on one point, the average
 *  delay. The cancelled ones, as many dots for as many flights, lie under it: they have no minute to stand at. */
export function balance(story, each = 40000) {
  const year = latest(story);
  const minute = 112 / (RULER.end - RULER.from);
  const [rule, tallest] = [63, 58];
  // The biggest dots that leave the pile inside the drawing.
  let pitch = 5;
  let pile;
  do { pitch -= 0.05; pile = columns(year, pitch / minute, each); } while (Math.max(...pile) * pitch > tallest);
  const at = f1(4 + (meanOf(year) - RULER.from) * minute);
  const landed = pile.flatMap((n, c) => range(n).map((r) => dot(4 + (c + 0.5) * pitch, rule - 1.6 - (r + 0.5) * pitch, f1(pitch * 0.42), 'd-dot')));
  const cancelled = range(Math.round(year.cancelled / each)).map((i) => dot(7 + i * 8, 84, 2.8, 'd-one-dot'));
  return small(`${landed.join('')}<path class="d-line d-mid" d="M3 ${rule}H117"/><path class="d-dot" d="M${at} ${rule + 1}l6 9h-12z"/>${cancelled.join('')}`);
}

/** Runways: fifteen lengths drawn to one scale, the longest first, and a dot for each one listed as zero feet long. Its page
    left the list, and its share picture still wears it (scripts/share-images.mjs). */
export function runways({ lengths, zero }) {
  const n = 15;
  const shown = range(n).map((i) => lengths[Math.floor(((i + 0.5) / n) * lengths.length)]);
  return small(shown.map((ft, i) => `<path class="d-line" d="M7 ${f1(6 + i * 3.6)}h${f1((ft / shown[0]) * 106)}"/>`).join('') + range(zero).map((i) => dot(7.6, 60.5 + i * 5, 1.9, 'd-one-dot')).join(''));
}

/** The land of the opening picture again, small: its last lines, the orange one and the sun over lunch. */
export function lunch(story) {
  const { rows } = days(story);
  const last = rows.length - 1;
  const shown = rows.filter((_, i) => i === last || (i > last - 110 && i % 7 === 0));
  const top = Math.max(...shown.map(([, p]) => Math.max(...p) - Math.min(...p)));
  return small(`<circle class="d-sun" cx="62" cy="12" r="6.5"/>${shown.map(([, prices], i) => {
    const near = i / (shown.length - 1);
    const y = 42 + 40 * near ** 1.3;
    const tall = 74 * (0.3 + 0.7 * near);
    const low = Math.min(...prices);
    const edge = `${outline(spread(prices.map((p) => (p - low) / top), 48).map((h) => y - h * tall), 2.5)}h9`;
    return i === shown.length - 1 ? `<path class="d-ground" d="${edge}V99H-9Z"/><path class="d-one d-mid" d="${edge}"/>` : `<path class="d-hill" d="${edge}V99H-9Z"/>`;
  }).join('')}`);
}

/** The GSF: a glass for each year, full to the share of their guarantee the dams delivered, and in orange the water that came
 *  and never became power. The line across is 100% of the guarantee. */
export function glasses({ years }) {
  const [base, line] = [84, 12];
  const pitch = 112 / years.length;
  const wide = pitch - 3.4;
  const tall = (base - line) / 100;
  return small(`${years.map((y, i) => {
    const x = f1(4 + i * pitch + 1.7);
    const top = base - y.delivered * tall;
    const box = (from, high, cls) => `<path class="${cls}" d="M${x} ${f1(from)}h${f1(wide)}v${f1(high)}h${f1(-wide)}z"/>`;
    return `${y.orange >= 0.5 ? box(top - y.orange * tall, y.orange * tall, 'd-one-dot') : ''}${box(top, base - top, 'd-dot')}`;
  }).join('')}<path class="d-line d-mid" d="M2 ${line}H118"/>`);
}

/** The long weekend: a dot for each day, a week to a column with Monday at the top. Open dots are days that looked like
 *  a working day, full ones like a weekend, and the days in a row that did are orange. It ends with their last week. */
export function weekend({ weekend: run, days: all }) {
  const end = all.findIndex(([date]) => date === run.to);
  const shown = all.slice(0, Math.ceil((end + 1) / 7) * 7);
  const pitch = 120 / (shown.length / 7);
  const wears = { work: 'd-line', rest: 'd-dot', long: 'd-one-dot' };
  const dots = shown.map((day, i) => {
    const as = drawnAs(day, run);
    return dot((Math.floor(i / 7) + 0.5) * pitch, ((i % 7) + 0.5) * pitch, as === 'work' ? 2.7 : 3.3, wears[as]);
  });
  return svg(120, Math.ceil(7 * pitch), dots.join(''));
}

/** The exam: a circle for each answer, the right ones filled in. */
export const exam = ({ right, of }) => small(grid(of, 10, 3.7, (i) => (i < right ? 'd-one-dot' : 'd-line')));

/** The ideas scored before one was picked, and that one crossed out at the end of the week. */
export const ideas = ({ scored }) => small(`${grid(scored, 6, 6, (i) => (i === 9 ? 'd-none' : 'd-line'))}<path class="d-one d-mid" d="M62.5 38.5l13 13M75.5 38.5l-13 13"/>`);

// ---------- the clock change, large ----------

/** One pile of springs in three under a clock at three, and the five working days after the change in orange. The small
 *  one, for a row of the list, has fewer lines and no words. */
export function clock(story, { small = false } = {}) {
  const all = story.lines.change;
  const every = small ? 6 : 3;
  const shown = all.filter((_, i) => i === all.length - 1 || i % every === 0);
  const count = all[0].length;
  const [width, height, per, horizon, tall, r] = [420, 262, 3, 112, 400, 27];
  const base = height - 50;
  const dx = width / (count * per);
  const [from, to] = [15 * per, 20 * per]; // Monday to Friday, counted from the first of the 28 days
  const cx = 14.5 * per * dx;
  const lines = shown.map((v, i) => {
    const near = i / (shown.length - 1);
    const front = i === shown.length - 1;
    const y = horizon + (base - horizon) * near ** 1.5;
    const high = tall * (0.13 + 0.87 * near ** 1.25);
    const line = spread(v, count * per).map((h) => y - h * high);
    const shade = Math.round((0.3 + 0.7 * near) * 20) / 20;
    return `<path class="d-hill" stroke-opacity="${shade}" d="${outline(line, dx)}h9V${height + 9}H-9Z"/><path class="d-one ${front ? 'd-front' : 'd-fine'}" d="${outline(line.slice(from, to + 1), dx, from * dx)}"/>`;
  }).join('');
  const face = `<circle class="d-face" cx="${cx}" cy="40" r="${r}"/><path class="d-hand" d="M${cx} 40h${f1(r * 0.52)}M${cx} 40v${f1(-r * 0.76)}"/>`;
  if (small) return svg(width, height, face + lines, ' d-night d-far');
  const words = (x, y, text, cls = '') => `<text x="${f1(x)}" y="${y}"${cls}>${text}</text>`;
  return svg(width, height, `${face}${lines}<path class="d-line d-thin" d="M${cx} 72V${height - 34}"/>`
    + words(cx - 8, height - 14, 'the clocks change', ' text-anchor="end"') + words(cx + 8, height - 14, 'Monday to Friday', ' class="d-one-word"'), ' d-night');
}

/** The large drawing of a subject's first piece, and the small one every piece has, by slug. */
export function drawings({ power, crashes, lockdown, dams, flights, scores, figures }) {
  return {
    large: {
      'aviation-platform': crop(permission, 'wide', '0 14 1000 466'),
      'risk-analysis': crop(lists, 'wide', '40 40 900 440', ' d-few'),
      'finance-forecasting': crop(payday, 'wide', '0 20 1000 330', ' d-few'),
      'spring-clock-change-road-deaths': clock(crashes),
    },
    small: {
      'aviation-platform': crop(permission, 'wide', '80 14 520 466', ' d-hair'),
      'baggage-discovery': crop(people, 'phone', '14 0 362 350'),
      'uld-planning': crop(six, 'phone', '14 62 382 250'),
      'bags-at-risk': crop(forty, 'phone', '8 4 376 300'),
      'flight-status': crop(stuck, 'phone', '0 40 390 370', ' d-few').replace(/<circle class="p-dot"[^>]*\/>/, ''),
      'risk-analysis': crop(lists, 'phone', '14 52 340 346', ' d-few'),
      'finance-forecasting': crop(payday, 'phone', '0 50 390 200', ' d-few'),
      'spring-clock-change-road-deaths': clock(crashes, { small: true }),
      'aviation-reliability': balance(flights),
      'brazil-gsf': glasses(dams),
      'brazil-power-lunch-and-dinner': lunch(power),
      'brazil-lockdown-power-load': weekend(lockdown),
      'ask-the-ledger': exam(publicScore(scores, 'B')),
      sinalvo: ideas(figures),
    },
  };
}

let drawn = null;
/** The drawings of the whole list from the saved results, made once in a build. */
export const homePictures = () => (drawn ??= drawings(homeData()));
