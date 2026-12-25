// A Lab page on one short page (front matter format: short), laid out like a Work case: the answer in a few
// paragraphs beside the facts, one piece the reader can use where the page has one, and everything else folded.
// readShort() takes the rendered Markdown apart so ShortPage.astro can place its parts:
//   "## What I found"       the paragraphs; a ### heading after them starts the piece left open under them
//   any other ## heading    a fold, in the page's order
// scripts/check-content.mjs checks the same structure in the Markdown.

/** The few characters the renderer writes as entities, back as themselves: a fold's title is plain text. */
const plainText = (html) => html
  .replace(/<[^>]+>/g, '')
  .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
  .replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

/**
 * The words, the open piece and the folds of a short page, from its rendered Markdown.
 * @typedef {{ id: string, title: string, html: string }} Section
 * @param {string} html
 * @returns {{ words: string, open: Section | null, folds: Section[] }}
 */
export function readShort(html) {
  const parts = html.trim().split(/(?=<h2\b)/);
  if (!parts[0].startsWith('<h2') || parts.length < 4) throw new Error('A short page has "## What I found", then its folds');
  const [found, ...folds] = parts.map((part) => {
    const m = /^<h2 id="([^"]*)">([^]*?)<\/h2>([^]*)$/.exec(part);
    if (!m) throw new Error(`Not a section: ${part.slice(0, 60)}`);
    return { id: m[1], title: plainText(m[2]), html: m[3].trim() };
  });
  const [words, ...open] = found.html.split(/(?=<h3\b)/);
  if (open.length > 1) throw new Error('A short page leaves one piece open at most');
  const piece = open.length ? /^<h3 id="([^"]*)">([^]*?)<\/h3>([^]*)$/.exec(open[0]) : null;
  if (open.length && !piece) throw new Error(`Not a piece: ${open[0].slice(0, 60)}`);
  return {
    words: words.trim(),
    open: piece && { id: piece[1], title: plainText(piece[2]), html: piece[3].trim() },
    folds,
  };
}
