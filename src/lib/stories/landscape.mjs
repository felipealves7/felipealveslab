// The still of a story's landscape, drawn at build time: the picture a page shows with no JavaScript, and on
// paper. Some of the picture's lines, back to front, each filled with the ground so it covers what is behind it.
const f1 = (x) => String(Math.round(x * 10) / 10);

/** Hourly or daily values as steps across the picture, each value at the middle of its slot: a smooth line that
 *  never overshoots them (the same monotone cubic as public/js/story.js). */
export function spread(values, steps) {
  const n = values.length, d = [], m = [];
  for (let k = 0; k < n - 1; k += 1) d[k] = values[k + 1] - values[k];
  m[0] = d[0]; m[n - 1] = d[n - 2];
  for (let k = 1; k < n - 1; k += 1) m[k] = d[k - 1] * d[k] <= 0 ? 0 : (2 * d[k - 1] * d[k]) / (d[k - 1] + d[k]);
  return Array.from({ length: steps + 1 }, (_, j) => {
    const at = Math.min(n - 1, Math.max(0, (j / steps) * n - 0.5)), k = Math.min(n - 2, Math.floor(at)), u = at - k, w = 1 - u;
    return w * w * (1 + 2 * u) * values[k] + u * w * w * m[k] + u * u * (3 - 2 * u) * values[k + 1] - u * u * w * m[k + 1];
  });
}

const outline = (v, x, y, tall) => v.map((h, j) => `L${f1(x(j))} ${f1(y - h * tall)}`).join('').slice(1);

/**
 * @param {{ lines: { v: number[], at: number, mark?: boolean, from?: number, to?: number }[], width?: number,
 *   height?: number, horizon: number, base: number, tall: number, label: string, ground: string, sky: string,
 *   ink: string, mark: string, over?: string, under?: string }} picture
 * lines: back to front; `at` is how near each one stands, from 0 at the horizon to 1 at the front. `mark` draws the
 * line in the story's colour, or its steps `from` to `to`.
 */
export function landscape({ lines, width = 400, height = 300, horizon, base, tall, label, ground, sky, ink, mark, over = '', under = '' }) {
  if (!lines.length || lines.some((l) => !(l.at >= 0 && l.at <= 1) || l.v.some((h) => !Number.isFinite(h)))) throw new Error('A line of the still has no height or no place');
  const body = lines.map(({ v, at, mark: marked, from, to }, i) => {
    const y = horizon + (base - horizon) * at ** 1.5, high = tall * (0.13 + 0.87 * at ** 1.25), x = (j) => (j * width) / (v.length - 1);
    const front = i === lines.length - 1, whole = marked && from === undefined;
    // The sides and the foot of each shape run outside the drawing, so only its top edge shows a line.
    const shape = `M-9 ${f1(y - v[0] * high)}L${outline(v, x, y, high)}L${width + 9} ${f1(y - v.at(-1) * high)}V${height + 9}H-9Z`;
    const line = `<path d="${shape}" fill="${ground}" stroke="${whole ? mark : ink}" stroke-opacity="${whole ? 1 : f1(0.25 + 0.75 * at)}" stroke-width="${whole ? 2.4 : front ? 2 : 0.7}"/>`;
    if (from === undefined) return line;
    return `${line}<path d="M${outline(v.slice(from, to + 1), (j) => x(j + from), y, high)}" fill="none" stroke="${mark}" stroke-width="${front ? 2.4 : 0.9}"/>`;
  }).join('');
  return `<svg class="story-drawing" viewBox="0 0 ${width} ${height}" role="img" aria-label="${label}" xmlns="http://www.w3.org/2000/svg"><rect width="${width}" height="${height}" fill="${sky}"/>${under}<g stroke-linejoin="round">${body}</g>${over}</svg>`;
}
