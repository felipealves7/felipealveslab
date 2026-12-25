// The Work pages: /work and the case pages. The index is built from the records and the timeline,
// the header's Work link goes to it, every case is a short page on one layout (a picture, a few sentences and the
// facts, the rest folded), and the Work stylesheet keeps to the design's tokens: Inter only, grey frames, no retired
// colours. They read the sources; they do not build the site.
// Run: node --test scripts/work.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { RECORDS } from '../src/data/records.ts';
import { CAREER, TIMELINE, otherMilestones } from '../src/data/profile.ts';
import { SITE_PAGES } from '../src/lib/site-pages.mjs';
import { openingProblems } from './check-content.mjs';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const works = RECORDS.filter((r) => r.world === 'work');
const index = read('src/pages/work/index.astro');
const row = read('src/components/WorkRow.astro');
const layout = read('src/layouts/CaseLayout.astro');
const css = read('public/css/work.css').replace(/\/\*[^]*?\*\//g, '');
const cases = works.map((r) => ({ r, source: read(`src/pages${r.href}.astro`) }));

test('/work is a page, in the sitemap list, and the header’s Work link goes to it', () => {
  assert.ok(existsSync(new URL('../src/pages/work/index.astro', import.meta.url)));
  assert.ok(SITE_PAGES.includes('/work'));
  for (const r of works) {
    assert.match(r.href, new RegExp(`^/work/${r.slug}$`), `${r.slug}: Work cases live under /work`);
    assert.ok(SITE_PAGES.includes(r.href), `${r.href} is in the sitemap list`);
  }
  const nav = read('src/components/SiteHeader.astro');
  assert.match(nav, /<a href="\/work" aria-current=\{current\('work', '\/work'\)\}>Work<\/a>/);
  assert.match(nav, /<a href="\/about" aria-current=\{current\('about', '\/about'\)\}>About<\/a>/, 'About goes to /about');
  // Old links to the home page's work section still land: the section keeps its id.
  assert.match(read('src/pages/index.astro'), /id="work"/);
});

test('the cases’ old addresses under /case-studies move permanently to /work', () => {
  const redirects = read('public/_redirects').split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#')).map((l) => l.split(/\s+/));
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
  for (const file of ['src/pages/index.astro', 'src/pages/about.astro', 'src/pages/behind-the-scenes.astro', 'src/pages/lab/index.astro', 'src/pages/lab/[slug].astro']) {
    for (const r of works) assert.ok(!read(file).includes(`/case-studies/${r.slug}`), `${file} links ${r.href}`);
  }
});

test('the Work index is built from the records: one row per case, the count in words, no case typed by hand', () => {
  assert.match(index, /workCards\(cards\)/);
  assert.match(index, /const cards = siteCards\(await getCollection\('lab'\)\);/);
  // Grouped by employer, newest first: each group names the employer, its years on the career strip and its count.
  assert.match(index, /workGroups\(cards\)\.map\(/);
  assert.match(index, /const stage = CAREER\.find\(\(s\) => s\.employer === g\.employer\);/);
  assert.match(index, /years: stageYears\(stage\), count: countPhrase\(g\.cases\.length, 'case'\)/);
  assert.match(index, /<section class="work-group" aria-labelledby=\{g\.id\}>/);
  assert.match(index, /<h2 id=\{g\.id\}>\{g\.employer\}<\/h2>\s*<p>\{g\.years\} · \{g\.count\}<\/p>/);
  // One row per case; a part names its hub.
  assert.match(index, /\{g\.cases\.map\(\(c\) => <WorkRow card=\{c\} partOf=\{partOf\(c\)\} \/>\)\}/);
  assert.match(index, /hubOf\(c, cards\)\?\.subject \?\? null/);
  for (const stage of CAREER) assert.ok(stage.employer, `${stage.place}: the career stage names its employer`);
  for (const r of works) {
    const employer = r.organisation.split(', ')[0];
    assert.ok(CAREER.some((s) => s.employer === employer), `${r.slug}: ${employer} has a career stage, so its group has years`);
  }
  assert.match(index, /\$\{countPhrase\(cases\.length, 'case'\)\} from ten years at Emirates Group, dnata and CCEE\./);
  for (const r of works) assert.ok(!index.includes(r.title), `${r.slug}: the title comes from the record, not the page`);
  assert.match(index, /css=\{\['work'\]\}/, 'Work loads tokens, base and work.css only');
  assert.doesNotMatch(index, /\bscript="/, 'and no script');
  assert.match(index, /<a href="\/about">The full timeline is on About<\/a>/);
  assert.match(index, /<a href="\/cv\/felipe-alves-cv\.pdf" download>CV \(PDF\)<\/a>/);
});

test('a Work row shows the same facts in the same places for every case', () => {
  // Role (or my part) and years; then title, summary and result; then the frame and its line. The employer
  // heads the row's group, so the row does not repeat it.
  for (const s of ["['My part', row.part]", "['Role', card.role]", "['Years', card.years]"]) {
    assert.ok(row.includes(s), `the row shows ${s}`);
  }
  assert.ok(!row.includes("['Organisation', card.organisation]"), 'the group heading names the employer');
  assert.match(row, /<h3><a href=\{card\.href\}>\{card\.title\}<\/a><\/h3>/);
  assert.match(row, /<p class="work-row-subject">\{card\.subject\}\{partOf && <span> · part of: \{partOf\}<\/span>\}<\/p>/, 'the work’s name, and a part names its hub');
  assert.match(row, /<figure class="work-frame work-row-art">/);
  assert.match(row, /<figcaption>\{artifact\.label\}<\/figcaption>/);
  assert.match(row, /loading="lazy"/);
  assert.match(row, /Read the case<span class="visually-hidden">: \{card\.title\}<\/span>/, 'each link names its case for screen readers');
});

test('every case page shares the layout: the way back to Work, the title and facts from its record, the Lab in its field and the next case', () => {
  assert.match(layout, /<a href="\/work"><span aria-hidden="true">← <\/span>Work<\/a>/);
  // The work's professional name, the employer and the years stand above the title, so the title is free to be a story.
  assert.match(layout, /<p class="short-where"><b>\{card\.subject\}<\/b>&nbsp;· \{employer\}&nbsp;· <span class="short-years">\{card\.years\}<\/span><\/p>\s*<h1 class="short-title">\{sentence\(card\.title\)\}<\/h1>/);
  assert.match(layout, /From the Lab, also on \{card\.field\.toLowerCase\(\)\}/);
  assert.match(layout, /relatedLabs\(slug, cards\)/);
  assert.match(layout, /Next case: \{next\.title\}/);
  assert.match(layout, /world="work"/);
  // One short note under every case on its examples: what is synthetic, and what is real.
  const note = /<aside class="case-note" aria-label="About the examples">([^]*?)<\/aside>/.exec(layout)?.[1] ?? '';
  for (const phrase of ['About the examples.', 'are synthetic', 'shown in the open', 'My role, the results and the public figures are real.']) {
    assert.ok(note.includes(phrase), `the note says: ${phrase}`);
  }
  assert.ok(note.replace(/<[^>]+>/g, '').split(/\s+/).length <= 45, 'one or two short sentences');
  assert.ok(layout.indexOf('<slot />') < layout.indexOf('class="case-note"') && layout.indexOf('class="case-note"') < layout.indexOf('class="case-end"'), 'after the case, before the links out');
  assert.match(layout, /<dt>Role<\/dt><dd>\{card\.role\}<\/dd>/);
  assert.match(layout, /<dt>Result<\/dt><dd>\{figureText\(card\.result\)\}<\/dd>/);
  assert.match(layout, /<dt>Skills<\/dt><dd set:html=\{skills\} \/>/, 'the tools and methods really used');
  for (const { r, source } of cases) {
    assert.match(source, new RegExp(`<CaseLayout\\s+slug="${r.slug}"`), `${r.href} is built on CaseLayout`);
    assert.doesNotMatch(source, /class="case-nav"|Want to talk this through|href="\/#work"/, `${r.href} ends with the Lab and the next case`);
    assert.doesNotMatch(source, /<Base\b/);
  }
});

test('every case is a short page: one picture under the title, a few plain sentences beside the facts, and the rest folded', () => {
  // The order of the page is the layout's, so no case can differ.
  const order = ['<h1 class="short-title">', '<LeadPicture picture={picture} caption={caption} />', '<slot name="words" />', '<dl class="short-facts">', '<slot />', '<slot name="folds" />', 'class="case-note"'].map((s) => layout.indexOf(s));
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
  // It lists its parts after its live prototype, and each part links back to it.
  assert.match(layout, /partsOf\(slug, cards\)/);
  assert.match(layout, /<slot \/>\s*\{parts\.length > 0 && \(\s*<nav class="case-parts" aria-labelledby="case-parts-title">\s*<h2 id="case-parts-title">The stories inside it<\/h2>/);
  assert.match(layout, /<a href=\{hub\.href\}>\{hub\.subject\}<\/a>/);
  for (const text of [page, index, JSON.stringify(RECORDS), JSON.stringify(TIMELINE)]) {
    assert.doesNotMatch(text, /\b\d+\s+(?:product\s+)?features\b/, 'no count of features');
    assert.doesNotMatch(text, /\b(?:accuracy|accurate)\b[^.]*\b\d/i, 'no accuracy figure for the release');
  }
});

test('the timeline: newest first, its cases exist, and Work’s other milestones are the ones the page shows no other way', () => {
  const start = (years) => Number(years.slice(0, 4));
  for (let i = 1; i < TIMELINE.length; i += 1) assert.ok(start(TIMELINE[i - 1].years) >= start(TIMELINE[i].years), `${TIMELINE[i].years} is not newer than ${TIMELINE[i - 1].years}`);
  for (const m of TIMELINE) {
    assert.match(m.years, /^\d{4}(?:–(?:\d{2}|now))?$/, `${m.years}: "2016", "2017–19" or "2026–now"`);
    assert.ok(m.title.length > 10 && m.detail.length > 10, `${m.years}: a title and a detail`);
    if (m.case) assert.ok(works.some((r) => r.slug === m.case), `${m.years}: ${m.case} is a Work case`);
    // A milestone a case tells in full is not repeated under Other milestones.
    assert.ok(!(m.case && m.short), `${m.years}: a case's milestone has no short line`);
  }
  for (const r of works) assert.ok(TIMELINE.some((m) => m.case === r.slug), `${r.slug} has its milestone`);
  assert.deepEqual(otherMilestones().map((m) => m.years), ['2016', '2017–19', '2019', '2020', '2025']);
  const baggage = TIMELINE.find((m) => m.case === 'aviation-platform');
  assert.equal(baggage.title, 'Took a baggage-system rebuild from discovery to first release.');
  assert.equal(baggage.detail, 'Discovery, a five-year roadmap, then the product work with engineers, designers and architects.');
  assert.doesNotMatch(JSON.stringify(TIMELINE), /e-?invoic/i, 'eInvoicing stays unpublished');
});

test('the career strip runs oldest first, each stage as wide as its years, the last to now', () => {
  for (let i = 1; i < CAREER.length; i += 1) assert.ok(CAREER[i].from > CAREER[i - 1].from);
  assert.equal(CAREER[0].from, start(TIMELINE.at(-1).years), 'the strip starts where the timeline starts');
  assert.match(index, /`\$\{CAREER\[i \+ 1\]\.from - s\.from\}fr`/);
  assert.match(index, /`\$\{s\.from\}–now`/);
  function start(years) { return Number(years.slice(0, 4)); }
});

test('the Work stylesheet keeps to the tokens: Inter only, grey frames, nothing from the retired palette', () => {
  // The one use of the mono: the metadata on the Lab cards at the end of a case.
  const mono = [...css.matchAll(/([^{}]+)\{[^{}]*font-family:var\(--font-mono\)[^{}]*\}/g)].map((m) => m[1].trim());
  assert.deepEqual(mono, ['.case-lab-meta']);
  assert.match(css, /\.case code\{font-family:inherit/, 'code on a case page is set in Inter');
  for (const file of ['public/css/work.css', 'public/css/case-prototype.css']) {
    const text = read(file);
    assert.doesNotMatch(text, /var\(--(?:olive2?|paper2|cream|soft|line|serif|sans|mono|ink)\)/, `${file}: no retired variables`);
    // Colours come from tokens.css; the only others are the decorative rule inside frames and the prototype's own screens.
    const hexes = [...new Set((text.match(/#[0-9a-f]{6}\b/gi) ?? []).map((h) => h.toLowerCase()))].sort();
    assert.deepEqual(hexes, file.endsWith('work.css') ? ['#c9ccca'] : ['#00662c', '#b0101a'], `${file}: colours`);
  }
  assert.match(css, /\.work-frame\{margin:0;padding:20px;background:var\(--color-work-grey\)/);
  assert.match(css, /\.work-frame figcaption\{[^}]*color:var\(--color-frame-text\)/);
});
