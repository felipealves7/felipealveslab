// The records behind the cards on the home page, /work and /lab: the hand-built pages in
// src/data/records.ts and the Lab pages in src/content/lab/, merged by src/lib/records.mjs.
// Every address resolves to a page, every related Lab page exists, every answer and result is on
// its page, and eInvoicing is absent. They read the page sources; they do not build the site.
// Run: node --test scripts/records.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { RECORDS, FIELDS } from '../src/data/records.ts';
import {
  KIND_BY_TYPE, LAB_KINDS, monthLabel, labCard, recordCard, recordProblems, siteCards, workCards, labCards,
  kindCounts, casesFor, relatedLabs, nextCase, figureText, caseMeta, caseMetaParts, countPhrase,
  wholeCases, partsOf, hubOf, employerOf, workGroups,
} from '../src/lib/records.mjs';
import { EMPLOYER_TERMS, findingOf } from './check-content.mjs';
import { SITE_PAGES } from '../src/lib/site-pages.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = (p) => readFileSync(join(root, p), 'utf8');
const labDir = 'src/content/lab';

// --- The Lab pages, read as the content collection gives them to a page: { id, data } ---------------

// A double-quoted, single-quoted or plain value, as the Lab pages write them. Dates become UTC dates,
// as the schema's z.coerce.date() makes them.
function scalar(raw) {
  const s = raw.trim();
  let m;
  if ((m = /^"((?:[^"\\]|\\.)*)"\s*(#.*)?$/.exec(s))) return JSON.parse(`"${m[1]}"`);
  if ((m = /^'((?:[^']|'')*)'\s*(#.*)?$/.exec(s))) return m[1].replace(/''/g, "'");
  const v = s.replace(/\s+#.*$/, '');
  if (v === 'true' || v === 'false') return v === 'true';
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return new Date(`${v}T00:00:00Z`);
  return v;
}

/** The front matter of a Lab page (top-level keys and one level of nesting) and its body. */
function frontMatter(markdown) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(markdown);
  if (!m) throw new Error('no front matter');
  const data = {};
  let parent = null;
  for (const line of m[1].split(/\r?\n/)) {
    if (!line.trim() || /^\s*#/.test(line)) continue;
    const nested = /^\s+([A-Za-z][\w-]*):\s*(.*)$/.exec(line);
    if (nested && parent) { data[parent][nested[1]] = scalar(nested[2]); continue; }
    const top = /^([A-Za-z][\w-]*):\s*(.*)$/.exec(line);
    if (!top) throw new Error(`cannot read the front matter line "${line}"`);
    if (top[2].trim() === '') { data[top[1]] = {}; parent = top[1]; } else { data[top[1]] = scalar(top[2]); parent = null; }
  }
  return { data, body: m[2] };
}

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
const headerText = (r) => `${r.subject} · ${employerOf(r)} · ${r.years}\n${r.title}\n${r.role}\n${figureText(r.result)}`;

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

/** Whether a card's figure is on the page: "13/13" as "13 of 13", "+7.4%" as "7.4% higher", "9.33 min" as "9.33 minutes", words as words. */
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

test('the records hold together, so the cards can be built', () => {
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
  assert.deepEqual(labCards(cards).filter((c) => c.href.startsWith('/lab/')).map((c) => c.slug).sort(), [...labIds].sort());
});

test('every related Lab page exists and is in the same field as its case', () => {
  assert.deepEqual(recordProblems(labEntries), []);
  for (const r of works) {
    assert.equal(new Set(r.related).size, r.related.length, `${r.slug}: a Lab page is listed twice`);
    for (const slug of r.related) {
      const entry = entries.find((e) => e.id === slug);
      assert.ok(entry, `${r.slug}: ${slug} is a Lab page`);
      assert.equal(entry.data.field, r.field, `${r.slug}: ${slug} is filed under ${r.field}`);
    }
  }
});

test('every answer is on its page, with the numbers in its label', () => {
  const answered = labCards(cards).filter((c) => c.answer);
  assert.equal(answered.length, labCards(cards).length, 'every Lab card has an answer');
  for (const c of answered) {
    const text = pageText(c.href);
    assert.ok(appearsOn(text, c.answer.value), `${c.slug}: "${c.answer.value}" is not on ${c.href}`);
    for (const n of numbersIn(c.answer.label)) assert.ok(standalone(n).test(text), `${c.slug}: ${n}, in the answer's label, is not on ${c.href}`);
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

test('every number in a Work row’s own wording is on its case page', () => {
  for (const r of works) {
    const own = pageText(r.href, { own: true });
    const panel = r.artifact.panel ?? {};
    // A panel's figure restates the illustration's title in numerals ("3 lists → 1 ranking"), so it is not counted here.
    const thumb = r.artifact.thumb ?? {};
    // The same goes for the home page's small frame: its figure restates the panel's, and recordProblems() checks it.
    const lines = [r.context, r.row?.summary, r.row?.result, r.row?.part, panel.heading, ...(panel.rows ?? []).flatMap((x) => [x.label, x.value]),
      thumb.label, ...(thumb.rows ?? []).flatMap((x) => [x.label, x.value])];
    for (const line of lines.filter(Boolean)) {
      for (const n of numbersIn(line)) assert.ok(standalone(n).test(own), `${r.slug}: ${n}, in "${line}", is not on ${r.href}`);
    }
  }
});

test('eInvoicing is absent from the records and the cards', () => {
  assert.doesNotMatch(read('src/data/records.ts'), /e-?invoic/i);
  assert.doesNotMatch(JSON.stringify(cards), /e-?invoic/i);
  const broken = [...RECORDS, { ...works[0], slug: 'einvoicing', href: '/case-studies/einvoicing', related: [] }];
  assert.ok(recordProblems(labEntries, broken).some((p) => p.startsWith('einvoicing:') && /eInvoicing/.test(p)));
});

test('case titles name no employer, because Lab pages show them, and each case keeps a professional name beside its title', () => {
  for (const r of works) {
    for (const term of EMPLOYER_TERMS) assert.doesNotMatch(r.title, term, `${r.slug}: the title names an employer`);
    // The title is what anyone would repeat; the subject is what the work is called, short enough for one line of a phone.
    assert.ok(r.subject.length >= 8 && r.subject.length <= 34, `${r.slug}: "${r.subject}" is a few words`);
    assert.notEqual(r.subject, r.title);
  }
  assert.equal(new Set(works.map((r) => r.subject)).size, works.length, 'no two cases share a name');
  assert.match(recordProblems(labEntries, [{ ...works[0], subject: ' ' }]).join('\n'), /names its subject/);
  for (const id of labIds) {
    for (const c of casesFor(id)) assert.deepEqual(Object.keys(c).sort(), ['href', 'title'], 'a Lab page gets the case title and address only');
  }
});

test('every artifact has its line, stills exist with alt text, and case artifacts name their data as synthetic', () => {
  const screens = JSON.parse(read('data/aviation-platform/prototype.json')).screens;
  for (const r of RECORDS) {
    assert.ok(r.artifact.label.length > 0, `${r.slug}: the artifact's line`);
    if (r.artifact.still) {
      const stills = [{ still: r.artifact.still, alt: r.artifact.alt }, ...(r.artifact.more ?? [])];
      assert.equal(new Set(stills.map((s) => s.still)).size, stills.length, `${r.slug}: a still is listed twice`);
      for (const s of stills) {
        assert.ok(existsSync(join(root, 'public', s.still)), `${r.slug}: ${s.still} is in public/`);
        assert.ok(s.alt && s.alt.length > 10, `${r.slug}: ${s.still} has alt text`);
        const screen = screens.find((x) => x.src === s.still);
        if (screen) assert.equal(s.alt, screen.alt, `${r.slug}: the alt text of ${s.still} is the prototype's own`);
      }
    } else {
      assert.equal(r.artifact.alt, undefined, `${r.slug}: alt text without a still`);
      assert.equal(r.artifact.more, undefined, `${r.slug}: more stills without a first`);
    }
  }
  // Every Work row's frame shows something: stills, or a panel of rows or one figure.
  for (const r of works) assert.ok(r.artifact.still || r.artifact.panel?.rows?.length || r.artifact.panel?.figure, `${r.slug}: the frame is empty`);
  // Case artifacts are illustrations on synthetic data, never the employer's, so each one says so.
  for (const r of works) {
    assert.match(r.artifact.label, /\bsynthetic\b/i, `${r.slug}: name the artifact's data as synthetic`);
    assert.match(r.artifact.thumb.label, /\bsynthetic\b/i, `${r.slug}: the home page's small frame says so too`);
  }
});

test('the cards: Work cases in their listed order, then the Lab newest first', () => {
  assert.deepEqual(workCards(cards).map((c) => c.slug), works.map((r) => r.slug));
  assert.deepEqual(cards.slice(0, works.length), workCards(cards), 'Work comes first');
  const lab = labCards(cards);
  assert.equal(lab.length, labIds.length + RECORDS.filter((r) => r.world === 'lab').length);
  for (let i = 1; i < lab.length; i += 1) assert.ok(lab[i - 1].published >= lab[i].published, `${lab[i - 1].slug} is not older than ${lab[i].slug}`);
  for (const c of lab) {
    assert.ok(LAB_KINDS.includes(c.kind), `${c.slug}: ${c.kind} is a Lab kind`);
    assert.ok(FIELDS.includes(c.field), `${c.slug}: field`);
    assert.match(c.date, /^[A-Z][a-z]{2} \d{4}$/, `${c.slug}: date`);
    assert.ok(['Live', 'Building', 'Retired', 'Stopped'].includes(c.status), `${c.slug}: status ${c.status}`);
  }
  assert.equal(kindCounts(cards).reduce((n, k) => n + k.count, 0), lab.length);
});

test('page types become kinds, and a series is a line on the piece, not a kind', () => {
  const schema = read('src/content.config.ts');
  const types = [...(/type: z\.enum\(\[([^\]]+)\]\)/.exec(schema)?.[1] ?? '').matchAll(/'([^']+)'/g)].map((m) => m[1]);
  assert.ok(types.length > 0);
  assert.deepEqual(Object.keys(KIND_BY_TYPE).sort(), [...types].sort(), 'every page type has a kind');
  const entry = (data) => ({ id: 'x', data: { title: 'A title', question: 'A question of fifteen', status: 'live', synthetic: false, published: new Date('2026-11-17T00:00:00Z'), ...data } });
  assert.equal(labCard(entry({ type: 'research study' })).kind, 'Research');
  assert.equal(labCard(entry({ type: 'production-like demo' })).kind, 'Build');
  assert.equal(labCard(entry({ type: 'experiment' })).kind, 'Experiment');
  const hv = labCard(entry({ type: 'research study', series: 'human-variable' }));
  assert.equal(hv.kind, 'Research');
  assert.equal(hv.series, 'The Human Variable');
  for (const c of labCards(cards)) assert.ok(!LAB_KINDS.includes(c.series), `${c.slug}: the series is not a kind`);
});

test('a hand-built Lab piece is a Venture with the facts every Lab card shows', () => {
  for (const r of RECORDS.filter((x) => x.world === 'lab')) {
    const c = recordCard(r);
    assert.equal(c.kind, 'Venture');
    assert.deepEqual(c.answer, r.result, 'its result is its answer on the Lab');
    assert.match(r.published, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(c.published <= new Date(), `${r.slug}: published is not in the future`);
    assert.equal(c.date, monthLabel(c.published));
    assert.ok(!('related' in r), 'relations are stored on the Work cases');
  }
  assert.equal(monthLabel(new Date('2026-11-22T00:00:00Z')), 'Nov 2026');
  assert.equal(monthLabel(new Date('2026-09-01T00:00:00Z')), 'Sep 2026');
});

test('relations are stored once, on the Work side, and read from both sides', () => {
  for (const r of works) {
    assert.deepEqual(relatedLabs(r.slug, cards).map((c) => c.slug), r.related, `${r.slug}: its Lab pages, in its order`);
    for (const slug of r.related) assert.ok(casesFor(slug).some((c) => c.href === r.href && c.title === r.title), `${slug} finds ${r.slug}`);
  }
  const unlisted = labIds.filter((id) => !works.some((r) => r.related.includes(id)));
  for (const id of unlisted) assert.deepEqual(casesFor(id), []);
  assert.deepEqual(relatedLabs('no-such-case', cards), []);
});

test('a broken record is reported, and the cards are not built from it', () => {
  const [first] = works;
  const missing = [{ ...first, related: ['no-such-lab'] }];
  assert.match(recordProblems(labEntries, missing).join('\n'), /no-such-lab" does not exist/);
  const otherField = labEntries.find((e) => e.data.field !== first.field);
  assert.match(recordProblems(labEntries, [{ ...first, related: [otherField.id] }]).join('\n'), /is filed under/);
  assert.match(recordProblems(labEntries, [first, { ...first }]).join('\n'), /same slug/);
  assert.match(recordProblems(labEntries, [{ ...first, slug: 'elsewhere' }]).join('\n'), /does not end in the slug/);
  assert.match(recordProblems(labEntries, [{ ...first, field: 'Health' }]).join('\n'), /not one of the fields/);
  assert.throws(() => siteCards(labEntries, missing), /src\/data\/records\.ts/);
  // The Work row: something in the frame, one line after the result, no empty wording.
  const frame = (artifact) => recordProblems(labEntries, [{ ...first, artifact }]).join('\n');
  assert.match(frame({ label: 'Synthetic data.' }), /needs a still or a panel/);
  assert.match(frame({ label: 'Synthetic data.', panel: {} }), /a panel shows rows or a figure/);
  assert.match(frame({ label: 'Synthetic data.', panel: { figure: '3 → 1' }, more: [{ still: '/x.webp', alt: 'A screen.' }] }), /more stills follow a first still/);
  assert.match(recordProblems(labEntries, [{ ...first, tools: 'SQL', context: 'A line.' }]).join('\n'), /tools or context, not both/);
  assert.match(recordProblems(labEntries, [{ ...first, row: { summary: ' ' } }]).join('\n'), /row\.summary is empty/);
  // The home page's small frame: there, one thing in it, and the same numbers as the Work page's frame.
  const thumb = (r, t) => recordProblems(labEntries, [{ ...r, artifact: { ...r.artifact, thumb: t } }]).join('\n');
  const rows = works.find((r) => r.artifact.panel?.rows);
  const figure = works.find((r) => r.artifact.panel?.figure);
  assert.deepEqual(recordProblems(labEntries, [rows, figure]), [], 'the records as they stand pass');
  assert.match(thumb(rows, undefined), /needs a thumb/);
  assert.match(thumb(rows, { label: ' ', rows: rows.artifact.thumb.rows }), /needs its short line/);
  assert.match(thumb(rows, { label: 'Synthetic.' }), /shows one thing/);
  assert.match(thumb(rows, { label: 'Synthetic.', rows: rows.artifact.thumb.rows, figure: '1 → 2' }), /shows one thing/);
  assert.match(thumb(rows, { label: 'Synthetic.', rows: [{ label: 'Earliest', value: '21st' }, { label: 'Most', value: '25th' }] }), /keep the panel’s values/);
  assert.match(thumb(figure, { label: 'Synthetic.', figure: '4 → 1' }), /keeps the numbers of the panel’s figure/);
});

test('the Work page’s helpers: the next case, the header line, a figure in words and a count in words', () => {
  const order = workCards(cards).map((c) => c.slug);
  assert.ok(order.length >= 2);
  order.forEach((slug, i) => assert.equal(nextCase(slug, cards).slug, order[(i + 1) % order.length], `after ${slug}`));
  assert.equal(nextCase('no-such-case', cards), null);
  assert.equal(nextCase(order[0], workCards(cards).slice(0, 1)), null, 'one case has no next');
  const baggage = RECORDS.find((r) => r.slug === 'aviation-platform');
  assert.equal(caseMeta(baggage), 'Emirates / dnata · Dubai International Airport · 2023–26');
  assert.deepEqual(caseMetaParts(baggage), { place: 'Emirates / dnata · Dubai International Airport', years: '2023–26' });
  assert.equal(figureText({ value: '−32%', label: 'trading-agent leverage' }), '−32% trading-agent leverage');
  assert.equal(figureText({ value: 'First release delivered · five-year roadmap' }), 'First release delivered · five-year roadmap');
  assert.equal(countPhrase(3, 'case'), 'Three cases');
  assert.equal(countPhrase(1, 'case'), 'One case');
  assert.equal(countPhrase(14, 'case'), '14 cases');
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

test('a case told in parts: each part has a whole case of the same employer as its hub, follows it, and the helpers read them', () => {
  const parts = works.filter((r) => r.parent);
  assert.ok(parts.length >= 1, 'the baggage case is told in parts');
  for (const p of parts) {
    const hub = works.find((r) => r.slug === p.parent);
    assert.ok(hub && !hub.parent, `${p.slug}: its hub is a whole case`);
    assert.equal(p.organisation, hub.organisation, `${p.slug}: same employer as its hub`);
  }
  const card = (slug) => workCards(cards).find((c) => c.slug === slug);
  assert.deepEqual(partsOf('aviation-platform', cards).map((c) => c.slug), ['baggage-discovery', 'uld-planning', 'bags-at-risk', 'flight-status']);
  assert.deepEqual(partsOf('baggage-discovery', cards), [], 'a part has no parts');
  assert.equal(hubOf(card('baggage-discovery'), cards).slug, 'aviation-platform');
  assert.equal(hubOf(card('aviation-platform'), cards), null);
  assert.ok(wholeCases(cards).length < workCards(cards).length && wholeCases(cards).every((c) => !c.parent));
  assert.equal(employerOf({ organisation: 'Emirates / dnata, Dubai International Airport' }), 'Emirates / dnata');

  // Work groups the cases by employer in the records' order, and refuses an employer listed in two places.
  const groups = workGroups(cards);
  assert.deepEqual(groups.map((g) => g.employer), [...new Set(workCards(cards).map(employerOf))]);
  assert.deepEqual(groups.flatMap((g) => g.cases.map((c) => c.slug)), workCards(cards).map((c) => c.slug));
  const [hubCard, partCard] = [card('aviation-platform'), card('baggage-discovery')];
  const elsewhere = workCards(cards).find((c) => employerOf(c) !== employerOf(hubCard));
  assert.throws(() => workGroups([hubCard, elsewhere, partCard]), /list the cases for Emirates \/ dnata together/);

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
