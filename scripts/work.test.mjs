// The Work pages: /work and the three case pages. The index is built from the records and the timeline,
// the header's Work link goes to it, every case page shares one layout, and the Work stylesheet keeps to the
// design's tokens: Inter only, grey frames, no retired colours. They read the sources; they do not build the site.
// Run: node --test scripts/work.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { RECORDS } from '../src/data/records.ts';
import { CAREER, TIMELINE, otherMilestones } from '../src/data/profile.ts';
import { SITE_PAGES } from '../src/lib/site-pages.mjs';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const works = RECORDS.filter((r) => r.world === 'work');
const index = read('src/pages/work/index.astro');
const row = read('src/components/WorkRow.astro');
const layout = read('src/layouts/CaseLayout.astro');
const header = read('src/components/CaseHeader.astro');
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
  assert.match(nav, /<a href="\/milestones" aria-current=\{current\('about', '\/milestones'\)\}>About<\/a>/, 'About stays on Milestones until /about is built');
  // Old links to the home page's work section still land: the section keeps its id.
  assert.match(read('src/pages/index.astro'), /id="work"/);
});

test('the cases’ old addresses under /case-studies move permanently to /work', () => {
  const redirects = read('public/_redirects').split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#')).map((l) => l.split(/\s+/));
  for (const r of works) {
    const old = `/case-studies/${r.slug}`;
    assert.deepEqual(redirects.find((x) => x[0] === old), [old, r.href, '301'], `${old} redirects to ${r.href} with a 301`);
    assert.ok(!existsSync(new URL(`../src/pages${old}.astro`, import.meta.url)), `no page is built at ${old}, so the redirect applies`);
  }
  // Nothing on the site still links to an old address.
  for (const file of ['src/pages/index.astro', 'src/pages/milestones.astro', 'src/pages/behind-the-scenes.astro', 'src/pages/lab/index.astro', 'src/pages/lab/[slug].astro']) {
    for (const r of works) assert.ok(!read(file).includes(`/case-studies/${r.slug}`), `${file} links ${r.href}`);
  }
});

test('the Work index is built from the records: one row per case, the count in words, no case typed by hand', () => {
  assert.match(index, /workCards\(siteCards\(await getCollection\('lab'\)\)\)/);
  assert.match(index, /\{cases\.map\(\(c\) => <WorkRow card=\{c\} \/>\)\}/);
  assert.match(index, /\$\{countPhrase\(cases\.length, 'case'\)\} from ten years at Emirates Group, dnata and CCEE\./);
  for (const r of works) assert.ok(!index.includes(r.title), `${r.slug}: the title comes from the record, not the page`);
  assert.match(index, /css=\{\['work'\]\}/, 'Work loads tokens, base and work.css only');
  assert.doesNotMatch(index, /\bscript="/, 'and no script');
  assert.match(index, /<a href="\/milestones">The full timeline is on About<\/a>/);
  assert.match(index, /<a href="\/cv\/felipe-alves-cv\.pdf" download>CV \(PDF\)<\/a>/);
});

test('a Work row shows the same facts in the same places for every case', () => {
  // Organisation, role (or my part) and years; then title, summary and result; then the frame and its line.
  for (const s of ["['Organisation', card.organisation]", "['My part', row.part]", "['Role', card.role]", "['Years', card.years]"]) {
    assert.ok(row.includes(s), `the row shows ${s}`);
  }
  assert.match(row, /<h2><a href=\{card\.href\}>\{card\.title\}<\/a><\/h2>/);
  assert.match(row, /<figure class="work-frame work-row-art">/);
  assert.match(row, /<figcaption>\{artifact\.label\}<\/figcaption>/);
  assert.match(row, /loading="lazy"/);
  assert.match(row, /Read the case<span class="visually-hidden">: \{card\.title\}<\/span>/, 'each link names its case for screen readers');
});

test('every case page shares the layout: the way back to Work, the header from its record, the Lab in its field and the next case', () => {
  assert.match(layout, /<a href="\/work"><span aria-hidden="true">← <\/span>Work<\/a>/);
  assert.match(layout, /<CaseHeader card=\{card\}/);
  assert.match(layout, /From the Lab, also on \{card\.field\.toLowerCase\(\)\}/);
  assert.match(layout, /relatedLabs\(slug, cards\)/);
  assert.match(layout, /Next case: \{next\.title\}/);
  assert.match(layout, /world="work"/);
  assert.match(header, /<dt>Role<\/dt><dd>\{card\.role\}<\/dd>/);
  assert.match(header, /<dt>Result<\/dt><dd>\{figureText\(card\.result\)\}<\/dd>/);
  for (const { r, source } of cases) {
    assert.match(source, new RegExp(`<CaseLayout\\s+slug="${r.slug}"`), `${r.href} is built on CaseLayout`);
    assert.doesNotMatch(source, /class="case-nav"|Want to talk this through|href="\/#work"/, `${r.href} ends with the Lab and the next case`);
    assert.doesNotMatch(source, /<Base\b/);
  }
});

test('the baggage case states its first release and roadmap, cites the operation figure, and counts no features', () => {
  const page = cases.find((c) => c.r.slug === 'aviation-platform').source;
  assert.match(page, /heading="Rebuilding an airport baggage system, from discovery to first release\."/);
  assert.match(page, /\['Scale', '82M\+ bags through DXB in 2022 \(dnata\)'\]/);
  assert.match(page, /\['Operation', '99\.9% of bags reach their owner on time \(Emirates, Apr 2024 to Mar 2025\)'\]/);
  assert.match(page, /href="https:\/\/www\.emirates\.com\/media-centre\/the-busiest-year-for-baggage-emirates-baggage-handling-success-goes-from-strength-to-strength\/"/);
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
