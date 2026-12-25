// Repository checks run by CI (job "test"). Zero dependencies.
// 1. Lab pages, data and pipelines must not mention employer names.
// 2. No tracked file may contain something that looks like a secret.
// 3. Every Lab page must contain its required sections, in order, and no other top-level section:
//    five for a career lab, six for a page in The Human Variable series (front matter series: human-variable).
//    A page told as a story (front matter format: story, in either series) has the story's own shape and
//    lengths instead: the story, two to four questions, and everything technical folded (storyProblems).
//    A short page (front matter format: short) has its words first, then folds of its own choosing, and the three
//    folds of the checks last (shortProblems).
// 4. No element id on a Lab page may repeat or equal a heading's anchor.
// 5. A page that leads with its finding states it in the front matter (finding) and opens in plain
//    words: a short opening, short sentences, at least one number and no jargon (openingProblems).
// 6. The site's sources (src/ and cv/) call synthetic data synthetic: never "made-up", "invented" or
//    "fake" (findDismissiveTerms).
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

export const EMPLOYER_TERMS = [/emirates/i, /dnata/i];

// Words that belittle work built on purpose. Synthetic data is named as synthetic, in Felipe's first person.
export const DISMISSIVE_TERMS = [/\bmade-up\b/i, /\binvent(?:ed|ing|s)?\b/i, /\bfake[ds]?\b/i];

export const SECRET_PATTERNS = [
  { name: 'Anthropic key', re: /sk-ant-[A-Za-z0-9_-]{10,}/ },
  { name: 'GitHub token', re: /\b(ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}\b/ },
  { name: 'GitHub fine-grained token', re: /github_pat_[A-Za-z0-9_]{20,}/ },
  { name: 'AWS access key id', re: /\bAKIA[0-9A-Z]{16}\b/ },
  { name: 'Slack token', re: /\bxox[baprs]-[A-Za-z0-9-]{10,}/ },
  { name: 'Private key block', re: /-----BEGIN (RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/ },
];

export const REQUIRED_HEADINGS = [
  '## What I found',
  '## See it',
  '## How I know',
  '## What could make this wrong',
  '## How it was built',
];

export const HUMAN_VARIABLE_HEADINGS = [
  '## The Provocation',
  '## What We Know',
  '## The Experiment',
  '## What Surprised Me',
  '## The Return',
  '## How it was built',
];

// A page told as a story: the story first and the checks last, with its questions between them.
export const STORY_HEADINGS = ['## The story', '## If you want to check my work'];

// What the checks fold away, in this order. Other folds may sit between them.
export const STORY_FOLDS = ['How I know', 'What could make this wrong', 'How it was built'];

// A short page: the words first, then folds, with the checks as the last three.
export const SHORT_FOLDS = ['## How I know', '## What could make this wrong', '## How it was built'];
export const SHORT_HEADINGS = ['## What I found', ...SHORT_FOLDS];

export const STORY_LIMITS = Object.freeze({
  minSteps: 5, maxSteps: 12, minQuestions: 2, maxQuestions: 4,
  captionWords: 45, lineWords: 12, noteWords: 30, answerWords: 100, sentenceWords: 32,
});

const frontMatterWord = (markdown, key) => {
  const fm = /^---\r?\n([\s\S]*?)\r?\n---/.exec(markdown);
  if (!fm) return null;
  const m = new RegExp(`^${key}:\\s*["']?([^"'#\\s]+)["']?\\s*(#.*)?$`, 'm').exec(fm[1]);
  return m ? m[1] : null;
};

/** The front matter's `series` value, or null. */
export const seriesOf = (markdown) => frontMatterWord(markdown, 'series');

/** The front matter's `format` value, or null. */
export const formatOf = (markdown) => frontMatterWord(markdown, 'format');

/** The headings a page must use, chosen by its format, then its series. */
export function headingsFor(markdown) {
  if (formatOf(markdown) === 'story') return STORY_HEADINGS;
  if (formatOf(markdown) === 'short') return SHORT_HEADINGS;
  return seriesOf(markdown) === 'human-variable' ? HUMAN_VARIABLE_HEADINGS : REQUIRED_HEADINGS;
}

/** The front matter's `finding` value, or null. */
export function findingOf(markdown) {
  const fm = /^---\r?\n([\s\S]*?)\r?\n---/.exec(markdown);
  if (!fm) return null;
  const m = /^finding:\s*"(.*)"\s*$/m.exec(fm[1]);
  return m ? m[1] : null;
}

// Words that belong further down the page, explained where they first appear, not in an opening.
export const OPENING_JARGON = [
  'regression', 'bootstrap', 'coefficient', 'confidence interval', 'p-value', 'statistically significant',
  'standard deviation', 'difference-in-differences', 'difference in differences', 'counterfactual',
  'stringency', 'subsystem', 'elasticity', 'granularity', 'heterogeneity', 'placebo', 'rate ratio',
  'fixed effects', 'semantic layer', 'MetricFlow', 'dbt', 'DuckDB', 'Parquet', 'ETL', 'schema', 'MWmed',
  'ISO week', 'OxCGRT', 'IBC-Br', 'FARS', 'OTP', 'KPI',
];

export const OPENING_LIMITS = Object.freeze({ minWords: 30, maxWords: 170, meanSentenceWords: 18, maxSentenceWords: 32 });

/** How a line or a block starts when it is a heading, a table, HTML, a list or a quotation, not a sentence. */
const NOT_PROSE = /^(#|\||<|[-*+] |\d+\. |>)/;

/** A panel the page fills in when it is built, such as the questions of Ask this lab. */
const PANEL = /^<div data-lab-chart="[\w-]+"><\/div>$/;

const plain = (line) => line
  .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
  .replace(/`([^`]*)`/g, '$1')
  .replace(/[*_]/g, '')
  .trim();

/** The opening of a page: the paragraphs after its first section heading, up to the first subheading,
 *  table, list, embed or block of HTML. */
export function opening(markdown, headings = headingsFor(markdown)) {
  const lines = proseLines(markdown);
  const at = lines.findIndex((l) => l.trimEnd() === headings[0]);
  if (at === -1) return '';
  const out = [];
  for (const line of lines.slice(at + 1)) {
    const t = line.trim();
    if (NOT_PROSE.test(t)) break;
    if (t) out.push(plain(t));
  }
  return out.join(' ');
}

const words = (text) => text.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w));

/** Sentences, split after . ! or ? (and a closing quotation mark or bracket) when a space and a capital,
 *  digit or opening quotation mark follow. */
export function sentences(text) {
  return text.split(/(?<=[.!?]["”’')]?)\s+(?=[\p{Lu}\p{N}"“'(])/u).map((x) => x.trim()).filter(Boolean);
}

/** What keeps an opening from reading plainly, in words a writer can act on. */
export function openingProblems(text, limits = OPENING_LIMITS) {
  const problems = [];
  const n = words(text).length;
  if (n < limits.minWords || n > limits.maxWords) problems.push(`the opening has ${n} words; keep it between ${limits.minWords} and ${limits.maxWords}`);
  const counts = sentences(text).map((x) => words(x).length).filter((c) => c > 0);
  if (counts.length) {
    const mean = counts.reduce((a, b) => a + b, 0) / counts.length;
    if (mean > limits.meanSentenceWords) problems.push(`the opening's sentences average ${mean.toFixed(1)} words; keep it to ${limits.meanSentenceWords} or fewer`);
    for (const x of sentences(text)) {
      const c = words(x).length;
      if (c > limits.maxSentenceWords) problems.push(`a sentence in the opening has ${c} words, more than ${limits.maxSentenceWords}: "${x.slice(0, 60)}…"`);
    }
  }
  if (!/\d/.test(text)) problems.push('the opening gives no number; give the one that matters, with its comparison');
  for (const term of jargonIn(text)) problems.push(`the opening uses "${term}"; explain it further down instead`);
  return problems;
}

const jargonIn = (text) => OPENING_JARGON.filter((term) => new RegExp(`(^|[^\\p{L}])${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}])`, 'iu').test(text));

/** The page's ## sections, each with its heading and the lines under it. */
function sectionsOf(markdown) {
  const sections = [];
  for (const line of proseLines(markdown)) {
    if (/^##\s/.test(line)) sections.push({ heading: line.trimEnd(), lines: [] });
    else sections.at(-1)?.lines.push(line);
  }
  return sections;
}

/** What keeps a short page from its shape, in words a writer can act on. */
export function shortProblems(markdown) {
  const problems = [];
  const sections = sectionsOf(markdown);
  const headings = sections.map((x) => x.heading);
  if (headings[0] !== SHORT_HEADINGS[0]) problems.push(`the page starts with "${SHORT_HEADINGS[0]}"`);
  if (headings.slice(-SHORT_FOLDS.length).join('\n') !== SHORT_FOLDS.join('\n')) problems.push(`the page's last three folds are ${SHORT_FOLDS.map((h) => `"${h}"`).join(', ')}, in this order`);
  if (problems.length) return problems;

  const lines = sections[0].lines.map((l) => l.trim());
  const open = lines.findIndex((l) => /^###\s/.test(l));
  const words = open === -1 ? lines : lines.slice(0, open);
  if (words.some((l) => NOT_PROSE.test(l))) problems.push('the words are plain paragraphs; tables, lists and embeds go in the open piece or in a fold');
  if (lines.filter((l) => /^###\s/.test(l)).length > 1) problems.push('one piece at most stays open under the words; the rest are folds');
  for (const heading of headings) if (/[*`[\]]/.test(heading)) problems.push(`the title of the fold "${heading}" is plain text`);
  return problems.concat(openingProblems(opening(markdown)));
}

/** What keeps a page told as a story from its shape and its lengths, in words a writer can act on. */
export function storyProblems(markdown, limits = STORY_LIMITS) {
  const problems = [];
  const sections = sectionsOf(markdown);
  const [first, last] = STORY_HEADINGS;
  if (sections[0]?.heading !== first) problems.push(`the page starts with "${first}"`);
  if (sections.at(-1)?.heading !== last) problems.push(`the page ends with "${last}"`);
  const [story, questions, checks] = [sections[0], sections.slice(1, -1), sections.at(-1)];
  if (problems.length) return problems;

  const count = (n, least, most, what) => { if (n < least || n > most) problems.push(`${what}: ${n}; keep it between ${least} and ${most}`); };
  const long = (text, most, what) => {
    const n = words(text).length;
    if (n > most) problems.push(`${what} has ${n} words; keep it to ${most} or fewer`);
    for (const x of sentences(text)) if (words(x).length > limits.sentenceWords) problems.push(`a sentence in ${what} has more than ${limits.sentenceWords} words: "${x.slice(0, 60)}…"`);
  };
  const paragraphs = (lines) => lines.join('\n').split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean);
  const told = [];
  const paragraph = (lines, most, what) => {
    const blocks = paragraphs(lines);
    if (blocks.length !== 1 || NOT_PROSE.test(blocks[0])) { problems.push(`${what} is one paragraph of plain text`); return; }
    told.push(plain(blocks[0].replace(/\s*\n\s*/g, ' ')));
    long(told.at(-1), most, what);
  };

  const steps = [{ title: null, lines: [] }];
  for (const line of story.lines) {
    if (/^###\s/.test(line)) steps.push({ title: plain(line.replace(/^###\s+/, '')), lines: [] });
    else steps.at(-1).lines.push(line);
  }
  const [caption, ...rest] = steps;
  paragraph(caption.lines, limits.captionWords, "the picture's caption");
  count(rest.length, limits.minSteps, limits.maxSteps, 'steps in the story');
  for (const step of rest) {
    told.push(step.title);
    long(step.title, limits.lineWords, `the line "${step.title}"`);
    paragraph(step.lines, limits.noteWords, `the text under "${step.title}"`);
  }
  if (!/\d/.test(told.join(' '))) problems.push('the story gives no number; give the one that matters, with its comparison');

  count(questions.length, limits.minQuestions, limits.maxQuestions, 'questions after the story');
  for (const { heading, lines } of questions) {
    if (!heading.endsWith('?')) problems.push(`"${heading}" is not a question; between the story and the checks, each ## heading asks what a reader would ask`);
    const blocks = paragraphs(lines);
    if (blocks.length > 1 && PANEL.test(blocks.at(-1))) blocks.pop();
    if (!blocks.length || blocks.some((x) => NOT_PROSE.test(x))) problems.push(`the answer to "${heading}" is plain paragraphs, with one of the page's panels under them at most; tables, lists and the rest belong in the checks`);
    told.push(plain(blocks.join(' ').replace(/\s*\n\s*/g, ' ')));
    long(told.at(-1), limits.answerWords, `the answer to "${heading}"`);
  }
  for (const term of jargonIn(told.join(' '))) problems.push(`the story or an answer uses "${term}"; explain it in the checks instead`);

  const folds = [...checks.lines.join('\n').matchAll(/<summary>(.*?)<\/summary>/g)].map((m) => m[1]);
  let from = 0;
  for (const fold of STORY_FOLDS) {
    const at = folds.indexOf(fold, from);
    if (at === -1) problems.push(`the checks have no fold "${fold}", or it is out of order`);
    else from = at + 1;
  }
  return problems;
}

const SKIP_DIRS = new Set(['.git', 'node_modules', 'dist', '.astro']);

export function findEmployerTerms(text) {
  return EMPLOYER_TERMS.filter((re) => re.test(text)).map((re) => re.source);
}

/** The dismissive words a text uses, as written, each once. */
export function findDismissiveTerms(text) {
  const found = new Set();
  for (const re of DISMISSIVE_TERMS) {
    const m = new RegExp(re.source, 'gi');
    for (const hit of text.matchAll(m)) found.add(hit[0].toLowerCase());
  }
  return [...found];
}

export function findSecrets(text) {
  return SECRET_PATTERNS.filter((p) => p.re.test(text)).map((p) => p.name);
}

// Lines outside fenced code blocks, so a "#" comment inside code is not read as a heading.
function proseLines(markdown) {
  const out = [];
  let fenced = false;
  for (const line of markdown.split(/\r?\n/)) {
    if (/^\s*(```|~~~)/.test(line)) { fenced = !fenced; continue; }
    if (!fenced) out.push(line);
  }
  return out;
}

// The anchor Astro gives a heading: github-slugger's rules for ASCII text. Lower case, punctuation
// removed, each space turned into a hyphen; a repeated anchor gets -1, -2 and so on.
// Only ASCII punctuation is removed here, so a heading with accented or other non-ASCII letters may get
// a different anchor from Astro than this predicts, and a clash on such a heading could be missed.
export function headingSlugs(markdown) {
  const occurrences = new Map();
  const slugs = [];
  for (const line of proseLines(markdown)) {
    const md = /^#{1,6}\s+(.+?)\s*#*\s*$/.exec(line);
    const html = /<h[1-6](?![^>]*\bid=)[^>]*>(.*?)<\/h[1-6]>/i.exec(line);
    const raw = md ? md[1] : html ? html[1].replace(/<[^>]+>/g, '') : null;
    if (raw === null) continue;
    const text = raw.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[`*]/g, '');
    const base = text.toLowerCase().replace(/[\0-\x1F!-,./:-@[-^`{-~]/g, '').replace(/ /g, '-');
    let slug = base;
    while (occurrences.has(slug)) {
      occurrences.set(base, occurrences.get(base) + 1);
      slug = `${base}-${occurrences.get(base)}`;
    }
    occurrences.set(slug, 0);
    slugs.push(slug);
  }
  return slugs;
}

// Element ids written on the page that clash with a heading's anchor or with each other.
// document.getElementById returns the first match, so a clash makes a script fill the wrong element.
export function idClashes(markdown) {
  const anchors = new Set(headingSlugs(markdown));
  const seen = new Set();
  const clashes = [];
  for (const line of proseLines(markdown)) {
    for (const m of line.matchAll(/\bid=["']([^"']+)["']/g)) {
      const id = m[1];
      if (anchors.has(id)) clashes.push(`id "${id}" is also a heading's anchor`);
      else if (seen.has(id)) clashes.push(`id "${id}" is used twice`);
      seen.add(id);
    }
  }
  return clashes;
}

// Top-level (##) sections other than the required ones. Subsections use ###.
export function extraSections(markdown, headings = headingsFor(markdown)) {
  return proseLines(markdown)
    .map((l) => l.trimEnd())
    .filter((l) => /^##\s/.test(l) && !headings.includes(l));
}

export function missingHeadings(markdown, headings = headingsFor(markdown)) {
  const lines = markdown.split(/\r?\n/).map((l) => l.trimEnd());
  const missing = [];
  let from = 0;
  for (const heading of headings) {
    const idx = lines.indexOf(heading, from);
    if (idx === -1) missing.push(heading);
    else from = idx + 1;
  }
  return missing;
}

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (SKIP_DIRS.has(name)) continue;
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

export function run(root) {
  const problems = [];
  const files = walk(root);
  const guarded = ['src/content/lab/', 'data/', 'pipelines/'];
  for (const file of files) {
    const rel = relative(root, file).split('\\').join('/');
    if (!/\.(md|mdx|astro|ts|js|mjs|json|ya?ml|csv|txt|py|sql|toml|html|css)$/i.test(rel)) continue;
    const text = readFileSync(file, 'utf8');
    if (rel !== 'scripts/check-content.mjs' && !rel.startsWith('scripts/')) {
      for (const s of findSecrets(text)) problems.push(`${rel}: looks like a secret (${s})`);
    }
    if (guarded.some((g) => rel.startsWith(g)) && !rel.endsWith('_template.md')) {
      for (const t of findEmployerTerms(text)) problems.push(`${rel}: mentions an employer term (${t})`);
    }
    if (rel.startsWith('src/') || rel.startsWith('cv/')) {
      for (const t of findDismissiveTerms(text)) problems.push(`${rel}: says "${t}"; call synthetic data synthetic, in the first person`);
    }
    if (rel.startsWith('src/content/lab/') && rel.endsWith('.md') && !rel.split('/').pop().startsWith('_')) {
      if (formatOf(text) === 'story') {
        for (const s of storyProblems(text)) problems.push(`${rel}: ${s}`);
      } else if (formatOf(text) === 'short') {
        for (const s of shortProblems(text)) problems.push(`${rel}: ${s}`);
      } else {
        const headings = headingsFor(text);
        for (const h of missingHeadings(text, headings)) problems.push(`${rel}: missing or out-of-order heading "${h}"`);
        for (const h of extraSections(text, headings)) problems.push(`${rel}: "${h}" is not one of this page's required sections; use a ### heading inside one`);
        for (const o of openingProblems(opening(text, headings))) problems.push(`${rel}: ${o}`);
      }
      for (const c of idClashes(text)) problems.push(`${rel}: ${c}; rename the element's id`);
      if (findingOf(text) === null) problems.push(`${rel}: the front matter needs a finding: the answer in one or two plain sentences`);
    }
  }
  return problems;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const problems = run(process.cwd());
  if (problems.length) {
    console.error('Repository checks failed:\n' + problems.map((p) => `- ${p}`).join('\n'));
    process.exit(1);
  }
  console.log('Repository checks passed.');
}
