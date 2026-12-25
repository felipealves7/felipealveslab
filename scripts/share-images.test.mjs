// The picture a shared link shows, one for every piece and one for the home page (scripts/share-images.mjs). Drawing
// them needs a browser, so this checks the files instead: each one was made from the title, the drawing and the data the
// site has now, has the size it says, and is the one its page names.
// Run: node --test scripts/share-images.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { FOLDER, SUMS, WIDTH, HEIGHT, fileOf, sharePages, sumOf } from './share-images.mjs';
import { RECORDS } from '../src/data/records.ts';

const url = (p) => new URL(`../${p}`, import.meta.url);
const read = (p) => readFileSync(url(p), 'utf8');
const pages = sharePages();
const names = Object.keys(pages);

test('every picture was made from the title, the drawing and the data the site has now', () => {
  const sums = read(SUMS).trim().split('\n');
  for (const name of names) {
    assert.ok(existsSync(url(fileOf(name))), `${fileOf(name)} is missing: run node scripts/share-images.mjs`);
    assert.ok(sums.includes(sumOf(name, pages[name])), `${fileOf(name)} is out of date: run node scripts/share-images.mjs`);
  }
  assert.equal(sums.length, names.length, 'and no line is left over');
  assert.deepEqual(readdirSync(url(FOLDER)).sort(), names.map((n) => `${n}.png`).sort(), 'nor a file');
});

test('each is a PNG of 1200 by 630, light enough to load in a chat', () => {
  assert.deepEqual([WIDTH, HEIGHT], [1200, 630]);
  for (const name of names) {
    const file = readFileSync(url(fileOf(name)));
    assert.equal(file.subarray(1, 4).toString(), 'PNG', name);
    assert.deepEqual([file.readUInt32BE(16), file.readUInt32BE(20)], [WIDTH, HEIGHT], name);
    assert.ok(file.length <= 300 * 1024, `${name}: ${Math.round(file.length / 1024)} KB`);
  }
});

test('every page names its picture, and says how large it is', () => {
  const base = read('src/layouts/Base.astro');
  assert.match(base, /share = 'home'/, 'a page with no picture of its own shows the home page’s');
  assert.ok(base.includes('file: `share/${share}.png`, width: 1200, height: 630'), 'its own size');
  for (const property of ['og:url', 'og:image', 'og:image:width', 'og:image:height', 'og:image:alt', 'og:title', 'og:description']) assert.ok(base.includes(`property="${property}"`), property);
  assert.match(read('src/layouts/CaseLayout.astro'), /share=\{slug\}/);
  assert.match(read('src/pages/lab/[slug].astro'), /share=\{entry\.id\}/);
  for (const r of RECORDS) {
    assert.ok(names.includes(r.slug), r.slug);
    const page = read(`src/pages${r.href}.astro`);
    assert.ok(page.includes(r.world === 'work' ? `slug="${r.slug}"` : `share="${r.slug}"`), `${r.href} names its picture`);
  }
  for (const f of readdirSync(url('src/content/lab')).filter((x) => /^[^_].*\.md$/.test(x))) assert.ok(names.includes(f.slice(0, -3)), f);
  // The pages about me show my portrait.
  for (const p of ['about', 'behind-the-scenes']) assert.match(read(`src/pages/${p}.astro`), /share="portrait"/, p);
  assert.ok(existsSync(url('public/assets/felipe.jpg')));
});
