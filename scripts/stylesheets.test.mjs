// Every page loads tokens.css and base.css, then at most two stylesheets of its own; every stylesheet in public/css is
// loaded by a page, and asked for with a mark of its content; one typeface and one scale of sizes for the whole site;
// and no stylesheet keeps the colours or the variable names of an earlier design. Reads the sources; does not build the
// site.
// Run: node --test scripts/stylesheets.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { versioned } from '../src/lib/versioned.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = (p) => readFileSync(join(root, p), 'utf8');
const walk = (dir) => readdirSync(join(root, dir)).flatMap((n) => {
  const p = `${dir}/${n}`;
  return statSync(join(root, p)).isDirectory() ? walk(p) : [p];
});
const names = (list) => [...list.matchAll(/'([^']+)'/g)].map((m) => m[1]);
const sheets = readdirSync(join(root, 'public/css')).filter((f) => f.endsWith('.css')).map((f) => f.replace(/\.css$/, ''));
const pages = walk('src/pages').filter((p) => p.endsWith('.astro') && !basename(p).startsWith('_'));
const slug = read('src/pages/lab/[slug].astro');
const pageCss = Object.values(Object.fromEntries([...(slug.match(/const PAGE_CSS[^=]*=\s*\{([^}]*)\}/)?.[1] ?? '').matchAll(/'([^']+)':\s*'([^']+)'/g)].map((m) => [m[1], m[2]])));

/** The stylesheets a page names after tokens.css and base.css, at most (a Lab page: lab.css and its own). */
function ownSheets(path) {
  const text = read(path);
  const list = text.match(/css=\{\[([^\]]*)\]\}/)?.[1];
  if (/<CaseLayout\b/.test(text)) return ['work', ...(list ? names(list) : [])];
  if (path.endsWith('[slug].astro')) return ['lab', pageCss[0]];
  assert.ok(list !== undefined, `${path} names its stylesheets`);
  return names(list);
}

test('the page frame loads tokens.css and base.css on every page, then the page’s own, and nothing else', () => {
  const base = read('src/layouts/Base.astro');
  assert.ok(base.includes("{['tokens', 'base', ...css].map((name) => <link rel=\"stylesheet\" href={versioned(`/css/${name}.css`)} />)}"));
  assert.equal((base.match(/rel="stylesheet"/g) ?? []).length, 1);
  assert.doesNotMatch(base, /'styles'|legacy|identity/, 'no alias for the old stylesheets');
  assert.doesNotMatch(base, /noise/, 'no grain overlay');
  assert.equal(/<meta name="theme-color" content="(#[0-9A-F]{6})" \/>/.exec(base)[1], /--color-paper: (#[0-9A-F]{6});/.exec(read('public/css/tokens.css'))[1], 'the browser’s bar takes the paper');
  assert.match(read('src/layouts/CaseLayout.astro'), /css=\{\['work', \.\.\.css\]\}/);
  assert.match(slug, /const css = \['lab', \.\.\.\(PAGE_CSS\[entry\.id\] \? \[PAGE_CSS\[entry\.id\]\] : \[\]\)\];/);
});

test('every page loads three or four stylesheets at most: tokens, base and up to two of its own', () => {
  assert.ok(pages.length >= 12);
  for (const page of pages) {
    const own = ownSheets(page);
    assert.ok(own.length <= 2, `${page} loads ${2 + own.length} stylesheets: tokens, base, ${own.join(', ')}`);
    for (const name of own) assert.ok(sheets.includes(name), `${page}: public/css/${name}.css exists`);
  }
});

test('every stylesheet in public/css is loaded by a page', () => {
  const loaded = new Set(['tokens', 'base', ...pages.flatMap(ownSheets), ...pageCss]);
  for (const name of sheets) assert.ok(loaded.has(name), `public/css/${name}.css is loaded by no page`);
});

test('every stylesheet and script is asked for with a mark of its content, so a browser never pairs a page with an older file', () => {
  const [path, mark] = versioned('/css/base.css').split('?v=');
  assert.equal(path, '/css/base.css');
  assert.match(mark, /^[0-9a-f]{8}$/);
  assert.notEqual(versioned('/css/tokens.css').split('?v=')[1], mark, 'the mark follows the content');
  assert.throws(() => versioned('/css/no-such.css'), /ENOENT/, 'a file that is not there stops the build');
  for (const file of walk('src').filter((p) => p.endsWith('.astro'))) {
    assert.doesNotMatch(read(file), /(?:href|src)=(?:"|\{`)\/(?:css|js)\//, `${file}: use versioned()`);
  }
  const headers = read('public/_headers');
  for (const folder of ['css', 'js']) assert.match(headers, new RegExp(`^/${folder}/\\*\\n  Cache-Control: public, max-age=604800$`, 'm'));
});

test('one typeface on every page, in two weights, and the code of a page in the reader’s own monospace', () => {
  const tokens = read('public/css/tokens.css');
  const base = read('public/css/base.css');
  assert.match(tokens, /--font-sans: "B612", "B612 fallback", /);
  const faces = [...base.matchAll(/@font-face\{([^}]+)\}/g)].map((m) => m[1]);
  assert.deepEqual(faces.filter((f) => /url\(/.test(f)).map((f) => /url\("?([^")]+)"?\)/.exec(f)[1]), ['/fonts/b612-latin-400-normal.woff2', '/fonts/b612-latin-700-normal.woff2']);
  const head = read('src/layouts/Base.astro');
  for (const weight of [400, 700]) assert.ok(head.includes(`<link rel="preload" href="/fonts/b612-latin-${weight}-normal.woff2" as="font"`), `${weight} is on its way before the stylesheet asks for it`);
  assert.ok(existsSync(join(root, 'public/fonts/LICENSE-b612.txt')));
  for (const name of sheets) {
    const css = read(`public/css/${name}.css`).replace(/\/\*[^]*?\*\//g, '').replace(/@font-face\{[^}]+\}/g, '');
    for (const [, family] of css.matchAll(/font-family:\s*([^;}]+?)\s*(?=[;}])/g)) assert.match(family, /^(?:var\(--font-(?:sans|code)\)|inherit)$/, `${name}.css: ${family}`);
    // The typeface has two weights: a browser would draw anything between them with the wrong one.
    for (const [, weight] of css.matchAll(/font-weight:\s*([^;}]+?)\s*(?=[;}])/g)) assert.match(weight, /^(?:400|700|inherit|normal|bold)$/, `${name}.css: ${weight}`);
  }
});

test('no stylesheet keeps the olive and beige of the old design, or its variable names', () => {
  const retiredNames = /var\(--(?:olive2?|paper2?|cream|soft|line|serif|sans|mono|ink)\)|(?<![\w-])--(?:olive2?|paper2?|cream|soft|line|serif|sans|mono|ink)\s*:/;
  // Olive, beige and sand, as hex values and as the channels of rgb() and rgba()
  const retiredColours = /#(?:69715a|4f5744|a9b09[56]|c4cbb0|b9c79a|8e917f|a0a98c|b8c19f|d3d8c7|f0eee8|e7e3d9|f8f6f0|e8e5da|d9c38f|1d1e1a|171714|181814)\b|\(\s*(?:105,\s*113,\s*90|79,\s*87,\s*68|248,\s*246,\s*240|240,\s*238,\s*232|232,\s*229,\s*218)\b/i;
  for (const name of sheets) {
    const css = read(`public/css/${name}.css`).replace(/\/\*[^]*?\*\//g, '');
    assert.doesNotMatch(css, retiredNames, `${name}.css: no retired variable names`);
    assert.doesNotMatch(css, retiredColours, `${name}.css: no olive or beige`);
  }
  for (const file of [...walk('src'), ...walk('public/js')].filter((p) => /\.(astro|mjs|ts|js)$/.test(p))) {
    const text = read(file);
    assert.doesNotMatch(text, retiredNames, `${relative('.', file)}: no retired variable names`);
  }
});

test('tokens.css keeps only the tokens in use', () => {
  const tokens = read('public/css/tokens.css');
  const everywhere = [...sheets.map((name) => read(`public/css/${name}.css`)), ...walk('src').filter((p) => /\.(astro|mjs|js|ts)$/.test(p)).map(read), ...walk('public/js').map(read)].join('\n');
  const names = new Set([...tokens.matchAll(/^\s*(--[a-z-]+):/gm)].map((m) => m[1]));
  assert.ok(names.size >= 20);
  for (const name of names) assert.ok(everywhere.includes(`var(${name})`), `${name} is used`);
});

test('no text is set under 12 px, on any page', () => {
  for (const f of readdirSync(new URL('../public/css/', import.meta.url)).filter((x) => x.endsWith('.css'))) {
    const css = read(`public/css/${f}`).replace(/\/\*[^]*?\*\//g, '');
    for (const [, size] of css.matchAll(/font(?:-size)?:\s*(?:\d{3} )?(\d+(?:\.\d+)?)px/g)) assert.ok(Number(size) >= 12, `${f}: ${size}px`);
  }
  // The charts are drawn at their own size, with words of 12 px too (charts/theme.py).
  assert.match(read('charts/theme.py'), /^SIZE = 12$/m);
});

test('text is ink or the one quieter colour, never see-through ink, so it always stands out from the paper', () => {
  for (const f of readdirSync(new URL('../public/css/', import.meta.url)).filter((x) => x.endsWith('.css'))) {
    const css = read(`public/css/${f}`).replace(/\/\*[^]*?\*\//g, '');
    assert.doesNotMatch(css, /[;{]color:rgba\(26,26,23/, f);
  }
});
