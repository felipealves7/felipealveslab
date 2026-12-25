// The picture the home page opens on: the hourly power price in Brazil on Tuesdays since 2021, one line each, the
// oldest at the horizon and 1 September 2026 in front, in orange. Every number comes from data/power-by-hour/story.json,
// the file behind the story the picture leads to. Drawn at build time; src/lib/home/hero.js then lights it by the
// reader's own hour.
import { spread } from '../stories/landscape.mjs';

const W = 960;
const H = 320;
/** Where the oldest line stands, where the front one does, and how tall the front one's peak is. */
const HORIZON = 104;
const BASE = 250;
const TALL = 222;

/** A shower of ten minutes at 5,500 watts, in MWh: a price in R$ per MWh times this is its cost in R$. */
export const SHOWER_MWH = (5500 * 10) / 60 / 1e6;

/** What the shower costs at an hour's price: "5 cents", "R$1.48". src/lib/home/hero.js writes it the same way. */
export function money(price) {
  const cents = Math.round(price * SHOWER_MWH * 100);
  return cents < 100 ? `${cents} cents` : `R$${(cents / 100).toFixed(2)}`;
}

const f1 = (x) => String(Math.round(x * 10) / 10);

/** A line as small steps from one point to the next: half the characters of its coordinates written in full. */
export function outline(ys, dx, x = -9) {
  let y = Math.round(ys[0] * 10);
  const steps = ys.slice(1).map((v) => {
    const next = Math.round(v * 10);
    const d = (next - y) / 10;
    y = next;
    return `${dx}${d < 0 ? '' : ' '}${d}`;
  });
  return `M${x} ${Math.round(ys[0] * 10) / 10}${x === -9 ? 'h9' : ''}l${steps.join(' ').replace(/\b0\./g, '.')}`;
}

/** The rows up to the day in front, that day, and the tallest climb among them, which sets the scale. */
export function days(story) {
  const last = story.rows.findIndex(([date]) => date === story.days.tuesday.date);
  if (last === -1) throw new Error('data/power-by-hour/story.json has no row for its own day');
  const rows = story.rows.slice(0, last + 1);
  return { rows, day: rows[last], top: Math.max(...rows.map(([, p]) => Math.max(...p) - Math.min(...p))) };
}

/** Fewer of the flat early years, and every Tuesday once the land starts to move. */
const every = (date) => (date < '2023' ? 6 : date < '2024' ? 4 : date < '2025' ? 2 : 1);

/** The land as an SVG that stretches to the screen's width, and what the script needs to walk along its front line. */
export function land(story) {
  const { rows, day, top } = days(story);
  const last = rows.length - 1;
  let lines = 0;
  const body = rows.map(([date, prices], i) => {
    const front = i === last;
    if (!front && i % every(date)) return '';
    lines += 1;
    const near = i / last;
    const y = HORIZON + (BASE - HORIZON) * near ** 1.55;
    const tall = TALL * (0.5 + 0.5 * near);
    const low = Math.min(...prices);
    const steps = front ? 288 : date < '2026' ? 48 : 96;
    const line = spread(prices.map((p) => (p - low) / top), steps).map((h) => y - h * tall);
    const shade = Math.round((0.26 + 0.62 * near ** 1.3) * 20) / 20;
    // A day whose price never moved is a line on the water.
    if (line.every((v) => y - v < 0.4)) return `<path class="sea" stroke-opacity="${shade}" d="M0 ${f1(y)}h${W}"/>`;
    const edge = outline(line, W / steps);
    const shape = `d="${edge}h9V${H + 9}H-9Z"`;
    return front ? `<path class="hill" stroke="none" ${shape}/><path class="mine" d="${edge}h9"/>` : `<path class="hill" stroke-opacity="${shade}" ${shape}/>`;
  }).join('');
  const [, prices] = day;
  const low = Math.min(...prices);
  const line = spread(prices.map((p) => (p - low) / top), 144).map((h) => Number(((BASE - h * TALL) / H).toFixed(4)));
  return {
    svg: `<svg class="land" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true" focusable="false">${body}</svg>`,
    lines,
    /** For the script: the 24 prices of the day in front, the height of its line across the picture, and the scale. */
    data: { prices, line, horizon: HORIZON / H, low: Math.max(...line), cents: SHOWER_MWH * 100 },
    /** How high the line stands at noon, from the bottom of the picture: where the price waits without the script. */
    noon: 1 - Math.max(...line),
  };
}
