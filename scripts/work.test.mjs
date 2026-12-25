// The Work cases: every case is a short page on one layout (a sentence on what it was, a title, a picture, a few
// sentences and the facts, the rest folded, and two ways on), the old addresses lead somewhere, and the stylesheet keeps
// to the design's tokens. They read the sources; they do not build the site.
// Run: node --test scripts/work.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { RECORDS } from '../src/data/records.ts';
import { TIMELINE } from '../src/data/profile.ts';
import { SITE_PAGES } from '../src/lib/site-pages.mjs';
import { openingProblems } from './check-content.mjs';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const works = RECORDS.filter((r) => r.world === 'work');
const layout = read('src/layouts/CaseLayout.astro');
const css = read('public/css/work.css').replace(/\/\*[^]*?\*\//g, '');
const cases = works.map((r) => ({ r, source: read(`src/pages${r.href}.astro`) }));

test('every case has its page under /work, in the sitemap list, and the header’s Work is the list on the home page', () => {
  for (const r of works) {
    assert.match(r.href, new RegExp(`^/work/${r.slug}$`), `${r.slug}: Work cases live under /work`);
    assert.ok(SITE_PAGES.includes(r.href), `${r.href} is in the sitemap list`);
  }
  assert.match(read('src/components/SiteHeader.astro'), /<a href="\/#work" aria-current=\{world === 'work' \|\| world === 'lab' \? 'true' : undefined\}>Work<\/a>/, 'underlined on every piece’s page');
  assert.match(read('src/pages/index.astro'), /<div class="home-in" id="work">/, 'the list keeps the id that links to it use');
});

test('old addresses lead on: /work and /lab to the list on the home page, and the first cases from /case-studies to /work', () => {
  const redirects = read('public/_redirects').split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#')).map((l) => l.split(/\s+/));
  for (const old of ['/work', '/lab']) {
    assert.deepEqual(redirects.find((x) => x[0] === old), [old, '/#work', '301'], `${old} redirects to the list`);
    assert.ok(!existsSync(new URL(`../src/pages${old}/index.astro`, import.meta.url)) && !SITE_PAGES.includes(old), `no page is built at ${old}, so the redirect applies`);
  }
  // The cases published before /work existed keep their old addresses; cases added since never had one.
  for (const slug of ['aviation-platform', 'finance-forecasting', 'risk-analysis']) {
    const r = works.find((x) => x.slug === slug);
    const old = `/case-studies/${slug}`;
    assert.deepEqual(redirects.find((x) => x[0] === old), [old, r.href, '301'], `${old} redirects to ${r.href} with a 301`);
  }
  for (const r of works) {
    const old = `/case-studies/${r.slug}`;
    assert.ok(!existsSync(new URL(`../src/pages${old}.astro`, import.meta.url)), `no page is built at ${old}`);
  }
  // Nothing on the site still links to an old address.
  for (const file of ['src/pages/index.astro', 'src/pages/about.astro', 'src/pages/behind-the-scenes.astro', 'src/pages/lab/how-its-built.astro', 'src/pages/lab/[slug].astro', 'src/pages/404.astro']) {
    for (const r of works) assert.ok(!read(file).includes(`/case-studies/${r.slug}`), `${file} links ${r.href}`);
    assert.doesNotMatch(read(file), /href="\/(?:work|lab)"/, `${file} links the list itself`);
  }
});

test('every case page shares the layout: what the work was, its title and facts from its record, the note on the examples and two ways on', () => {
  // The work's professional name, the employer and the years stand above the title in one plain sentence, so the title is
  // free to be a story. A part of a larger case names the case and leads back to it.
  assert.ok(layout.includes('<p class="short-where">{card.subject}{hub && <Fragment>, part of the <a href={hub.href}>{hub.subject.toLowerCase()}</a></Fragment>}. At {card.organisation}, {whenWords(card.years)}.</p>'));
  assert.ok(layout.indexOf('class="short-where"') < layout.indexOf('<h1 class="short-title">{card.title}</h1>'));
  assert.match(layout, /world="work"/);
  // One short note under every case on its examples: what is synthetic, and what is real.
  const note = /<aside class="case-note" aria-label="About the examples">([^]*?)<\/aside>/.exec(layout)?.[1] ?? '';
  for (const phrase of ['About the examples.', 'are synthetic', 'shown in the open', 'My role, the results and the public figures are real.']) {
    assert.ok(note.includes(phrase), `the note says: ${phrase}`);
  }
  assert.ok(note.replace(/<[^>]+>/g, '').split(/\s+/).length <= 45, 'one or two short sentences');
  assert.ok(layout.indexOf('<slot />') < layout.indexOf('class="case-note"') && layout.indexOf('class="case-note"') < layout.indexOf('<WaysOn slug={slug} />'), 'after the case, before the ways on');
  assert.match(layout, /<dt>Role<\/dt><dd>\{card\.role\}<\/dd>/);
  assert.match(layout, /<dt>Result<\/dt><dd>\{figureText\(card\.result\)\}<\/dd>/);
  assert.match(layout, /<dt>Skills<\/dt><dd set:html=\{skills\} \/>/, 'the tools and methods really used');
  for (const { r, source } of cases) {
    assert.match(source, new RegExp(`<CaseLayout\\s+slug="${r.slug}"`), `${r.href} is built on CaseLayout`);
    assert.doesNotMatch(source, /class="case-nav"|Want to talk this through|href="\/#work"/, `${r.href} ends as every case does`);
    assert.doesNotMatch(source, /<Base\b/);
  }
});

test('every case is a short page: one picture under the title, a few plain sentences beside the facts, and the rest folded', () => {
  // The order of the page is the layout's, so no case can differ.
  const order = ['<p class="short-where">', '<h1 class="short-title">', '<LeadPicture picture={picture} caption={caption} />', '<slot name="words" />', '<dl class="short-facts">', '<slot />', '<slot name="folds" />', 'class="case-note"'].map((s) => layout.indexOf(s));
  assert.ok(order.every((at, i) => at > (order[i - 1] ?? -1)), `the parts come in order: ${order}`);
  for (const { r, source } of cases) {
    const body = source.replace(/^---[^]*?\n---\n/, '');
    // One picture, from its own file in src/lib/pictures/, and a caption that says what its data is.
    const picture = /import \{ (\w+) \} from '\.\.\/\.\.\/lib\/pictures\/(\w+)\.mjs';/.exec(source);
    assert.ok(picture, `${r.slug}: a picture from src/lib/pictures/`);
    assert.match(body, new RegExp(`\\n  picture=\\{${picture[1]}\\}\\n`), `${r.slug}: the layout gets it`);
    const caption = /\n  caption="([^"]+)"/.exec(body)?.[1] ?? '';
    if (r.slug === 'baggage-discovery') assert.match(caption, /^116 interviews, April to June 2023$/, 'the interviews are real, and counted');
    else assert.match(caption, /\bsynthetic\b/i, `${r.slug}: "${caption}" says the data is synthetic`);
    assert.match(body, /\n  skills="[^"]{10,120}"\n/, `${r.slug}: one line of tools and methods`);
    // The words under the picture read like an opening: short, plain, with a number and no jargon.
    const words = /<Fragment slot="words">([^]*?)<\/Fragment>/.exec(body)?.[1] ?? '';
    const paragraphs = [...words.matchAll(/<p>([^]*?)<\/p>/g)].map((m) => m[1].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim());
    assert.equal(paragraphs.length, 3, `${r.slug}: three paragraphs`);
    assert.deepEqual(openingProblems(paragraphs.join('\n')), [], r.slug);
    // Everything else waits in folds, each with its own id. Only a live Figma or FigJam artifact stays in sight.
    const folds = [...body.matchAll(/<Fold title="([^"]+)" id="([^"]+)">/g)];
    assert.ok(folds.length >= 4 && folds.length <= 6, `${r.slug}: ${folds.length} folds`);
    assert.equal(new Set(folds.map((f) => f[2])).size, folds.length, `${r.slug}: no id twice`);
    assert.equal((body.match(/<Fold\b/g) ?? []).length, (body.match(/<\/Fold>/g) ?? []).length);
    const between = body.slice(body.indexOf('</Fragment>') + '</Fragment>'.length, body.indexOf('<Fragment slot="folds">')).replace(/<[^>]+>/g, ' ').trim();
    if (!/<(?:LoaderScanPrototype|DiscoveryBoard) \/>/.test(body)) assert.equal(between, '', `${r.slug}: nothing between the words and the folds`);
  }
  assert.equal(new Set(cases.map(({ source }) => /lib\/pictures\/(\w+)\.mjs/.exec(source)[1])).size, cases.length, 'each case has its own picture');
  // A fold works with no script, a link to its id opens it, and it prints open.
  const fold = read('src/components/Fold.astro');
  assert.match(fold, /<details class="fold">\s*<summary><h2>\{title\}<\/h2><\/summary>\s*<div class="fold-text" id=\{id\}><slot \/><\/div>\s*<\/details>/);
  assert.match(read('public/css/base.css'), /@media print\{\.fold::details-content\{content-visibility:visible;block-size:auto\}/);
});

test('the baggage case states its first release and roadmap, cites the operation figure, and counts no features', () => {
  const page = cases.find((c) => c.r.slug === 'aviation-platform').source;
  // The scale is the airport's own count for the year the first release went live, and its source is on the page.
  assert.match(page, /\['Scale', '86\.75M bags through DXB in 2025 \(Dubai Airports\)'\]/);
  assert.match(page, /href="https:\/\/www\.mediaoffice\.ae\/en\/news\/2026\/february\/11-02\/dxb-sets-new-global"/);
  // The airline's on-time rate describes its whole operation, not this release, so the case does not state it.
  assert.doesNotMatch(page, /99\.9%|\['Operation'/);
  // It lists its parts after its live prototype, drawn as on the home page, and each part links back to it.
  assert.ok(layout.includes('.filter((p: Piece) => p.parent === slug);'));
  assert.match(layout, /<slot \/>\s*\{parts\.length > 0 && \(\s*<nav class="case-parts" aria-labelledby="case-parts-title">\s*<h2 id="case-parts-title">The stories inside it<\/h2>/);
  assert.ok(layout.includes('<li><Entry piece={p} picture={small[p.slug]} /></li>'));
  for (const text of [page, JSON.stringify(RECORDS), JSON.stringify(TIMELINE)]) {
    assert.doesNotMatch(text, /\b\d+\s+(?:product\s+)?features\b/, 'no count of features');
    assert.doesNotMatch(text, /\b(?:accuracy|accurate)\b[^.]*\b\d/i, 'no accuracy figure for the release');
  }
});

test('the timeline: newest first, and every case has its milestone', () => {
  const start = (years) => Number(years.slice(0, 4));
  for (let i = 1; i < TIMELINE.length; i += 1) assert.ok(start(TIMELINE[i - 1].years) >= start(TIMELINE[i].years), `${TIMELINE[i].years} is not newer than ${TIMELINE[i - 1].years}`);
  for (const m of TIMELINE) {
    assert.match(m.years, /^\d{4}(?:–(?:\d{2}|now))?$/, `${m.years}: "2016", "2017–19" or "2026–now"`);
    assert.ok(m.title.length > 10 && m.detail.length > 10, `${m.years}: a title and a detail`);
    if (m.case) assert.ok(works.some((r) => r.slug === m.case), `${m.years}: ${m.case} is a Work case`);
  }
  for (const r of works) assert.ok(TIMELINE.some((m) => m.case === r.slug), `${r.slug} has its milestone`);
  const baggage = TIMELINE.find((m) => m.case === 'aviation-platform');
  assert.equal(baggage.title, 'Took a baggage-system rebuild from discovery to first release.');
  assert.equal(baggage.detail, 'Discovery, a five-year roadmap, then the product work with engineers, designers and architects.');
  assert.doesNotMatch(JSON.stringify(TIMELINE), /e-?invoic/i, 'eInvoicing stays unpublished');
});

test('the Work stylesheets keep to the tokens: grey frames, and no colour of their own but the prototype’s', () => {
  for (const file of ['public/css/work.css', 'public/css/case-prototype.css']) {
    // Colours come from tokens.css; the only others are the decorative rule inside frames and the prototype's own screens.
    const hexes = [...new Set((read(file).match(/#[0-9a-f]{6}\b/gi) ?? []).map((h) => h.toLowerCase()))].sort();
    assert.deepEqual(hexes, file.endsWith('work.css') ? ['#c9ccca'] : ['#00662c', '#b0101a'], `${file}: colours`);
  }
  assert.match(css, /\.work-frame\{margin:0;padding:20px;background:var\(--color-work-grey\)/);
  assert.match(css, /\.work-frame figcaption\{[^}]*color:var\(--color-frame-text\)/);
});
