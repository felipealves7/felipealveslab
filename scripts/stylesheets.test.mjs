// Every page loads tokens.css and base.css, then at most two stylesheets of its own; every stylesheet in
// public/css is loaded by a page; and no stylesheet keeps the colours or the variable names of the
// design before Two Worlds (olive, beige and the older names). Reads the sources; does not build the site.
// Run: node --test scripts/stylesheets.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, basename } from 'node:path';
import { fileURLToPath } from 'node:url';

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
  assert.match(base, /<link rel="stylesheet" href="\/css\/tokens\.css" \/>\n\s*<link rel="stylesheet" href="\/css\/base\.css" \/>\n\s*\{css\.map\(\(name\) => <link rel="stylesheet" href=\{`\/css\/\$\{name\}\.css`\} \/>\)\}/);
  assert.equal((base.match(/rel="stylesheet"/g) ?? []).length, 3);
  assert.doesNotMatch(base, /'styles'|legacy|identity/, 'no alias for the old stylesheets');
  assert.doesNotMatch(base, /noise/, 'no grain overlay');
  assert.match(base, /<meta name="theme-color" content="#191919" \/>/, 'the browser bar takes the ink token');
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

test('tokens.css keeps only the tokens: no older names for the typefaces', () => {
  const tokens = read('public/css/tokens.css');
  assert.doesNotMatch(tokens, /--(?:serif|sans|mono)\s*:/);
  assert.match(tokens, /--font-sans:/);
  assert.match(tokens, /--font-mono:/);
});
