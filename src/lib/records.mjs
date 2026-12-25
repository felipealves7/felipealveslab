// One list of cards for the home page, /work and /lab: the hand-built pages in src/data/records.ts and
// the Lab experiments in the content collection (src/content/lab/). Pages pass in the collection's
// entries from getCollection('lab'); scripts/records.test.mjs passes the same entries read from the files.
import { RECORDS, FIELDS } from '../data/records.ts';

/** What each Lab page type is called on its card. A hand-built Lab piece is a Venture. */
export const KIND_BY_TYPE = Object.freeze({
  'research study': 'Research',
  'production-like demo': 'Build',
  experiment: 'Experiment',
});

/** The Lab's kinds, in the order its counts and any filter list them. */
export const LAB_KINDS = Object.freeze(['Research', 'Build', 'Experiment', 'Venture']);

const STATUS = Object.freeze({ building: 'Building', live: 'Live', retired: 'Retired' });
// A series is a line on the piece, not a kind.
const SERIES = Object.freeze({ 'human-variable': 'The Human Variable' });
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "Nov 2026": the month a piece went live, in UTC. */
export function monthLabel(date) {
  return `${MONTHS[date.getUTCMonth()]} ${date.getUTCFullYear()}`;
}

/** "November 2026": the same month as a sentence says it. */
export const monthWords = (date) => new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(date);

const day = (iso) => new Date(`${iso}T00:00:00Z`);

/** The card for a Lab experiment page, from its collection entry ({ id, data }). */
export function labCard(entry) {
  const d = entry.data;
  const published = d.published ?? null;
  return {
    slug: entry.id,
    href: `/lab/${entry.id}`,
    world: 'lab',
    kind: KIND_BY_TYPE[d.type],
    field: d.field ?? null,
    title: d.title,
    question: d.question,
    summary: d.finding ?? d.question,
    answer: d.answer ?? null,
    status: STATUS[d.status],
    published,
    date: published ? monthLabel(published) : null,
    series: d.series ? SERIES[d.series] : null,
    synthetic: d.synthetic,
  };
}

/** The card for a hand-built page in src/data/records.ts. On the Lab, a Venture's result is its answer. */
export function recordCard(r) {
  const card = {
    slug: r.slug,
    href: r.href,
    world: r.world,
    kind: r.kind,
    field: r.field,
    title: r.title,
    summary: r.summary,
    role: r.role,
    years: r.years,
    artifact: { ...r.artifact },
  };
  if (r.world === 'work') {
    return {
      ...card,
      subject: r.subject,
      organisation: r.organisation,
      tools: r.tools ?? null,
      context: r.context ?? null,
      result: { ...r.result },
      related: [...r.related],
      row: { ...r.row },
      parent: r.parent ?? null,
    };
  }
  const published = day(r.published);
  return {
    ...card,
    question: null,
    answer: { ...r.result },
    status: r.status,
    published,
    date: monthLabel(published),
    series: null,
    synthetic: r.synthetic,
  };
}

const numbers = (text) => text.match(/\d+(?:[.,]\d+)*/g) ?? [];

/** What would put a wrong small frame beside a case on the home page: none, nothing in it, or numbers that
 *  differ from the Work page's frame. The thumb shows the first still, or the panel's rows or figure in fewer words. */
export function thumbProblems(artifact) {
  const t = artifact.thumb;
  if (!t) return ['the home page’s small frame needs a thumb: a short line, and the panel’s rows or figure in fewer words'];
  const problems = [];
  if (!t.label?.trim()) problems.push('the thumb needs its short line');
  const shows = [artifact.still, t.rows?.length, t.figure].filter(Boolean).length;
  if (shows !== 1) problems.push('the thumb shows one thing: the first still, rows or a figure');
  const values = (rows) => (rows ?? []).map((r) => r.value).join(' | ');
  if (t.rows && values(t.rows) !== values(artifact.panel?.rows)) problems.push('the thumb’s rows keep the panel’s values, in its order');
  if (t.figure && numbers(t.figure).join() !== numbers(artifact.panel?.figure ?? '').join()) problems.push('the thumb’s figure keeps the numbers of the panel’s figure');
  return problems;
}

/** What would put a wrong or broken card on a page. An empty list when the records hold together. */
export function recordProblems(labEntries, records = RECORDS) {
  const problems = [];
  const labs = new Map(labEntries.map((e) => [e.id, e]));
  const slugs = new Set();
  for (const r of records) {
    const at = `${r.slug}:`;
    if (slugs.has(r.slug) || labs.has(r.slug)) problems.push(`${at} another card has the same slug`);
    slugs.add(r.slug);
    if (!r.href.startsWith('/') || r.href.split('/').pop() !== r.slug) problems.push(`${at} the address ${r.href} does not end in the slug`);
    if (!FIELDS.includes(r.field)) problems.push(`${at} "${r.field}" is not one of the fields (${FIELDS.join(', ')})`);
    if (/e-?invoic/i.test(JSON.stringify(r))) problems.push(`${at} eInvoicing is not published, so it has no record`);
    if (r.world === 'work') {
      if (r.kind !== 'Case') problems.push(`${at} a Work record is a Case`);
      if (!r.subject?.trim()) problems.push(`${at} a Work record names its subject`);
      const a = r.artifact;
      if (!a.still && !a.panel) problems.push(`${at} the Work row's frame needs a still or a panel`);
      if (a.more?.length && !a.still) problems.push(`${at} more stills follow a first still`);
      if (a.panel && !a.panel.rows?.length && !a.panel.figure) problems.push(`${at} a panel shows rows or a figure`);
      if (r.tools && r.context) problems.push(`${at} the row has one place after the result: tools or context, not both`);
      for (const p of thumbProblems(a)) problems.push(`${at} ${p}`);
      for (const [key, text] of Object.entries(r.row ?? {})) {
        if (typeof text !== 'string' || !text.trim()) problems.push(`${at} row.${key} is empty`);
      }
      for (const slug of r.related) {
        const lab = labs.get(slug);
        if (!lab) problems.push(`${at} the related Lab page "${slug}" does not exist`);
        else if (lab.data.field !== r.field) problems.push(`${at} the related Lab page "${slug}" is filed under ${lab.data.field ?? 'no field'}, not ${r.field}`);
      }
      if (r.parent !== undefined) {
        const work = records.filter((x) => x.world === 'work');
        const i = work.indexOf(r);
        const hub = work.find((x) => x.slug === r.parent);
        if (!hub) problems.push(`${at} its parent "${r.parent}" is not a Work case`);
        else {
          if (hub.parent !== undefined) problems.push(`${at} its parent "${r.parent}" is itself a part; a case has one level of parts`);
          if (hub.organisation !== r.organisation) problems.push(`${at} a part shares its parent's organisation`);
          // A part follows its hub, or another part of the same hub, so the Work page shows them together.
          const before = work[i - 1];
          if (!before || (before.slug !== r.parent && before.parent !== r.parent)) problems.push(`${at} a part follows its parent "${r.parent}" or another of its parts`);
        }
      }
    } else {
      if (r.kind !== 'Venture') problems.push(`${at} a hand-built Lab record is a Venture`);
      if ('related' in r) problems.push(`${at} relations are stored on the Work cases only`);
    }
  }
  return problems;
}

const newestFirst = (a, b) => (b.published?.getTime() ?? 0) - (a.published?.getTime() ?? 0) || a.slug.localeCompare(b.slug);

/** Every card: the Work cases in their listed order, then the Lab newest first. Throws if a record is broken. */
export function siteCards(labEntries, records = RECORDS) {
  const problems = recordProblems(labEntries, records);
  if (problems.length) throw new Error(`src/data/records.ts:\n- ${problems.join('\n- ')}`);
  const work = records.filter((r) => r.world === 'work').map(recordCard);
  const lab = [...labEntries.map(labCard), ...records.filter((r) => r.world === 'lab').map(recordCard)].sort(newestFirst);
  return [...work, ...lab];
}

export const workCards = (cards) => cards.filter((c) => c.world === 'work');
export const labCards = (cards) => cards.filter((c) => c.world === 'lab');

/** How many Work cases the home page shows: the newest, in the Work page's order. */
export const HOME_CASES = 3;

/** The Work cases that stand on their own: single cases and the hubs of cases told in parts. */
export const wholeCases = (cards) => workCards(cards).filter((c) => !c.parent);

/** The Work cases on the home page: the first HOME_CASES whole cases in the Work page's order, newest first. */
export const homeCases = (cards, count = HOME_CASES) => wholeCases(cards).slice(0, count);

/** The parts of a case told in parts, in the Work page's order. Empty for a single case or a part. */
export const partsOf = (slug, cards) => workCards(cards).filter((c) => c.parent === slug);

/** The hub a part belongs to, or null for a whole case. */
export const hubOf = (card, cards) => (card.parent ? workCards(cards).find((c) => c.slug === card.parent) ?? null : null);

/** The organisation a case was done for, up to its first comma: "Emirates / dnata". */
export const employerOf = (card) => card.organisation.split(', ')[0];

/** The Work cases grouped by employer, in the Work page's order: [{ employer, cases }]. Throws if an
 *  employer's cases are not listed together. */
export function workGroups(cards) {
  const groups = [];
  for (const c of workCards(cards)) {
    const employer = employerOf(c);
    const last = groups.at(-1);
    if (last?.employer === employer) last.cases.push(c);
    else if (groups.some((g) => g.employer === employer)) throw new Error(`src/data/records.ts: list the cases for ${employer} together`);
    else groups.push({ employer, cases: [c] });
  }
  return groups;
}

/** How many Lab pieces there are of each kind, in LAB_KINDS order, leaving out kinds with none. */
export function kindCounts(cards) {
  const lab = labCards(cards);
  return LAB_KINDS.map((kind) => ({ kind, count: lab.filter((c) => c.kind === kind).length })).filter((k) => k.count > 0);
}

/** Each Lab kind as a noun, one and many. */
export const KIND_NOUNS = Object.freeze({
  Research: ['research study', 'research studies'],
  Build: ['build', 'builds'],
  Experiment: ['experiment', 'experiments'],
  Venture: ['venture', 'ventures'],
});

/** The Lab's pieces in words, from kindCounts(): "7 pieces: 3 research studies, 2 builds, 1 experiment, 1 venture". */
export function labCountLine(counts) {
  const total = counts.reduce((n, k) => n + k.count, 0);
  const kinds = counts.map(({ kind, count }) => {
    const nouns = KIND_NOUNS[kind];
    if (!nouns) throw new Error(`${kind} is not a Lab kind`);
    return `${count} ${nouns[count === 1 ? 0 : 1]}`;
  });
  return `${total} ${total === 1 ? 'piece' : 'pieces'}: ${kinds.join(', ')}`;
}

/** The Work cases that list a Lab page as related, for "From my work in the same field": title and address only. */
export function casesFor(labSlug, records = RECORDS) {
  return records.filter((r) => r.world === 'work' && r.related.includes(labSlug)).map((r) => ({ title: r.title, href: r.href }));
}

/** The Lab cards a Work case lists as related, in its order. */
export function relatedLabs(caseSlug, cards) {
  const work = workCards(cards).find((c) => c.slug === caseSlug);
  if (!work) return [];
  const lab = labCards(cards);
  return work.related.map((slug) => lab.find((c) => c.slug === slug)).filter(Boolean);
}

/** The Work case after this one, in the Work page's order; after the last, the first. Null when there is no other. */
export function nextCase(caseSlug, cards) {
  const work = workCards(cards);
  const i = work.findIndex((c) => c.slug === caseSlug);
  return i === -1 || work.length < 2 ? null : work[(i + 1) % work.length];
}

/** The Lab piece after this one, newest first; after the oldest, the newest. Null when there is no other. */
export function nextPiece(slug, cards) {
  const lab = labCards(cards);
  const i = lab.findIndex((c) => c.slug === slug);
  return i === -1 || lab.length < 2 ? null : lab[(i + 1) % lab.length];
}

/** A title as a heading shows it: one sentence goes without its full stop, and two or more keep theirs. */
export const headline = (title) => (/[.!?]\s/.test(title) ? title : title.replace(/\.$/, ''));

/** A figure in words: its value and what it measures ("−32% trading-agent leverage"), or the value alone. */
export const figureText = (f) => (f.label ? `${f.value} ${f.label}` : f.value);

/** Where a case was done, as a sentence says it: "Emirates and dnata, Dubai International Airport". */
export const whereWords = (c) => c.organisation.replace(' / ', ' and ');

/** A case's years as a sentence says them: "since 2026", "2023 to 2026" or "in 2025". */
export function whenWords(years) {
  const [from, to] = years.split('–');
  if (!to) return `in ${from}`;
  return to === 'now' ? `since ${from}` : `${from} to ${from.slice(0, 2)}${to}`;
}

const COUNT_WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve'];

/** A count that opens a sentence, in words up to twelve: "Three cases", "One case", "14 cases". */
export function countPhrase(n, noun) {
  const count = COUNT_WORDS[n] ?? String(n);
  return `${count} ${n === 1 ? noun : `${noun}s`}`;
}
