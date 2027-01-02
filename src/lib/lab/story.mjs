// A Lab page told as a story (front matter format: story). Its Markdown holds the whole story as plain text:
// "## The story", a caption for the picture, then one ### heading and one paragraph for each step; then two to
// four questions, and "## If you want to check my work" with everything technical folded. readStory() takes the
// rendered page apart so StoryPage.astro can put the steps on the stage. scripts/check-content.mjs checks the
// same structure in the Markdown.

/** A title or a step's line, one sentence per line. A number stays on the same line as the word after it.
 *  @param {string} text */
export const sentenceLines = (text) => text.replace(/(?<=\d) (?=[a-z])/g, '\u00a0').split(/(?<=[.!?])\s+/);

const one = (html, what) => {
  const m = /^<p>([^]*?)<\/p>\s*$/.exec(html.trim());
  if (!m || m[1].includes('<p>')) throw new Error(`${what} is one paragraph`);
  return m[1];
};

/** The caption, the steps and the rows of a story page, from its rendered Markdown. */
export function readStory(html) {
  const parts = html.trim().split(/(?=<h2\b)/);
  if (!parts[0].startsWith('<h2') || parts.length < 4) throw new Error('A story page has "## The story", then its questions and its checks');
  const [stage, ...rows] = parts.map((part) => {
    const m = /^<h2 id="([^"]*)">([^]*?)<\/h2>([^]*)$/.exec(part);
    if (!m) throw new Error(`Not a section: ${part.slice(0, 60)}`);
    return { id: m[1], title: m[2], html: m[3].trim() };
  });
  const [caption, ...steps] = stage.html.split(/(?=<h3\b)/);
  return {
    caption: one(caption, 'The caption'),
    steps: steps.map((step) => {
      const m = /^<h3 id="[^"]*">([^]*?)<\/h3>([^]*)$/.exec(step);
      return { line: m[1], note: one(m[2], `The step "${m[1]}"`).replace(/(?<=\d) (?=MW\b)| (?=%)/g, '\u00a0') };
    }),
    rows,
  };
}

/** Data for an inline script tag: JSON that can't close the tag it sits in. */
export const inlineJson = (value) => JSON.stringify(value).replace(/</g, '\\u003c');
