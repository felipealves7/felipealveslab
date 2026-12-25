// The facts of a Lab page in words: the line above its title, its title in two parts, and the day, the cost and the
// pull request in its notes. No network and no figure typed in: every value comes from the page's front matter.

/** The line of facts above a page's title: its kind, field, month, status where it isn't live, series, and whether its
 *  data is synthetic: "Research · Roads · Nov 2026 · The Human Variable". */
export const metaText = (card) => [card.kind, card.field, card.date, card.status === 'Live' ? null : card.status, card.series, card.synthetic && 'Synthetic data']
  .filter(Boolean).join(' · ');

/** A title of the form "Name: question?" as its name and the question, capitalised. Any other title is its own headline. */
export function splitTitle(title) {
  const m = /^([^:?]{2,40}): (.+\?)$/.exec(title);
  if (!m) return { name: null, headline: title };
  return { name: m[1], headline: `${m[2][0].toUpperCase()}${m[2].slice(1)}` };
}

/** The first sentence of a text, without its full stop: "US$0 a month. The page reads saved files." gives "US$0 a month". */
export function firstSentence(text) {
  const m = /^(.+?[.!?])(?=\s+[A-Z(])/.exec(text.trim());
  return (m ? m[1] : text.trim()).replace(/\.$/, '');
}

/** The number of a pull request from its address: ".../pull/57" gives 57. */
export function pullNumber(url) {
  const m = /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/pull\/(\d+)$/.exec(url ?? '');
  if (!m) throw new Error(`Not a pull request address: ${url}`);
  return Number(m[1]);
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "29 Oct 2026", from a date or a YYYY-MM-DD string, in UTC. */
export function dayLabel(value) {
  const d = value instanceof Date ? value : new Date(`${String(value).slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) throw new Error(`Not a date: ${value}`);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}
