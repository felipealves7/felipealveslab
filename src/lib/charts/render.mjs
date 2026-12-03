// Build-time rendering of the site's Altair charts (charts/*.py → src/charts/<name>.vl.json).
// compileChart() turns a Vega-Lite spec into Vega; withRows() hands it the rows the page built
// from its saved results; renderStatic() draws it to SVG in Node, reading files only from those
// the site serves under /data/. The browser runs the same compiled spec (src/lib/charts/live.mjs),
// so the picture with no JavaScript and the live chart share one layout.
import * as vl from 'vega-lite';
import { View, parse, loader as vegaLoader, textMetrics } from 'vega';
import { expressionInterpreter } from 'vega-interpreter';
import { readFileSync } from 'node:fs';

const ROOT = `file://${process.cwd().replace(/\/$/, '')}/`;
const PUBLIC = new URL('public/', ROOT);

// A chart's saved Vega-Lite spec, as charts/build.py wrote it.
export function loadSpec(name) {
  if (!/^[a-z0-9-]+$/.test(name)) throw new Error(`Bad chart name ${name}`);
  return JSON.parse(readFileSync(new URL(`src/charts/${name}.vl.json`, ROOT), 'utf8'));
}

// The width the page lays out: each panel's in a faceted chart, the plot's otherwise.
export const widthSignal = (vega) => (vega.signals ?? []).some((s) => s.name === 'child_width') ? 'child_width' : 'width';

// Fill the data sources a chart names in usermeta.rows (charts/theme.rows) with the rows the page
// built from its saved results. Every one must be filled, and nothing else may be.
export function withRows(vega, rows = {}) {
  const out = structuredClone(vega);
  const expected = out.usermeta?.rows ?? [];
  for (const name of Object.keys(rows)) if (!expected.includes(name)) throw new Error(`The chart takes no rows called "${name}"`);
  for (const name of expected) {
    const d = (out.data ?? []).find((x) => x.name === name);
    if (!d) throw new Error(`The compiled chart has no data source "${name}"`);
    if (!Array.isArray(rows[name]) || rows[name].length === 0) throw new Error(`No rows for the chart's data source "${name}"`);
    d.values = rows[name];
  }
  return out;
}

// Compile, refusing any warning: a warning means Vega-Lite dropped or changed part of the spec.
export function compileChart(spec) {
  const warnings = [];
  const logger = { level() { return logger; }, error(...a) { throw new Error(a.join(' ')); }, warn(...a) { warnings.push(a.join(' ')); return logger; }, info() { return logger; }, debug() { return logger; } };
  const { spec: vega } = vl.compile(spec, { logger });
  if (warnings.length) throw new Error(`Vega-Lite warnings for ${spec?.usermeta?.generator ?? 'chart'}: ${warnings.join('; ')}`);
  return vega;
}

// Chart data at build time: files the site serves under /data/, read from public/. Nothing else.
export function siteLoader() {
  const loader = vegaLoader();
  loader.load = async (uri) => {
    if (typeof uri !== 'string' || !/^\/data\/[\w./-]+$/.test(uri) || uri.includes('..')) throw new Error(`Charts read only /data/ files saved with the site, not ${uri}`);
    return readFileSync(new URL(`.${uri}`, PUBLIC), 'utf8');
  };
  return loader;
}

// Node has no canvas to measure text, and Vega's fallback (0.8 em a character) makes labels look
// wider than they are, which would move the layout. These are the widths of the site's own typefaces,
// in 1/1000 em: Inter's advance widths at weights 400 and 600, read from
// public/fonts/inter-latin-wght-normal.woff2, used for text at under 600 and at 600 and over; and
// IBM Plex Mono, 600 for every character. A character not listed is taken as 600.
const INTER_CHARS = [...' !"#$%&\'()*+,-./0123456789:;<=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[\\]^_`abcdefghijklmnopqrstuvwxyz{|}~·–—−’‘“”…×÷±°§€£ºª«»¹²³½¼¾•↓'];
const inter = (widths) => new Map(INTER_CHARS.map((c, i) => [c, widths[i]]));
const INTER_400 = inter([281,288,466,633,642,982,644,300,365,365,501,662,288,460,288,360,631,407,610,618,646,593,620,566,619,620,288,302,662,662,662,511,966,690,654,730,722,601,590,746,743,269,571,672,565,903,753,765,639,765,644,642,646,744,690,985,682,679,629,365,360,365,471,456,323,562,612,571,612,583,370,613,591,242,242,549,242,876,591,600,612,612,376,528,327,591,562,818,546,562,552,426,333,426,662,288,500,1000,662,261,261,440,440,864,662,662,662,456,568,667,611,482,454,583,583,304,442,446,847,802,882,562,834]);
const INTER_600 = inter([252,321,523,644,650,1004,663,326,373,373,540,673,319,465,319,379,660,423,623,636,666,612,640,576,640,640,319,329,673,673,673,543,999,728,659,737,722,605,588,749,746,277,580,703,565,922,759,769,645,773,652,650,660,736,728,1020,720,713,652,373,379,373,481,469,351,574,624,583,624,591,389,625,612,262,262,569,262,900,612,609,624,624,397,549,353,612,587,839,569,588,566,455,359,455,673,319,500,1000,673,294,294,507,501,956,673,673,673,458,568,679,629,487,460,634,634,324,454,463,870,831,907,503,881]);
const MONO_EM = 600;

export function textWidth(item, text) {
  const size = item.fontSize != null ? +item.fontSize || 0 : 11;
  const s = text == null ? '' : String(text).trim();
  if (/Plex Mono/.test(item.font ?? '')) return ([...s].length * MONO_EM / 1000) * size;
  const widths = +item.fontWeight >= 600 || item.fontWeight === 'bold' ? INTER_600 : INTER_400;
  let em = 0;
  for (const c of s) em += widths.get(c) ?? 600;
  return (em / 1000) * size;
}

// Numbers in path data and transforms to one decimal, which is finer than a pixel at 2x.
function roundNumbers(value) {
  return value.replace(/-?\d+\.\d{2,}/g, (n) => String(Math.round(Number(n) * 10) / 10));
}

// A long polyline (M x,y L x,y …) is rewritten with relative steps. The steps are taken between
// the rounded points, so every point lands exactly where the absolute path put it, in about two
// thirds of the characters.
const POLYLINE = /^M-?[\d.]+,-?[\d.]+(?:L-?[\d.]+,-?[\d.]+)+$/;
const tenths = (n) => Math.round(Number(n) * 10);
const num = (t) => {
  const s = String(Math.abs(t) / 10).replace(/^0\./, '.');
  return t < 0 ? `-${s}` : s;
};
export function relativePolyline(d) {
  if (d.length < 400 || !POLYLINE.test(d)) return d;
  const pts = d.slice(1).split('L').map((p) => p.split(',').map(tenths));
  let out = `M${num(pts[0][0])},${num(pts[0][1])}l`;
  for (let i = 1; i < pts.length; i += 1) {
    const dx = num(pts[i][0] - pts[i - 1][0]);
    const dy = num(pts[i][1] - pts[i - 1][1]);
    out += `${i > 1 && !dx.startsWith('-') ? ' ' : ''}${dx}${dy.startsWith('-') ? '' : ','}${dy}`;
  }
  return out;
}

export function tidySvg(svg, label) {
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  return svg
    .replace(/ (d|transform|points)="([^"]*)"/g, (_, k, v) => ` ${k}="${k === 'd' ? relativePolyline(roundNumbers(v)) : roundNumbers(v)}"`)
    .replace(/^<svg ([^>]*)class="marks"/, `<svg $1class="altair-svg" role="img" aria-label="${esc(label)}" focusable="false"`);
}

// Draw a compiled chart to SVG. `width` is the width of the plot (each panel's, when faceted); a
// chart that keeps its own size takes none. `signals` sets parameters such as a period. Returns the SVG and its full size, so callers can work out the room the axes
// and padding take.
export async function renderStatic(vega, { width, signals = {}, label }) {
  const previous = textMetrics.width;
  textMetrics.width = textWidth;
  try {
    const view = new View(parse(vega, null, { ast: true }), { renderer: 'none', expr: expressionInterpreter, loader: siteLoader() });
    if (width !== undefined) view.signal(widthSignal(vega), width);
    for (const [k, v] of Object.entries(signals)) view.signal(k, v);
    await view.runAsync();
    const raw = await view.toSVG();
    view.finalize();
    const size = raw.match(/^<svg [^>]*width="(\d+(?:\.\d+)?)" height="(\d+(?:\.\d+)?)"/);
    if (!size) throw new Error('Rendered SVG has no size');
    return { svg: tidySvg(raw, label ?? vega.description ?? ''), width: Number(size[1]), height: Number(size[2]) };
  } finally {
    textMetrics.width = previous;
  }
}

// Draw a chart at a given full width: the plot gets what is left after the axes and padding. A
// label that overhangs the plot can make that room depend on the width, so the fit is checked at
// the width itself and corrected once.
export async function renderAtWidth(vega, { fullWidth, signals, label }) {
  const probe = await renderStatic(vega, { width: 300, signals, label });
  let width = Math.floor(fullWidth - (probe.width - 300));
  let out = await renderStatic(vega, { width, signals, label });
  if (out.width !== fullWidth) {
    width += fullWidth - out.width;
    out = await renderStatic(vega, { width, signals, label });
  }
  if (out.width > fullWidth) throw new Error(`Chart is ${out.width} px wide at a ${fullWidth} px column`);
  return { ...out, panelWidth: width, chrome: fullWidth - width };
}
