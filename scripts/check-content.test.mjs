import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findEmployerTerms, findSecrets, missingHeadings, extraSections, REQUIRED_HEADINGS, headingSlugs, idClashes } from './check-content.mjs';

test('flags employer names, case-insensitively', () => {
  assert.deepEqual(findEmployerTerms('built with Emirates data').length, 1);
  assert.deepEqual(findEmployerTerms('a public airline dataset'), []);
});

test('flags secret-shaped strings', () => {
  assert.deepEqual(findSecrets('token ghp_' + 'a'.repeat(30)), ['GitHub token']);
  assert.deepEqual(findSecrets('nothing to see here'), []);
});

test('accepts a page with every heading in order', () => {
  const page = REQUIRED_HEADINGS.map((h) => `${h}\n\ntext`).join('\n\n');
  assert.deepEqual(missingHeadings(page), []);
  assert.deepEqual(extraSections(page), []);
});

test('reports a missing heading', () => {
  const page = REQUIRED_HEADINGS.filter((h) => h !== '## How it was built').join('\n\n');
  assert.deepEqual(missingHeadings(page), ['## How it was built']);
});

test('flags a top-level section that is not one of the five, but not a subsection or code', () => {
  const page = REQUIRED_HEADINGS.join('\n\n');
  assert.deepEqual(extraSections(`${page}\n\n## Notes\n`), ['## Notes']);
  assert.deepEqual(extraSections(`${page}\n\n### Notes\n`), []);
  assert.deepEqual(extraSections(`${page}\n\n\`\`\`md\n## Notes\n\`\`\`\n`), []);
});

test('reports headings out of order as missing', () => {
  const reversed = [...REQUIRED_HEADINGS].reverse().join('\n\n');
  assert.ok(missingHeadings(reversed).length > 0);
});

test('heading anchors follow the slug rules Astro uses', () => {
  const page = [
    '## The question',
    '### Ask your own question (live box)',
    '### Model scorecard',
    '### Model scorecard',
    '```sh',
    '# a comment inside code is not a heading',
    '```',
    '### Uses `ledger-api` and [a link](https://example.com)',
  ].join('\n');
  assert.deepEqual(headingSlugs(page), [
    'the-question',
    'ask-your-own-question-live-box',
    'model-scorecard',
    'model-scorecard-1',
    'uses-ledger-api-and-a-link',
  ]);
});

test('flags an element id that equals a heading anchor, as on the live page in October 2026', () => {
  const page = '### Model scorecard\n\n<div id="model-scorecard" class="ledger-demo"></div>';
  assert.deepEqual(idClashes(page), ['id "model-scorecard" is also a heading\'s anchor']);
});

test('flags an element id used twice and accepts distinct ids', () => {
  assert.deepEqual(idClashes('<div id="a"></div>\n<div id="a"></div>'), ['id "a" is used twice']);
  assert.deepEqual(idClashes('### Model scorecard\n\n<div id="model-scorecard-box"></div>\n<h3 id="recorded-session">Recorded session</h3>'), []);
});

test('a Human Variable page uses its six sections, in order', async () => {
  const { HUMAN_VARIABLE_HEADINGS, seriesOf } = await import('./check-content.mjs');
  const fm = '---\ntitle: "x"\nseries: "human-variable"\n---\n\n';
  const page = fm + HUMAN_VARIABLE_HEADINGS.map((h) => `${h}\n\ntext`).join('\n\n');
  assert.equal(seriesOf(page), 'human-variable');
  assert.deepEqual(missingHeadings(page), []);
  assert.deepEqual(extraSections(page), []);
  assert.deepEqual(missingHeadings(fm + REQUIRED_HEADINGS.join('\n\n')).length, HUMAN_VARIABLE_HEADINGS.length - 1);
  assert.deepEqual(extraSections(fm + HUMAN_VARIABLE_HEADINGS.join('\n\n') + '\n\n## The question\n'), ['## The question']);
  const swapped = [...HUMAN_VARIABLE_HEADINGS];
  [swapped[0], swapped[1]] = [swapped[1], swapped[0]];
  assert.ok(missingHeadings(fm + swapped.join('\n\n')).length > 0);
});

test('a page without a series keeps the five career-lab sections', async () => {
  const { seriesOf, headingsFor } = await import('./check-content.mjs');
  const page = '---\ntitle: "x"\nlane: "wildcard"\n---\n\n' + REQUIRED_HEADINGS.join('\n\n');
  assert.equal(seriesOf(page), null);
  assert.deepEqual(headingsFor(page), REQUIRED_HEADINGS);
  assert.deepEqual(missingHeadings(page), []);
  assert.deepEqual(extraSections('---\nseries: human-variable\n---\n' + REQUIRED_HEADINGS.join('\n\n')).length, 4);
});

test('a career lab uses the five sections that lead with the finding', async () => {
  const { headingsFor } = await import('./check-content.mjs');
  const page = '---\ntitle: "x"\nlane: "wildcard"\n---\n\n';
  assert.deepEqual(headingsFor(page), REQUIRED_HEADINGS);
  assert.deepEqual(REQUIRED_HEADINGS, ['## What I found', '## See it', '## How I know', '## What could make this wrong', '## How it was built']);
  const old = ['## The question', '## The live piece', '## Method and results', '## Known limits and running cost', '## How it was built'];
  assert.equal(missingHeadings(page + old.join('\n\n')).length, 4, 'the earlier shape no longer passes');
});

// A page told as a story, short but whole; each test breaks one thing in it.
const story = ({ series = '', caption = 'Every line is a day in 2026. Follow the orange one.', steps = 5, line = (i) => `Step ${i} happens.`, note = 'One short paragraph.', questions = ['Is it true?', 'So what?'], answer = 'It is, as far as I can tell.', folds = ['How I know', 'What could make this wrong', 'How it was built'], end = '' } = {}) => [
  `---\ntitle: "x"\n${series}format: "story"\nfinding: "x"\n---`,
  '## The story', caption,
  ...Array.from({ length: steps }, (_, i) => `### ${line(i + 1)}\n\n${note}`),
  ...questions.map((q) => `## ${q}\n\n${answer}`),
  '## If you want to check my work',
  ...folds.map((f) => `<details>\n<summary>${f}</summary>\n\n### Details\n\n| a | b |\n| --- | --- |\n\n- a bootstrap\n\n</details>`),
  end,
].filter(Boolean).join('\n\n');

test('a page told as a story has its own shape, in either series', async () => {
  const { formatOf, headingsFor, storyProblems, STORY_HEADINGS } = await import('./check-content.mjs');
  for (const series of ['', 'series: "human-variable"\n']) {
    const page = story({ series });
    assert.equal(formatOf(page), 'story');
    assert.deepEqual(headingsFor(page), STORY_HEADINGS);
    assert.deepEqual(storyProblems(page), []);
  }
  assert.equal(formatOf('---\ntitle: "x"\n---\n\nformat: story'), null, 'the format is read from the front matter');
  assert.deepEqual(storyProblems(story({ folds: ['How I know', 'What could make this wrong', 'What other people found', 'How it was built'] })), [], 'other folds may sit between the three');
});

test('each way a story can lose its shape is named', async () => {
  const { storyProblems } = await import('./check-content.mjs');
  const says = (page, re) => assert.ok(storyProblems(page).some((p) => re.test(p)), `${re} is not in: ${storyProblems(page).join(' / ')}`);
  says(story().replace('## The story', '## What I found'), /starts with "## The story"/);
  says(story({ end: '## Notes\n\ntext' }), /ends with "## If you want to check my work"/);
  says(story({ steps: 4 }), /steps in the story: 4; keep it between 5 and 12/);
  says(story({ steps: 13 }), /steps in the story: 13/);
  says(story({ questions: ['Is it true?'] }), /questions after the story: 1; keep it between 2 and 4/);
  says(story({ questions: ['Is it true?', 'The method'] }), /"## The method" is not a question/);
  says(story({ caption: '' }), /the picture's caption is one paragraph/);
  says(story({ note: 'One paragraph.\n\nAnd another.' }), /the text under "Step 1 happens\." is one paragraph/);
  says(story({ note: '- a list' }), /is one paragraph of plain text/);
  says(story({ answer: '| a | b |\n| --- | --- |' }), /the answer to "## Is it true\?" is plain paragraphs/);
  says(story({ caption: 'No figure here.', line: () => 'A step happens.' }), /the story gives no number/);
  says(story({ folds: ['How I know', 'How it was built'] }), /no fold "What could make this wrong"/);
  says(story({ folds: ['How it was built', 'How I know', 'What could make this wrong'] }), /no fold "How it was built", or it is out of order/);
});

test('a story stays short and plain: every length and every word of jargon outside the checks is caught', async () => {
  const { storyProblems } = await import('./check-content.mjs');
  const says = (page, re) => assert.ok(storyProblems(page).some((p) => re.test(p)), `${re} is not in: ${storyProblems(page).join(' / ')}`);
  const many = (n) => Array.from({ length: n }, () => 'word').join(' ');
  says(story({ caption: `${many(23)} 1. Word ${many(23)}.` }), /the picture's caption has 48 words; keep it to 45/);
  says(story({ line: () => `${many(13)}.` }), /the line "word .*" has 13 words; keep it to 12/);
  says(story({ note: `${many(15)}. Word ${many(15)}.` }), /the text under "Step 1 happens\." has 31 words; keep it to 30/);
  says(story({ answer: Array.from({ length: 6 }, () => `Word ${many(17)}.`).join(' ') }), /has 108 words; keep it to 100/);
  says(story({ answer: `${many(33)}.` }), /a sentence in the answer to "## Is it true\?" has more than 32 words/);
  says(story({ answer: 'The placebo agrees.' }), /uses "placebo"; explain it in the checks/);
  assert.deepEqual(storyProblems(story()).filter((p) => /bootstrap/.test(p)), [], 'the checks may use the word');
});

test('an answer on a story page may end with one of the page’s panels, and with nothing else that isn’t prose', async () => {
  const { storyProblems } = await import('./check-content.mjs');
  const panel = '<div data-lab-chart="ask"></div>';
  assert.deepEqual(storyProblems(story({ answer: `It is, as far as I can tell.\n\n${panel}` })), []);
  for (const answer of [panel, `${panel}\n\nThen words.`, `Words.\n\n${panel}\n\n${panel}`, 'Words.\n\n<iframe src="x"></iframe>']) {
    assert.ok(storyProblems(story({ answer })).some((p) => /is plain paragraphs, with one of the page's panels under them at most/.test(p)), answer);
  }
});

const WORDS = 'I counted them twice, and 12 of the 40 were empty. Somebody had filled them in once and never looked again.\n\nSo I check them every Monday now. The catch: a full one can still be wrong.';
const short = ({ words = WORDS, open = '### Try it\n\n| a | b |\n| --- | --- |', folds = ['## Did I look everywhere?'], checks = ['## How I know', '## What could make this wrong', '## How it was built'] } = {}) => [
  '---\ntitle: "x"\nformat: "short"\nfinding: "x"\n---',
  '## What I found', words, open,
  ...[...folds, ...checks].map((h) => `${h}\n\n### Details\n\n- a bootstrap`),
].filter(Boolean).join('\n\n');

test('a short page has its words first, one open piece at most, folds of its own choosing, and the three checks last', async () => {
  const { headingsFor, missingHeadings, shortProblems, SHORT_HEADINGS } = await import('./check-content.mjs');
  assert.deepEqual(headingsFor(short()), SHORT_HEADINGS);
  assert.deepEqual(missingHeadings(short()), []);
  for (const page of [short(), short({ open: '' }), short({ folds: [] }), short({ folds: ['## The 19 things I check', '## Did I look everywhere?'] })]) assert.deepEqual(shortProblems(page), []);

  const says = (page, re) => assert.ok(shortProblems(page).some((p) => re.test(p)), `${re} is not in: ${shortProblems(page).join(' / ')}`);
  says(short().replace('## What I found', '## The story'), /starts with "## What I found"/);
  says(short({ checks: ['## How I know', '## How it was built'] }), /last three folds are "## How I know", "## What could make this wrong", "## How it was built", in this order/);
  says(short({ checks: ['## What could make this wrong', '## How I know', '## How it was built'] }), /in this order/);
  says(`${short()}\n\n## Notes\n\ntext`, /in this order/);
  says(short({ words: `${WORDS}\n\n- a list` }), /the words are plain paragraphs/);
  says(short({ words: `${WORDS}\n\n<div data-lab-chart="x"></div>` }), /the words are plain paragraphs/);
  says(short({ open: '### One\n\ntext\n\n### Two\n\ntext' }), /one piece at most stays open/);
  says(short({ folds: ['## The `id` column'] }), /the title of the fold "## The `id` column" is plain text/);
  // The words are held to the same measure as any opening.
  says(short({ words: 'Too short, with 1 number.' }), /the opening has \d+ words; keep it between 30 and 170/);
  says(short({ words: WORDS.replace('12 of the 40', 'most of them') }), /gives no number/);
  says(short({ words: `${WORDS} The bootstrap agrees.` }), /uses "bootstrap"/);
});

test('the opening runs from the first heading to the first subheading, table, list or HTML, as plain text', async () => {
  const { opening } = await import('./check-content.mjs');
  const page = '## What I found\n\nFirst **bold** line with a [link](https://example.com).\nSame paragraph.\n\nSecond paragraph `code`.\n\n### What this changes\n\nNot in the opening.\n';
  assert.equal(opening(page), 'First bold line with a link. Same paragraph. Second paragraph code.');
  for (const stop of ['| a | b |', '- item', '1. item', '<details>', '> quote']) {
    assert.equal(opening(`## What I found\n\nKept.\n\n${stop}\n\nNot kept.\n`), 'Kept.', stop);
  }
  assert.equal(opening('## The question\n\nOld shape.\n'), '');
});

test('a plain opening passes, and each kind of problem is named', async () => {
  const { openingProblems, sentences, findingOf } = await import('./check-content.mjs');
  const good = 'US flights did not get more reliable in 2026. They got a little worse, and the number most people quote hid it. '
    + 'The average delay was 9.33 minutes in both years. Cancelled flights do not count in it, and cancellations rose from 1.57% to 2.20%. '
    + 'The drop is small enough to be normal ups and downs.';
  assert.deepEqual(openingProblems(good), []);
  assert.equal(sentences('It was 9.33 minutes. Then 7.72. "Quoted." Done').length, 4);
  assert.match(openingProblems('Too short, with 1 number.')[0], /has 5 words/);
  const long = `${'word '.repeat(40).trim()} 1. Short one.`;
  assert.ok(openingProblems(long).some((p) => /more than 32/.test(p)));
  assert.ok(openingProblems(long).some((p) => /average/.test(p)));
  assert.ok(openingProblems(good.replace(/\d/g, 'x')).some((p) => /no number/.test(p)));
  const jargon = openingProblems(`${good} A bootstrap of the subsystem data agrees.`);
  assert.ok(jargon.some((p) => /"bootstrap"/.test(p)) && jargon.some((p) => /"subsystem"/.test(p)));
  assert.deepEqual(openingProblems(`${good} The schemata of travel differ.`).filter((p) => /schema/.test(p)), [], 'a longer word that starts with a term is not the term');
  assert.equal(findingOf('---\ntitle: "x"\nfinding: "The answer, plainly."\n---\n'), 'The answer, plainly.');
  assert.equal(findingOf('---\ntitle: "x"\n---\n'), null);
});

test('synthetic data is called synthetic: dismissive words are found, ordinary ones are not', async () => {
  const { findDismissiveTerms, run } = await import('./check-content.mjs');
  assert.deepEqual(findDismissiveTerms('Made-up payroll, from the case'), ['made-up']);
  assert.deepEqual(findDismissiveTerms('six invented companies and a fake ledger'), ['invented', 'fake']);
  assert.deepEqual(findDismissiveTerms('My illustration, on synthetic payroll'), []);
  assert.deepEqual(findDismissiveTerms('Lighting and LED made up 40% of notices; the inventory was checked'), []);
  const problems = run(new URL('..', import.meta.url).pathname).filter((p) => p.includes('call synthetic data synthetic'));
  assert.deepEqual(problems, [], 'the site as it stands passes');
});
