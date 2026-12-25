// The Lab's short pages (front matter format: short, and sinalvo, which is built the same way): how a page's Markdown
// becomes its words, its open piece and its folds, that every one has its picture, its facts and its code, and the
// piece "Same question, two answers". What each picture says is in scripts/pictures.test.mjs, and the figures on each
// page in the page's own test.
// Run: node --test scripts/short-pages.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { formatOf, shortProblems } from './check-content.mjs';
import { frontMatter } from './front-matter.mjs';
import { readShort } from '../src/lib/lab/short.mjs';
import { pairsHtml } from '../src/lib/lab/pairs.mjs';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const pages = readdirSync(new URL('../src/content/lab/', import.meta.url)).filter((f) => f.endsWith('.md') && !f.startsWith('_') && formatOf(read(`src/content/lab/${f}`)) === 'short')
  .map((f) => ({ id: f.slice(0, -3), source: read(`src/content/lab/${f}`) })).map((p) => ({ ...p, ...frontMatter(p.source) }));
const route = read('src/pages/lab/[slug].astro');
const layout = read('src/components/ShortPage.astro');

test('every short page has its shape, a picture of its own, and the facts, skills and code beside its words', () => {
  assert.ok(pages.length >= 3);
  const from = route.indexOf('const PICTURES');
  const pictures = [...route.slice(from, route.indexOf('\n};', from)).matchAll(/^ {2}'([\w-]+)': \(\) => \w+\(\w+\),$/gm)].map((m) => m[1]);
  assert.deepEqual(pictures.sort(), pages.map((p) => p.id).sort(), 'one picture for each short page');
  for (const { id, source, data } of pages) {
    assert.deepEqual(shortProblems(source), [], id);
    assert.ok(data.facts.length >= 2 && data.facts.length <= 4 && data.facts.every((f) => f.length === 2), `${id}: two to four facts`);
    assert.ok(data.facts.some(([label, value]) => label === 'Cost' && /^US\$\d/.test(value)), `${id}: what it costs to run`);
    assert.ok(!data.facts.some(([label]) => ['Skills', 'Code'].includes(label)), `${id}: skills and code are fields of their own`);
    assert.ok(data.skills.split(', ').length >= 3, `${id}: the tools and methods used`);
    const code = data.code.replace('https://github.com/felipealves7/felipealveslab/tree/main/', '');
    assert.ok(existsSync(new URL(`../${code}/`, import.meta.url)), `${id}: ${code} is a folder of this repository`);
  }
});

test('the layout: what the work was, the title, the picture, the words beside the facts, the open piece, the folds, two ways on', () => {
  const parts = ['<p class="short-where">{subject}. On my own, {monthWords(date)}.</p>', '<h1 class="short-title">{headline(title)}</h1>', '<LeadPicture picture={picture} caption={caption} />', '<slot name="words" />', '<dl class="short-facts">', '<slot />', '<slot name="folds" />', '<WaysOn slug={slug} />'];
  parts.forEach((part, i) => assert.ok(layout.indexOf(part) > (i ? layout.indexOf(parts[i - 1]) : 0), `${part} is on the page, in this order`));
  assert.equal(layout.split('<h1').length, 2, 'one title');
  assert.doesNotMatch(layout, /<script/, 'the layout needs no script');
  // The open piece and the folds are the page's own Markdown, and each fold keeps its heading's address.
  assert.match(route, /\{short\.folds\.map\(\(fold\) => <Fold title=\{fold\.title\} id=\{fold\.id\}>/);
  assert.match(route, /<section class="short-piece" aria-labelledby=\{short\.open\.id\}>/);
  assert.match(read('src/pages/case-studies/sinalvo.astro'), /<ShortPage\s/);
});

test('readShort takes the page apart: words, the open piece, folds with plain titles', () => {
  const html = '<h2 id="what-i-found">What I found</h2>\n<p>One.</p>\n<p>Two.</p>\n<h3 id="try-it">Try it &#x26; see</h3>\n<div>piece</div>\n<h2 id="why">Isn&#39;t it &quot;odd&quot;?</h2>\n<p>No.</p>\n<h3 id="more">More</h3>\n<h2 id="how-i-know">How I know</h2>\n<p>So.</p>\n<h2 id="end">End</h2>\n';
  const page = readShort(html);
  assert.equal(page.words, '<p>One.</p>\n<p>Two.</p>');
  assert.deepEqual(page.open, { id: 'try-it', title: 'Try it & see', html: '<div>piece</div>' });
  assert.deepEqual(page.folds, [
    { id: 'why', title: 'Isn\'t it "odd"?', html: '<p>No.</p>\n<h3 id="more">More</h3>' },
    { id: 'how-i-know', title: 'How I know', html: '<p>So.</p>' },
    { id: 'end', title: 'End', html: '' },
  ]);
  assert.equal(readShort(html.replace(/<h3 id="try-it">[^]*?<\/div>\n/, '')).open, null, 'a page may have no open piece');
  assert.throws(() => readShort('<p>Loose words.</p><h2 id="a">A</h2>'), /What I found/);
  assert.throws(() => readShort(html.replace('<div>piece</div>', '<h3 id="b">B</h3>')), /one piece open at most/);
});

// ---------- Same question, two answers (/lab/ask-the-ledger) ----------
const pairs = JSON.parse(read('data/ask-benchmark/2026-12/pairs.json'));

test('the pairs: every practice question on public numbers, asked three times on each side, with the run’s own marks', () => {
  assert.equal(pairs.questions.length, 13);
  assert.equal(new Set(pairs.questions.map((q) => q.id)).size, 13);
  const right = (side) => pairs.questions.flatMap((q) => q[side].marks).filter(Boolean).length;
  for (const q of pairs.questions) for (const side of ['web', 'files']) assert.deepEqual([q[side].said.length, q[side].marks.length], [3, 3], `${q.id}: three answers, three marks`);
  assert.deepEqual([right('web'), right('files')], [6, 39]);
  const md = read('src/content/lab/ask-the-ledger.md');
  assert.ok(md.includes('These are 13 of the 20, word for word. The other seven stay sealed'));
  assert.ok(md.includes('B got 6 of its 39 practice public answers right.'));
  // The example the page opens on is the first question, as the web and the files answered it.
  const first = pairs.questions[0];
  assert.deepEqual([first.web.said, first.web.marks], [['3.49 points', '3.50 points', '3.50 points'], [false, false, false]]);
  assert.equal(first.right, 'the economy, by 1.39 points');
  assert.ok(md.includes('the AI said the economy, by 3.5 points. It said so three times out of three. The right answer is 1.4.'));
});

test('the pairs in the page: all of them, the first one open, and a line for readers without JavaScript', () => {
  const html = pairsHtml(pairs);
  assert.equal(html.split('<div class="pair"').length - 1, 13);
  assert.equal(html.split('<div class="pair" hidden>').length - 1, 12);
  assert.equal(html.split('class="pair-right"').length - 1, 45);
  assert.equal(html.split('class="pair-wrong"').length - 1, 33);
  assert.match(html, /<p class="pairs-step">The other 12 are in <code>data\/ask-benchmark\/2026-12\/pairs\.json<\/code>\.<\/p>/);
  assert.doesNotMatch(html, /undefined|NaN|\bnull\b/);
  // What the AI wrote is text on the page, never markup.
  const sly = { questions: [{ ...pairs.questions[0], question: '<img src=x>', web: { said: ['<b>1</b>'], marks: [false], words: '<script>' } }] };
  assert.match(pairsHtml(sly), /&lt;img src=x&gt;[^]*&lt;b&gt;1&lt;\/b&gt;[^]*&lt;script&gt;/);
  assert.doesNotMatch(pairsHtml(sly), /<img|<script/);
  assert.match(route, /'ask-the-ledger': \['ledger-demo', 'ledger-live', 'ledger-pairs'\],/);
});

test('the script steps through the questions, round and round, one at a time', () => {
  const element = () => ({ textContent: '', hidden: false, children: [], on: {}, setAttribute() {}, addEventListener(type, f) { this.on[type] = f; }, replaceChildren(...c) { this.children = c; } });
  const panels = Array.from({ length: 13 }, element), step = element();
  const box = { querySelector: () => step, querySelectorAll: () => panels };
  const run = (found) => vm.runInNewContext(read('public/js/ledger-pairs.js'), { document: { querySelector: () => found, createElement: element } });
  run(box);
  const [count, previous, next] = step.children;
  const open = () => { const at = panels.map((p, i) => (p.hidden ? -1 : i)).filter((i) => i >= 0); assert.equal(at.length, 1); return at[0]; };
  assert.deepEqual([open(), count.textContent, previous.textContent, next.textContent], [0, 'Question 1 of 13', 'Previous', 'Next question']);
  next.on.click(); next.on.click();
  assert.deepEqual([open(), count.textContent], [2, 'Question 3 of 13']);
  for (let i = 0; i < 3; i += 1) previous.on.click();
  assert.deepEqual([open(), count.textContent], [12, 'Question 13 of 13']);
  next.on.click();
  assert.equal(open(), 0);
  assert.doesNotThrow(() => run(null), 'a page without the piece');
});
