// The picture a link to the site shows when somebody shares it, 1200 by 630: one for the home page and one for every
// piece, in public/assets/share/. Each is a small page written here, laid out as the site is: the wordmark, the title,
// and the piece's drawing from the home page's list. A story has its own picture from side to side instead, and the
// home page its opening picture just before sunset. Chrome or Chromium photographs them (scripts/chrome.mjs):
//   node scripts/share-images.mjs          the ones whose title, drawing or data changed
//   node scripts/share-images.mjs --all    all of them
// share-images.sha256 records what each picture was made from and the file it gave, so scripts/share-images.test.mjs can
// tell when one is out of date.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chrome } from './chrome.mjs';
import { frontMatter } from './front-matter.mjs';
import { headline, siteCards } from '../src/lib/records.mjs';
import { homePictures, runways } from '../src/lib/home/pictures.mjs';
import { homeSubjects } from '../src/lib/home/subjects.mjs';
import { land } from '../src/lib/home/land.mjs';
import { VIEW_BOX, NAME, TAG } from '../src/lib/wordmark.mjs';
import { zero } from '../src/lib/pictures/zero.mjs';
import * as clock from '../src/lib/stories/clock.mjs';
import * as weekend from '../src/lib/stories/weekend.mjs';
import * as balance from '../src/lib/stories/balance.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = (path) => readFileSync(join(root, path), 'utf8');
const json = (path) => JSON.parse(read(path));
export const FOLDER = 'public/assets/share';
export const SUMS = 'scripts/share-images.sha256';
export const [WIDTH, HEIGHT] = [1200, 630];

const css = read('public/css/base.css');
/** A part of base.css, from one of its comments to another. */
function rules(from, to) {
  const [a, b] = [css.indexOf(from), css.indexOf(to)];
  if (a === -1 || b < a) throw new Error(`public/css/base.css has no part from "${from}" to "${to}"`);
  return css.slice(a, b);
}
const STYLE = `${read('public/css/tokens.css').split('@media')[0]}
@font-face{font-family:B612;font-weight:400;src:url(fonts/b612-latin-400-normal.woff2)}
@font-face{font-family:B612;font-weight:700;src:url(fonts/b612-latin-700-normal.woff2)}
${rules('/* The drawings of that list', '/* ---------- Charts')}
${rules('.p-words{', '@media (min-width:480px)')}
body{margin:0}
main{position:relative;width:${WIDTH}px;height:${HEIGHT}px;overflow:hidden;background:var(--color-paper);color:var(--color-ink);font-family:var(--font-sans)}
.wordmark{position:absolute;left:64px;top:48px;width:236px;fill:currentColor}
.wordmark path+path{fill:var(--color-mark)}
h1{position:absolute;left:64px;top:122px;width:540px;margin:0;font-size:58px;line-height:1.12;letter-spacing:var(--tight);word-spacing:var(--tight-words)}
.entry{position:absolute;right:64px;top:64px;width:500px;height:502px;display:grid;place-items:center}
.entry svg{width:500px;max-height:502px;font-family:var(--font-sans)}
.entry .d-few :is(.p-line,.p-thread){stroke-width:1.8}
.entry .d-hair .p-line{stroke-width:.8}
.entry .d-hair .p-one-line{stroke-width:6}
.across h1{width:1072px;font-size:54px;text-wrap:balance}
.across>svg:first-child{position:absolute;left:0;bottom:0;width:100%;height:auto}
.night{color:#fff}
.night .wordmark path+path{fill:var(--color-lab-on-ink)}
.lit{background:linear-gradient(var(--air) 0,var(--air) 120px,var(--low) 347px,var(--ground) 347px)}
.lit>i{position:absolute;width:88px;height:88px;margin:-44px 0 0 -44px;border-radius:50%;background:var(--color-sun);box-shadow:0 0 110px 34px rgb(250 190 60/.4)}
.lit>.land{height:420px}
.land path{vector-effect:non-scaling-stroke;stroke-linejoin:round}
.land .hill{fill:var(--ground);stroke:currentColor;stroke-width:1.5}
.land .sea{fill:none;stroke:currentColor;stroke-width:1.2}
.land .mine{fill:none;stroke:var(--color-follow);stroke-width:6;stroke-linecap:round}`;

const page = (title, picture, main = '<main>') => `<!doctype html><html lang="en"><meta charset="utf-8"><title>${title}</title><style>${STYLE}</style>
${main}${picture}<svg class="wordmark" viewBox="${VIEW_BOX}"><path d="${NAME}"/><path d="${TAG}"/></svg><h1>${title}</h1></main></html>
`;

/** The home page's opening picture in the light of one moment: the colours of the sky, its foot and the ground, as
 *  src/lib/home/hero.js has them at that hour, and where the sun stands. */
const lit = (title, [air, low, ground], [x, y]) => page(title, `${land(json('data/power-by-hour/story.json')).svg}<i style="left:${x}px;top:${y}px"></i>`, `<main class="across lit" style="--air:${air};--low:${low};--ground:${ground}">`);

/** Every picture by name, each as the page it is photographed from. The home page's is called "home". */
export function sharePages() {
  const entries = readdirSync(join(root, 'src/content/lab')).filter((f) => /^[^_].*\.md$/.test(f)).map((f) => ({ id: f.slice(0, -3), data: frontMatter(read(`src/content/lab/${f}`)).data }));
  const cards = siteCards(entries);
  const titles = { ...Object.fromEntries(cards.map((c) => [c.slug, headline(c.title)])), ...Object.fromEntries(homeSubjects(cards).flatMap((s) => s.pieces.map((p) => [p.slug, p.title]))) };
  const drawings = { ...homePictures().small, 'brazil-power-price-contract': zero(json('data/ccee-pld/days-2025.json')).phone(), 'airport-data-contract': runways(json('data/airport-contract/runway-lengths.json')) };
  const pages = Object.fromEntries(cards.map(({ slug }) => [slug, page(titles[slug], `<div class="entry">${drawings[slug]}</div>`)]));
  const across = (slug, picture, cls = '') => { pages[slug] = page(titles[slug], picture, `<main class="across${cls}">`); };
  across('brazil-lockdown-power-load', weekend.share(json('data/power-lockdown/story.json')));
  across('aviation-reliability', balance.share(json('data/aviation-minutes/story.json')));
  across('spring-clock-change-road-deaths', clock.share(json('data/dst-crashes/story.json')), ' night');
  pages['brazil-power-lunch-and-dinner'] = lit(titles['brazil-power-lunch-and-dinner'], ['#FBFAF7', '#FBFAF7', '#FBFAF7'], [625, 306]);
  const [, h1] = /<h1>([^<]+)<\/h1>/.exec(read('src/pages/index.astro'));
  pages.home = lit(h1, ['#F2DEC6', '#F8C88F', '#F2E8DB'], [820, 322]);
  return pages;
}

const sha256 = (data) => createHash('sha256').update(data).digest('hex');
export const fileOf = (name) => `${FOLDER}/${name}.png`;
/** A line of the checksum file: the picture's name, its page and the file it gave. */
export const sumOf = (name, html) => `${sha256(html)}  ${sha256(readFileSync(join(root, fileOf(name))))}  ${name}`;

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const pages = sharePages();
  const before = existsSync(join(root, SUMS)) ? read(SUMS).split('\n') : [];
  mkdirSync(join(root, FOLDER), { recursive: true });
  const folder = mkdtempSync(join(tmpdir(), 'share-'));
  for (const [name, html] of Object.entries(pages)) {
    if (!process.argv.includes('--all') && existsSync(join(root, fileOf(name))) && before.includes(sumOf(name, html))) continue;
    const file = join(folder, `${name}.html`);
    writeFileSync(file, html.replace('<style>', `<base href="${pathToFileURL(join(root, 'public/'))}"><style>`));
    chrome(pathToFileURL(file).href, '--hide-scrollbars', '--force-device-scale-factor=1', `--window-size=${WIDTH},${HEIGHT}`, `--screenshot=${join(root, fileOf(name))}`);
    console.log(fileOf(name));
  }
  rmSync(folder, { recursive: true });
  writeFileSync(join(root, SUMS), `${Object.entries(pages).map(([name, html]) => sumOf(name, html)).join('\n')}\n`);
}
