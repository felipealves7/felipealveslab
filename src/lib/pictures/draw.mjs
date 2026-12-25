// The drawing kit of the short pages' lead pictures (src/lib/pictures/): SVG written at build time, so a picture
// needs no script. A picture is drawn twice, for a phone (390 wide) and for a wide screen (1000 wide), and
// src/components/LeadPicture.astro shows the one that fits. Its colours and type come from the classes in
// public/css/base.css: ink for everything ordinary, one orange for the one thing the page is about, and grey for
// what stays in the background.

/** The two sizes every picture is drawn at. The height is the picture's own. */
export const PHONE = 390;
export const WIDE = 1000;

const escape = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** A coordinate with one decimal, which is finer than a screen shows, so the page stays light. */
export const at = (v) => String(Math.round(v * 10) / 10);

/** An element: el('path', { d: 'M0 0' }, 'inner'). Numbers are rounded, and an attribute that is null or false is left out. */
export function el(name, attrs = {}, inner = '') {
  const list = Object.entries(attrs)
    .filter(([, v]) => v !== null && v !== undefined && v !== false)
    .map(([k, v]) => ` ${k}="${typeof v === 'number' ? at(v) : escape(v)}"`)
    .join('');
  return inner === '' ? `<${name}${list}/>` : `<${name}${list}>${inner}</${name}>`;
}

/**
 * Words on the picture, one line per item. `is` adds classes: "one" for the orange, "quiet" for the small grey words,
 * "big" for a number to read first. The words sit on a rim of the page's colour, so lines can pass behind them.
 */
export function words(x, y, lines, { is = '', anchor = 'start', leading = 19 } = {}) {
  const list = [].concat(lines);
  const cls = ['p-words', ...is.split(' ').filter(Boolean).map((c) => `p-${c}`)].join(' ');
  return el('text', { class: cls, x, y, 'text-anchor': anchor === 'start' ? null : anchor },
    list.map((l, i) => (i === 0 ? escape(l) : el('tspan', { x, dy: leading }, escape(l)))).join(''));
}

/** A path that goes from place to place: level between its points, and a soft fall or climb where the place changes. */
export function steps(points, slope) {
  let d = `M${at(points[0][0])} ${at(points[0][1])}`;
  for (let i = 1; i < points.length; i += 1) {
    const [x0, y0] = points[i - 1];
    const [x1, y1] = points[i];
    if (y0 === y1) { d += `H${at(x1)}`; continue; }
    const from = Math.max(x0, x1 - slope);
    const mid = (from + x1) / 2;
    d += `H${at(from)}C${at(mid)} ${at(y0)} ${at(mid)} ${at(y1)} ${at(x1)} ${at(y1)}`;
  }
  return d;
}

/** The whole picture. LeadPicture.astro gives it its description, so the drawing itself is hidden from screen readers. */
export const drawing = (width, height, parts) =>
  `<svg viewBox="0 0 ${width} ${at(height)}" aria-hidden="true" focusable="false">${parts.flat(Infinity).filter(Boolean).join('')}</svg>`;
