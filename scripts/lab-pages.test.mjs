// What the Lab pages share, whatever their layout: the line of facts above a title, the title in its two parts, the
// Lab notes, the day each page went live, their styles, and the two ways on at the end. They read the sources; they do
// not build the site. Run: node --test scripts/lab-pages.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { siteCards, pieceOf } from '../src/lib/records.mjs';
import { metaText, splitTitle, firstSentence, pullNumber, dayLabel } from '../src/lib/lab/facts.mjs';
import { frontMatter } from './front-matter.mjs';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

// The Lab pages as the content collection gives them to a page: { id, data }.
const ids = readdirSync(new URL('../src/content/lab/', import.meta.url)).filter((f) => f.endsWith('.md') && !f.startsWith('_')).map((f) => f.replace(/\.md$/, ''));
const entries = ids.map((id) => ({ id, data: frontMatter(read(`src/content/lab/${id}.md`)).data }));
const cards = siteCards(entries);
const lab = cards.filter((c) => ids.includes(c.slug));
const page = read('src/pages/lab/[slug].astro');
const venture = read('src/pages/case-studies/sinalvo.astro');

test('the line of facts above a title: kind, field, month, then what is out of the ordinary', () => {
  const card = (over) => ({ kind: 'Research', field: 'Roads', date: 'Nov 2026', status: 'Live', series: null, synthetic: false, ...over });
  assert.equal(metaText(card()), 'Research · Roads · Nov 2026', 'a live piece needs no word for it');
  assert.equal(metaText(card({ series: 'The Human Variable' })), 'Research · Roads · Nov 2026 · The Human Variable');
  assert.equal(metaText(card({ status: 'Building' })), 'Research · Roads · Nov 2026 · Building');
  assert.equal(metaText(card({ kind: 'Experiment', field: 'Finance', synthetic: true })), 'Experiment · Finance · Nov 2026 · Synthetic data', 'synthetic data is always named');
  for (const c of lab) assert.match(metaText(c), new RegExp(`^${c.kind} · ${c.field} · ${c.date}`), c.slug);
});

test('titles: a "Name: question?" title shows its name above the question; any other stays whole', () => {
  assert.deepEqual(splitTitle('The lost hour: does the spring clock change cost lives on the road?'), { name: 'The lost hour', headline: 'Does the spring clock change cost lives on the road?' });
  assert.deepEqual(splitTitle('Flight reliability: what an average delay hides'), { name: null, headline: 'Flight reliability: what an average delay hides' });
  assert.equal(splitTitle('A question? And its answer').name, null);
  for (const c of lab) {
    const { name, headline } = splitTitle(c.title);
    assert.equal(name ? `${name}: ${headline[0].toLowerCase()}${headline.slice(1)}` : headline, c.title, `${c.slug}: the headline is the title's own words`);
  }
});

test('Lab notes: the type, the data and its licence, the first sentence of the running cost and the pull request', () => {
  assert.equal(firstSentence('US$0 a month. The page reads saved files.'), 'US$0 a month');
  assert.equal(firstSentence('US$0 to start (10,000 neurons a day, read on 2026-10-29). Measured later.'), 'US$0 to start (10,000 neurons a day, read on 2026-10-29)');
  assert.equal(firstSentence('One sentence only.'), 'One sentence only');
  for (const { id, data } of entries) {
    const cost = firstSentence(data.runningCost);
    assert.ok(data.runningCost.startsWith(cost) && cost.length >= 10, `${id}: the running cost's first sentence`);
    assert.match(cost, /^US\$\d/, `${id}: the cost opens with its figure`);
    assert.match(read(`src/content/lab/${id}.md`), data.format === 'story' ? /^<summary>How it was built<\/summary>$/m : /^## How it was built$/m, `${id}: the full cost stays in How it was built`);
    assert.ok(pullNumber(data.builtBy) > 0, id);
  }
  assert.throws(() => pullNumber('https://example.com/pull/1'), /Not a pull request/);
  assert.equal(dayLabel('2026-10-29T08:15:50.497Z'), '29 Oct 2026');
  assert.equal(dayLabel(new Date('2026-11-17T00:00:00Z')), '17 Nov 2026');
  assert.throws(() => dayLabel('soon'), /Not a date/);
  assert.match(page, /\['Data', `\$\{d\.synthetic \? 'Synthetic' : 'Public'\}, as recorded \$\{dayLabel\(d\.dataFreshness\)\}`\]/);
  assert.match(page, /\['Licence', d\.dataLicence\]/);
  assert.match(page, /\{ label: 'Cost', value: firstSentence\(d\.runningCost\) \}/);
  assert.match(page, /\{ label: 'Built in', value: `Pull request #\$\{pullNumber\(d\.builtBy\)\}`, href: d\.builtBy \}/);
  // The flight page keeps the facts its result pieces listed, in Lab notes only.
  assert.match(page, /\['Flights', flights \? `\$\{fmtInt\(flights\.flights\)\} scheduled, \$\{flights\.from\} to \$\{flights\.to\}` : ''\]/);
  assert.match(page, /\['Limit', 'It shows what changed, not why\. No airport or airline is blamed'\]/);
  assert.doesNotMatch(read('src/components/AviationHero.astro'), /<h1>|class="eyebrow"|class="av-facts"/, 'the Lab header has the title, Lab notes the facts');
  const notes = read('src/components/LabNotes.astro');
  assert.match(notes, /<aside class="lab-notes" aria-labelledby="lab-notes-title">/);
  assert.match(notes, /<div><dt>\{r\.label\}<\/dt><dd>/);
});

test('every page says the day it went live, which is a day that has been', () => {
  assert.ok(entries.length > 0);
  for (const { id, data } of entries) {
    assert.match(String(data.published instanceof Date ? data.published.toISOString().slice(0, 10) : data.published ?? ''), /^\d{4}-\d{2}-\d{2}$/, `${id} needs published: YYYY-MM-DD (the day the page first went live)`);
    assert.ok(new Date(data.published) <= new Date(), `${id}: published ${data.published} is in the future`);
  }
  assert.match(read('src/content/lab/_template.md'), /^published: \d{4}-\d{2}-\d{2}/m, 'the template carries the field');
});

test('every page ends with two ways on, once, whatever its layout', () => {
  for (const [name, source, slug] of [['a page with the Lab header', page, 'entry.id'], ['StoryPage', read('src/components/StoryPage.astro'), 'slug'], ['ShortPage', read('src/components/ShortPage.astro'), 'slug']]) {
    assert.equal(source.split(`<WaysOn slug={${slug}} />`).length, 2, `${name} ends with WaysOn, once`);
    assert.doesNotMatch(source, /<LabEnd|<NextPiece/, `${name} keeps no ending of its own`);
  }
  assert.match(venture, /<ShortPage\n {2}slug="sinalvo"/);
  const ways = read('src/components/WaysOn.astro');
  assert.match(ways, /<nav class="onward" aria-label="Read next">/);
  assert.match(ways, /waysOn\(Astro\.props\.slug, siteCards\(await getCollection\('lab'\)\)\)/);
});

test('the pages share the Lab’s styles and take the rest from the page frame', () => {
  assert.match(page, /const css = \['lab', /);
  for (const source of [page, venture]) {
    assert.doesNotMatch(source, /'styles'|'responsive'|'enhancements'|'site-fixes'|'illustrations'/);
    assert.doesNotMatch(source, /\bscript="script"/);
    assert.match(source, /world="lab"/);
  }
});

test('the venture: one short page like the others, with its facts', () => {
  const card = pieceOf('sinalvo', cards);
  assert.equal(card.role, 'Product lead, directing AI agents');
  assert.match(venture, /\{ label: 'Role', value: card\.role \}/);
  for (const [label, value] of [['Data', '360,217 public notices and 3 public finance sources'], ['Effort', 'About 20 hours in one week, no money spent'], ['Outcome', 'Stopped before build']]) {
    assert.ok(venture.includes(`{ label: '${label}', value: '${value}' }`), `${label}: ${value}`);
  }
  assert.match(venture, /\{ label: 'Skills', value: '[^']{40,140}' \}/);
  assert.match(venture, /css=\{\['lab', 'case-charts'\]\}/);
  assert.match(venture, /bodyClass="lab-page lab-piece lab-venture"/);
  assert.doesNotMatch(venture, /<LabHeader|class="case-hero|class="case-facts/);
});

test('lab.css: the check states point at the tokens, and nothing changes outside the Lab’s pages', () => {
  const css = read('public/css/lab.css').replace(/\/\*[^]*?\*\//g, '');
  for (const name of ['pass', 'pass-bg', 'warn', 'warn-bg', 'fail', 'fail-bg', 'code-bg', 'code-ink']) {
    assert.match(css, new RegExp(`\\.lab-page\\{[^}]*--${name}:var\\(--color-[a-z-]+\\)`), `--${name} points at a token on Lab pages`);
  }
  for (const name of ['ink', 'soft', 'paper', 'paper2', 'cream', 'line', 'olive', 'olive2', 'serif', 'sans', 'mono']) {
    assert.doesNotMatch(css, new RegExp(`--${name}[:)]`), `no variable called --${name}`);
  }
  assert.doesNotMatch(css, /:root/, 'the Lab’s colours change on Lab pages only');
});
