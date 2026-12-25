// The site's pieces as one list (src/lib/records.mjs): the hand-built pages in src/data/records.ts and the Lab pages in
// src/content/lab/. Every address resolves to a page, every answer and result is on its page, a case told in parts
// holds together, and eInvoicing is absent. They read the page sources; they do not build the site.
// Run: node --test scripts/records.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { RECORDS, FIELDS } from '../src/data/records.ts';
import {
  KIND_BY_TYPE, monthLabel, monthWords, labCard, recordCard, recordProblems, siteCards, pieceOf, hubOf, headline, figureText, whenWords,
} from '../src/lib/records.mjs';
import { EMPLOYER_TERMS, findingOf } from './check-content.mjs';
import { SITE_PAGES } from '../src/lib/site-pages.mjs';
import { frontMatter } from './front-matter.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = (p) => readFileSync(join(root, p), 'utf8');
const labDir = 'src/content/lab';

// --- The Lab pages, read as the content collection gives them to a page: { id, data } ---------------

const labIds = readdirSync(join(root, labDir)).filter((f) => f.endsWith('.md') && !f.startsWith('_')).map((f) => f.replace(/\.md$/, ''));
const entries = labIds.map((id) => ({ id, ...frontMatter(read(`${labDir}/${id}.md`)) }));
const labEntries = entries.map(({ id, data }) => ({ id, data }));

// --- Page text ---------------------------------------------------------------------------------------

// Typographic quotes and the minus sign read as their plain forms; spaces collapse.
const norm = (s) => s.replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D]/g, '"').replace(/\u2212/g, '-').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ');
const stripTags = (s) => s.replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<style[\s\S]*?<\/style>/g, ' ').replace(/<[^>]+>/g, ' ')
  .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");

/** The source of the page at an address, or null when no page is built there. */
function pageFile(href) {
  if (href.startsWith('/lab/')) {
    const id = href.slice('/lab/'.length);
    const md = join(root, labDir, `${id}.md`);
    return !id.startsWith('_') && existsSync(md) && existsSync(join(root, 'src/pages/lab/[slug].astro')) ? md : null;
  }
  const base = join(root, 'src/pages', href);
  // Astro builds no page from a file whose name starts with an underscore.
  return [`${base}.astro`, join(base, 'index.astro')].find((f) => existsSync(f) && !basename(f).startsWith('_')) ?? null;
}

/** The Work record a case page hands to src/layouts/CaseLayout.astro, or null for a page built without it. */
function caseOf(source) {
  const slug = /<CaseLayout\b[\s\S]*?\bslug="([^"]+)"/.exec(source)?.[1];
  return RECORDS.find((r) => r.world === 'work' && r.slug === slug) ?? null;
}

/** What a case page (src/layouts/CaseLayout.astro) shows from its record: its name, where and when, the role and the result. */
const headerText = (r) => `${r.subject}. At ${r.organisation}, ${whenWords(r.years)}.\n${r.title}\n${r.role}\n${figureText(r.result)}`;

/** What a visitor reads on the page at an address: a Lab page's title, finding and body, or a page's markup
 *  without its tags, with the shared header of a case page. `own: true` leaves the header out: the page's own words. */
function pageText(href, { own = false } = {}) {
  const file = pageFile(href);
  if (!file) return '';
  if (href.startsWith('/lab/')) {
    const { data, body } = frontMatter(readFileSync(file, 'utf8'));
    return norm(stripTags(`${data.title}\n${data.finding ?? ''}\n${body}`));
  }
  const source = readFileSync(file, 'utf8');
  const record = own ? null : caseOf(source);
  return norm(stripTags(`${source.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, '')}\n${record ? headerText(record) : ''}`));
}

// --- Is a figure on its page? ---------------------------------------------------------------------------

const NUM = String.raw`\d+(?:,\d{3})*(?:\.\d+)?%?`;
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// A number as written, standing on its own: "6" is not found in "16" or "6.5", and "40" is not "40%".
const standalone = (token, flags = 'u') => new RegExp(`(?<![\\d.,])${esc(token)}(?!\\d|[.,]\\d${token.endsWith('%') ? '' : '|%'})`, flags);
const UP = /^(higher|more|rose|risen|up|above|increased?|grew|gained?)$/i;
const DOWN = /^(lower|less|fell|fallen|down|below|decreased?|dropped|cut|shrank)$/i;

// The unsigned number with a word for its direction among the three words either side: "7.4% higher".
function withDirection(text, magnitude, direction) {
  for (const m of text.matchAll(standalone(magnitude, 'gu'))) {
    const before = (text.slice(0, m.index).match(/\p{L}+/gu) ?? []).slice(-3);
    const after = (text.slice(m.index + m[0].length).match(/\p{L}+/gu) ?? []).slice(0, 3);
    if ([...before, ...after].some((w) => direction.test(w))) return true;
  }
  return false;
}

/** Whether a figure is on the page: "13/13" as "13 of 13", "+7.4%" as "7.4% higher", "9.33 min" as "9.33 minutes", words as words. */
function appearsOn(text, value) {
  const t = norm(text);
  const v = norm(value).trim();
  let m;
  if ((m = new RegExp(`^(${NUM})/(${NUM})$`).exec(v))) {
    return new RegExp(`(?<![\\d.,])${esc(m[1])}(?:/| of )${esc(m[2])}(?!\\d|[.,]\\d|%)`, 'u').test(t);
  }
  if ((m = new RegExp(`^([+-])(${NUM})$`).exec(v))) {
    return standalone(v).test(t) || withDirection(t, m[2], m[1] === '+' ? UP : DOWN);
  }
  if ((m = new RegExp(`^(${NUM})\\s+(\\p{L}+)$`, 'u').exec(v))) {
    return new RegExp(`(?<![\\d.,])${esc(m[1])}\\s+${esc(m[2])}`, 'iu').test(t);
  }
  if (new RegExp(`^${NUM}$`).test(v)) return standalone(v).test(t);
  return new RegExp(`(?<!\\p{L})${esc(v)}(?!\\p{L})`, 'iu').test(t);
}

/** The numbers written in a label: each must be on the page too. */
const numbersIn = (label) => norm(label).match(new RegExp(`(?<![\\d.,])${NUM}`, 'gu')) ?? [];

const works = RECORDS.filter((r) => r.world === 'work');
let cards = [];
let buildError = null;
try { cards = siteCards(labEntries); } catch (e) { buildError = e; }

// --- The checks ---------------------------------------------------------------------------------------

test('the records hold together, so the list can be built', () => {
  assert.equal(buildError, null, buildError?.message);
  assert.ok(cards.length > 0);
});

test('the front matter reader gives the same values the content checks read', () => {
  assert.ok(entries.length > 0);
  for (const { id, data } of entries) {
    assert.equal(data.finding, findingOf(read(`${labDir}/${id}.md`)), `${id}: finding`);
    assert.ok(data.published instanceof Date && !Number.isNaN(data.published.getTime()), `${id}: published is a date`);
    assert.equal(typeof data.synthetic, 'boolean', `${id}: synthetic`);
  }
  const { data } = frontMatter('---\ntitle: "A \\"quoted\\" title"\nanswer:\n  value: "+7.4%"\n  label: \'it\'\'s\'\nok: true # note\n---\nBody');
  assert.deepEqual(data, { title: 'A "quoted" title', answer: { value: '+7.4%', label: "it's" }, ok: true });
  const facts = frontMatter('---\nfacts:\n  - ["Cost", "US$0 a month"]\n  - ["Data", "Its rows, to 2026"]\nskills: "SQL"\n---\n').data;
  assert.deepEqual(facts, { facts: [['Cost', 'US$0 a month'], ['Data', 'Its rows, to 2026']], skills: 'SQL' });
  assert.throws(() => frontMatter('---\nfacts: |\n    loose words\n---\n'), /cannot read the front matter line/);
});

test('every Lab page states its field and its answer', () => {
  for (const { id, data } of entries) {
    assert.ok(FIELDS.includes(data.field), `${id}: add field: one of ${FIELDS.join(', ')}`);
    assert.ok(data.answer?.value && data.answer?.label, `${id}: add answer: with value (the big number) and label (what it measures)`);
  }
});

test('every address resolves to a page that is built and listed', () => {
  for (const c of cards) {
    assert.ok(pageFile(c.href), `${c.slug}: no page is built at ${c.href}`);
    if (!c.href.startsWith('/lab/')) assert.ok(SITE_PAGES.includes(c.href), `${c.href} is in the sitemap list (src/lib/site-pages.mjs)`);
  }
  assert.deepEqual(cards.map((c) => c.slug).sort(), [...RECORDS.map((r) => r.slug), ...labIds].sort(), 'every page once');
});

test('every answer is on its page, with the numbers in its label', () => {
  for (const { id, data: { answer } } of entries) {
    const text = pageText(`/lab/${id}`);
    assert.ok(appearsOn(text, answer.value), `${id}: "${answer.value}" is not on its page`);
    for (const n of numbersIn(answer.label)) assert.ok(standalone(n).test(text), `${id}: ${n}, in the answer's label, is not on its page`);
  }
});

test('every result is on its page, with the numbers in its label', () => {
  for (const r of RECORDS) {
    const text = pageText(r.href);
    assert.ok(appearsOn(text, r.result.value), `${r.slug}: "${r.result.value}" is not on ${r.href}`);
    for (const n of numbersIn(r.result.label ?? '')) assert.ok(standalone(n).test(text), `${r.slug}: ${n}, in the result's label, is not on ${r.href}`);
  }
});

test('every case page is built on the case layout with its own record, and its own words carry the numbers in its result', () => {
  for (const r of works) {
    const source = readFileSync(pageFile(r.href), 'utf8');
    assert.equal(caseOf(source)?.slug, r.slug, `${r.href} hands its slug to CaseLayout, so its header shows its record`);
    const own = pageText(r.href, { own: true });
    for (const n of numbersIn(figureText(r.result))) assert.ok(standalone(n).test(own), `${r.slug}: ${n}, in the result, is not in the page's own words`);
  }
});

test('eInvoicing is absent from the records and the list', () => {
  assert.doesNotMatch(read('src/data/records.ts'), /e-?invoic/i);
  assert.doesNotMatch(JSON.stringify(cards), /e-?invoic/i);
  const broken = [...RECORDS, { ...works[0], slug: 'einvoicing', href: '/case-studies/einvoicing' }];
  assert.ok(recordProblems(labEntries, broken).some((p) => p.startsWith('einvoicing:') && /eInvoicing/.test(p)));
});

test('case titles name no employer, because Lab pages end with them, and each case keeps a professional name beside its title', () => {
  for (const r of works) {
    for (const term of EMPLOYER_TERMS) assert.doesNotMatch(r.title, term, `${r.slug}: the title names an employer`);
    // The title is what anyone would repeat; the subject is what the work is called, short enough for one line of a phone.
    assert.ok(r.subject.length >= 8 && r.subject.length <= 34, `${r.slug}: "${r.subject}" is a few words`);
    assert.notEqual(r.subject, r.title);
  }
  assert.equal(new Set(works.map((r) => r.subject)).size, works.length, 'no two cases share a name');
  assert.match(recordProblems(labEntries, [{ ...works[0], subject: ' ' }]).join('\n'), /names its subject/);
});

test('page types become kinds, and a series is a line on the piece, not a kind', () => {
  const schema = read('src/content.config.ts');
  const types = [...(/type: z\.enum\(\[([^\]]+)\]\)/.exec(schema)?.[1] ?? '').matchAll(/'([^']+)'/g)].map((m) => m[1]);
  assert.ok(types.length > 0);
  assert.deepEqual(Object.keys(KIND_BY_TYPE).sort(), [...types].sort(), 'every page type has a kind');
  for (const { slug, kind, field, status, date } of labIds.map((id) => pieceOf(id, cards))) {
    assert.ok(Object.values(KIND_BY_TYPE).includes(kind) && FIELDS.includes(field) && ['Live', 'Building', 'Retired'].includes(status), `${slug}: ${kind} · ${field} · ${status}`);
    assert.match(date, /^[A-Z][a-z]{2} \d{4}$/, `${slug}: date`);
  }
  const entry = (data) => ({ id: 'x', data: { title: 'A title', question: 'A question of fifteen', status: 'live', synthetic: false, published: new Date('2026-11-17T00:00:00Z'), ...data } });
  assert.equal(labCard(entry({ type: 'research study' })).kind, 'Research');
  assert.equal(labCard(entry({ type: 'production-like demo' })).kind, 'Build');
  assert.equal(labCard(entry({ type: 'experiment' })).kind, 'Experiment');
  const hv = labCard(entry({ type: 'research study', series: 'human-variable' }));
  assert.equal(hv.kind, 'Research');
  assert.equal(hv.series, 'The Human Variable');
});

test('a hand-built Lab piece says when its page went live', () => {
  for (const r of RECORDS.filter((x) => x.world === 'lab')) {
    assert.match(r.published, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(recordCard(r).published <= new Date(), `${r.slug}: published is not in the future`);
  }
});

test('a broken record is reported, and the list is not built from it', () => {
  const [first] = works;
  assert.match(recordProblems(labEntries, [first, { ...first }]).join('\n'), /same slug/);
  assert.match(recordProblems([...labEntries, { id: first.slug }], [first]).join('\n'), /same slug/, 'a Lab page may not take a case’s slug either');
  assert.match(recordProblems(labEntries, [{ ...first, slug: 'elsewhere' }]).join('\n'), /does not end in the slug/);
  assert.throws(() => siteCards(labEntries, [{ ...first, slug: 'elsewhere' }]), /src\/data\/records\.ts/);
});

test('the words a page makes of its record: its years, its month, a title as a heading, a figure', () => {
  assert.deepEqual(['2026–now', '2023–26', '2025'].map(whenWords), ['since 2026', '2023 to 2026', 'in 2025']);
  for (const r of works) assert.match(whenWords(r.years), /^(?:since \d{4}|\d{4} to \d{4}|in \d{4})$/, r.slug);
  assert.equal(monthLabel(new Date('2026-11-22T00:00:00Z')), 'Nov 2026');
  assert.equal(monthLabel(new Date('2026-09-01T00:00:00Z')), 'Sep 2026');
  assert.equal(monthWords(new Date('2026-11-22T00:00:00Z')), 'November 2026');
  assert.equal(headline('Six of the world’s runways are zero feet long.'), 'Six of the world’s runways are zero feet long');
  assert.equal(headline('Every March, the US loses an hour. And about 30 lives.'), 'Every March, the US loses an hour. And about 30 lives.', 'two sentences keep their full stops');
  assert.equal(headline('Forty flights. Which one needs you now?'), 'Forty flights. Which one needs you now?');
  assert.equal(figureText({ value: '−32%', label: 'trading-agent leverage' }), '−32% trading-agent leverage');
  assert.equal(figureText({ value: 'First release live · core reconciliation' }), 'First release live · core reconciliation');
  assert.throws(() => pieceOf('no-such-piece', cards), /no piece is called "no-such-piece"/);
});

test('a figure is found on a page only as the page states it', () => {
  assert.ok(appearsOn('passed 13 of 13 checks', '13/13'));
  assert.ok(!appearsOn('passed 113 of 13 checks', '13/13'));
  assert.ok(appearsOn('fatal crashes ran 7.4% higher in the week', '+7.4%'));
  assert.ok(!appearsOn('fatal crashes ran 7.4% lower in the week', '+7.4%'));
  assert.ok(appearsOn('| Calendar month | −11.63% |', '−11.63%'));
  assert.ok(appearsOn('power use was 11.63% below normal', '−11.63%'));
  assert.ok(appearsOn('The average arrival delay was 9.33 minutes', '9.33 min'));
  assert.ok(!appearsOn('a delay of 19.33 minutes', '9.33 min'));
  assert.ok(appearsOn('only 6 of 48,382 runways', '6'));
  assert.ok(!appearsOn('only 16 of 48,382 runways', '6'));
  assert.ok(appearsOn('the probe pulled 24,847 notices', '24,847'));
  assert.ok(!appearsOn('the probe pulled 24,8470 notices', '24,847'));
  assert.ok(!appearsOn('it rose 40% in a year', '40'));
  assert.ok(appearsOn('Adopted in the forecasting product.', 'Adopted'));
  assert.ok(!appearsOn('Unadopted for now.', 'Adopted'));
  assert.deepEqual(numbersIn('checks passed on 205,824 hourly prices, 2021 to November 2026'), ['205,824', '2021', '2026']);
  assert.deepEqual(numbersIn('rose from 1.57% to 2.20% of flights. Keyword rules got 40.'), ['1.57%', '2.20%', '40']);
});

test('a case told in parts: each part has a whole case of the same employer as its hub, and follows it', () => {
  const parts = works.filter((r) => r.parent);
  assert.ok(parts.length >= 1, 'the baggage case is told in parts');
  for (const p of parts) {
    const hub = works.find((r) => r.slug === p.parent);
    assert.ok(hub && !hub.parent, `${p.slug}: its hub is a whole case`);
    assert.equal(p.organisation, hub.organisation, `${p.slug}: same employer as its hub`);
  }
  assert.equal(hubOf(pieceOf('baggage-discovery', cards), cards).slug, 'aviation-platform');
  assert.equal(hubOf(pieceOf('aviation-platform', cards), cards), null);

  // The records' own checks catch a part with no hub, a hub that is itself a part, another employer, or a part out of place.
  const hub = works.find((r) => r.slug === 'aviation-platform');
  const part = works.find((r) => r.slug === 'baggage-discovery');
  const other = works.find((r) => r.organisation !== hub.organisation);
  const problems = (list) => recordProblems(labEntries, list).join('\n');
  assert.equal(problems([hub, part]), '');
  assert.match(problems([hub, { ...part, parent: 'no-such-case' }]), /is not a Work case/);
  assert.match(problems([hub, { ...part, organisation: other.organisation }]), /shares its parent's organisation/);
  assert.match(problems([part, hub]), /follows its parent/);
  assert.match(problems([hub, other, part]), /follows its parent/);
  const nested = { ...part, slug: 'baggage-discovery-detail', href: '/work/baggage-discovery-detail', parent: 'baggage-discovery' };
  assert.match(problems([hub, part, nested]), /is itself a part; a case has one level of parts/);
});
