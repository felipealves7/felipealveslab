// "Same question, two answers" on /lab/ask-the-ledger: the benchmark's practice questions on public numbers, each with
// what one AI answered three times with the whole web and three times with the five files. The data is the run's own
// words and marks (data/ask-benchmark/2026-12/pairs.json, written by pipelines/ask-benchmark/export_pairs.py). Every
// question is in the page; it opens on the first, and public/js/ledger-pairs.js steps through the rest.

const escape = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const SIDES = [
  { key: 'web', name: 'With the whole web' },
  { key: 'files', name: 'With the five files' },
];

const answer = (said, right) => `<li class="${right ? 'pair-right' : 'pair-wrong'}">${escape(said)}<span class="visually-hidden">${right ? ', right' : ', wrong'}</span></li>`;

const side = ({ key, name }, { said, marks, words }) => `<div class="pair-side pair-side--${key}">
<p class="pair-name">${name}</p>
<ol class="pair-said">${said.map((s, i) => answer(s, marks[i])).join('')}</ol>
<details class="pair-words"><summary>In its own words</summary><blockquote>${escape(words)}</blockquote></details>
</div>`;

const HELP = '<p class="pair-help">A correlation of −1 is a perfect see-saw: when one goes up, the other goes down. At 0 the two have nothing to do with each other.</p>\n';

const pair = (q, i) => `<div class="pair"${i ? ' hidden' : ''}>
<p class="pair-question">${escape(q.question)}</p>
<p class="pair-key">The right answer: <b>${escape(q.right)}</b></p>
${/correlation/.test(q.right) ? HELP : ''}<div class="pair-sides">${SIDES.map((s) => side(s, q[s.key])).join('')}</div>
</div>`;

/** The piece, from pairs.json. */
export const pairsHtml = (data) => `<div class="pairs" data-pairs>
<p class="pairs-step">The other ${data.questions.length - 1} are in <code>data/ask-benchmark/2026-12/pairs.json</code>.</p>
${data.questions.map(pair).join('\n')}
<p class="pairs-note">A full dot is a right answer: the publishers' own number, give or take a small margin set before the test. Each question was asked three times.</p>
</div>`;
