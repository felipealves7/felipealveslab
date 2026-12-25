// The home page's subjects with their pieces, and the two ways on at the end of every piece's own page. The words come
// from src/data/home.ts, titles and addresses from the pieces' records (siteCards() in src/lib/records.mjs).
import { LINKED_FROM, MOST_PIECES, SHORTCUTS, SUBJECTS } from '../../data/home.ts';
import { headline } from '../records.mjs';

/** What would leave a piece out or show it twice. An empty list when the home page holds together. */
export function homeProblems(cards, { subjects = SUBJECTS, linkedFrom = LINKED_FROM, shortcuts = SHORTCUTS } = {}) {
  const problems = [];
  const listed = subjects.flatMap((s) => s.pieces.map((p) => p.slug));
  const slugs = new Set(cards.map((c) => c.slug));
  for (const slug of listed) if (!slugs.has(slug)) problems.push(`"${slug}" has no page`);
  for (const slug of new Set(listed.filter((s, i) => listed.indexOf(s) !== i))) problems.push(`"${slug}" is listed twice`);
  for (const c of cards) {
    const host = linkedFrom[c.slug];
    if (!listed.includes(c.slug) && !host) problems.push(`"${c.slug}" is neither on the home page nor in LINKED_FROM`);
    if (listed.includes(c.slug) && host) problems.push(`"${c.slug}" is on the home page, so it needs no other way in`);
    if (host && !listed.includes(host)) problems.push(`"${c.slug}" is linked from "${host}", which is not on the home page`);
  }
  if (listed.length > MOST_PIECES) problems.push(`${listed.length} pieces, and the most is ${MOST_PIECES}: take one out`);
  for (const s of subjects) {
    if (!s.pieces[0]?.text) problems.push(`${s.name}: its first piece is drawn large, so it needs a text`);
    for (const p of s.pieces.slice(1)) if (p.text) problems.push(`${s.name}: "${p.slug}" has a text that nothing shows`);
  }
  for (const s of shortcuts) if (!listed.includes(s.slug)) problems.push(`the shortcut "${s.word}" goes to "${s.slug}", which is not on the home page`);
  return problems;
}

/** One piece as the home page shows it. `own` is true for a piece done on my own rather than at work. */
const entry = (piece, card) => ({
  slug: card.slug,
  href: card.href,
  title: headline(piece?.title ?? card.title),
  own: card.world === 'lab',
  parent: card.parent ?? null,
  how: piece?.how ?? null,
  skills: piece?.skills ?? null,
  text: piece?.text ?? null,
});

/** The subjects in order, each with its pieces; the first piece of each is the large one. Throws on a broken list. */
export function homeSubjects(cards) {
  const problems = homeProblems(cards);
  if (problems.length) throw new Error(`src/data/home.ts:\n- ${problems.join('\n- ')}`);
  const bySlug = new Map(cards.map((c) => [c.slug, c]));
  return SUBJECTS.map((s) => ({ ...s, pieces: s.pieces.map((p) => entry(p, bySlug.get(p.slug))) }));
}

/** The shortcut's words with the address each one opens. */
export function shortcuts(cards) {
  return SHORTCUTS.map((s) => ({ ...s, href: cards.find((c) => c.slug === s.slug).href }));
}

/**
 * Two ways on from a piece: the next one in its subject, and the large piece of the next subject. A subject with one
 * piece gives the large pieces of the next two. After the last comes the first. A case told in parts lists its parts
 * itself, so its way on goes past them.
 * @returns {{ title: string, pieces: any[] }[]}
 */
export function waysOn(slug, cards) {
  const subjects = homeSubjects(cards);
  const home = LINKED_FROM[slug] ?? slug;
  const at = subjects.findIndex((s) => s.pieces.some((p) => p.slug === home));
  if (at === -1) throw new Error(`src/data/home.ts has no piece "${slug}"`);
  const { name } = subjects[at];
  const pieces = subjects[at].pieces.filter((p) => p.parent !== slug);
  const large = (n) => subjects[(at + n) % subjects.length].pieces[0];
  const i = pieces.findIndex((p) => p.slug === home);
  // A page reached only from another piece goes back to that piece first.
  const next = home === slug ? pieces[(i + 1) % pieces.length] : pieces[i];
  return next.slug === slug
    ? [{ title: 'Something else', pieces: [large(1), large(2)] }]
    : [{ title: `More about ${name.toLowerCase()}`, pieces: [next] }, { title: 'Something else', pieces: [large(1)] }];
}
