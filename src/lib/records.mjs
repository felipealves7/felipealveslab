// One list of the site's pieces: the hand-built pages in src/data/records.ts and the Lab experiments in the content
// collection (src/content/lab/). Pages pass in the collection's entries from getCollection('lab');
// scripts/records.test.mjs passes the same entries read from the files. The order the home page shows them in, with
// what each one was professionally, is in src/data/home.ts.
import { RECORDS } from '../data/records.ts';
import { dayLabel } from './lab/facts.mjs';

/** What each Lab page type is called on the line above its title. */
export const KIND_BY_TYPE = Object.freeze({
  'research study': 'Research',
  'production-like demo': 'Build',
  experiment: 'Experiment',
});

const STATUS = Object.freeze({ building: 'Building', live: 'Live', retired: 'Retired' });
// A series is a line on the piece, not a kind.
const SERIES = Object.freeze({ 'human-variable': 'The Human Variable' });

/** "Nov 2026": the month a piece went live. */
export const monthLabel = (date) => dayLabel(date).replace(/^\d+ /, '');
/** "November 2026": a month as a sentence says it. */
export const monthWords = (date) => new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(date);

/** The piece behind a Lab experiment page, from its collection entry ({ id, data }). */
export function labCard({ id, data: d }) {
  const published = d.published ?? null;
  return {
    slug: id,
    href: `/lab/${id}`,
    world: 'lab',
    title: d.title,
    kind: KIND_BY_TYPE[d.type],
    field: d.field ?? null,
    status: STATUS[d.status],
    published,
    date: published ? monthLabel(published) : null,
    series: d.series ? SERIES[d.series] : null,
    synthetic: d.synthetic,
  };
}

/** The piece behind a hand-built page in src/data/records.ts. */
export function recordCard(r) {
  const { slug, href, world, title, role, years } = r;
  const card = { slug, href, world, title, role, years, result: { ...r.result } };
  return world === 'work'
    ? { ...card, subject: r.subject, organisation: r.organisation, parent: r.parent ?? null }
    : { ...card, published: new Date(`${r.published}T00:00:00Z`) };
}

/** What would put a wrong or broken piece on a page. An empty list when the records hold together. */
export function recordProblems(labEntries, records = RECORDS) {
  const problems = [];
  const labs = new Set(labEntries.map((e) => e.id));
  const work = records.filter((r) => r.world === 'work');
  const slugs = new Set();
  for (const r of records) {
    const at = `${r.slug}:`;
    if (slugs.has(r.slug) || labs.has(r.slug)) problems.push(`${at} another piece has the same slug`);
    slugs.add(r.slug);
    if (!r.href.startsWith('/') || r.href.split('/').pop() !== r.slug) problems.push(`${at} the address ${r.href} does not end in the slug`);
    if (/e-?invoic/i.test(JSON.stringify(r))) problems.push(`${at} eInvoicing is not published, so it has no record`);
    if (r.world !== 'work') continue;
    if (!r.subject?.trim()) problems.push(`${at} a Work record names its subject`);
    if (r.parent === undefined) continue;
    const hub = work.find((x) => x.slug === r.parent);
    if (!hub) { problems.push(`${at} its parent "${r.parent}" is not a Work case`); continue; }
    if (hub.parent !== undefined) problems.push(`${at} its parent "${r.parent}" is itself a part; a case has one level of parts`);
    if (hub.organisation !== r.organisation) problems.push(`${at} a part shares its parent's organisation`);
    // A part follows its hub, or another part of the same hub, so the file reads in the order of the work.
    const before = work[work.indexOf(r) - 1];
    if (!before || (before.slug !== r.parent && before.parent !== r.parent)) problems.push(`${at} a part follows its parent "${r.parent}" or another of its parts`);
  }
  return problems;
}

/** Every piece: the hand-built pages, then the Lab experiments. Throws if a record is broken. */
export function siteCards(labEntries, records = RECORDS) {
  const problems = recordProblems(labEntries, records);
  if (problems.length) throw new Error(`src/data/records.ts:\n- ${problems.join('\n- ')}`);
  return [...records.map(recordCard), ...labEntries.map(labCard)];
}

/** The piece with this slug. Throws when there is none. */
export function pieceOf(slug, cards) {
  const card = cards.find((c) => c.slug === slug);
  if (!card) throw new Error(`no piece is called "${slug}": it needs a record in src/data/records.ts or a page in src/content/lab/`);
  return card;
}

/** The case a part belongs to (its hub), or null for a whole case. */
export const hubOf = (card, cards) => (card.parent ? pieceOf(card.parent, cards) : null);

/** A title as a heading shows it: one sentence goes without its full stop, and two or more keep theirs. */
export const headline = (title) => (/[.!?]\s/.test(title) ? title : title.replace(/\.$/, ''));

/** A figure in words: its value and what it measures ("−32% trading-agent leverage"), or the value alone. */
export const figureText = (f) => (f.label ? `${f.value} ${f.label}` : f.value);

/** A case's years as a sentence says them: "since 2026", "2023 to 2026" or "in 2025". */
export function whenWords(years) {
  const [from, to] = years.split('–');
  if (!to) return `in ${from}`;
  return to === 'now' ? `since ${from}` : `${from} to ${from.slice(0, 2)}${to}`;
}
