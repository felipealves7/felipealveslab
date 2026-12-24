// The Lab's bench (/lab) and the Lab pages' header, Lab notes and ending: the order and sizes of the
// pieces, the line of facts above each, the artifact each card shows from its saved results, the
// filter by kind that works with no JavaScript, and Lab notes from each page's own facts. They read
// the sources and the saved results; they do not build the site.
// Run: node --test scripts/lab-bench.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { RECORDS } from '../src/data/records.ts';
import { siteCards, labCards, kindCounts, nextPiece, LAB_KINDS } from '../src/lib/records.mjs';
import {
  LEAD, benchOrder, benchSizes, metaParts, metaText, splitTitle, firstSentence, pullNumber, dayLabel,
  pldChecks, airportRuns, ledgerScores, benchArtifacts, kindId,
} from '../src/lib/lab/bench.mjs';
import { DEFAULT_WORKERS_AI_MODEL } from '../pipelines/ledger-api/worker.mjs';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const json = (p) => JSON.parse(read(p));

// The Lab pages as the content collection gives them to a page: { id, data }, with the fields the
// cards read. Dates become UTC dates, as the schema's z.coerce.date() makes them.
function frontMatter(markdown) {
  const fm = /^---\r?\n([\s\S]*?)\r?\n---/.exec(markdown)?.[1] ?? '';
  const data = {};
  let parent = null;
  const value = (raw) => {
    const s = raw.trim().replace(/\s+#.*$/, '');
    if (/^".*"$/.test(s)) return JSON.parse(s);
    if (s === 'true' || s === 'false') return s === 'true';
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return new Date(`${s}T00:00:00Z`);
    return s;
  };
  for (const line of fm.split(/\r?\n/)) {
    if (!line.trim() || /^\s*#/.test(line)) continue;
    const nested = /^\s+([\w-]+):\s*(.*)$/.exec(line);
    if (nested && parent) { data[parent][nested[1]] = value(nested[2]); continue; }
    const top = /^([\w-]+):\s*(.*)$/.exec(line);
    if (top[2].trim() === '') { data[top[1]] = {}; parent = top[1]; } else { data[top[1]] = value(top[2]); parent = null; }
  }
  return data;
}
const ids = readdirSync(new URL('../src/content/lab/', import.meta.url)).filter((f) => f.endsWith('.md') && !f.startsWith('_')).map((f) => f.replace(/\.md$/, ''));
const entries = ids.map((id) => ({ id, data: frontMatter(read(`src/content/lab/${id}.md`)) }));
const cards = siteCards(entries);
const lab = labCards(cards);
const by = Object.fromEntries(lab.map((c) => [c.slug, c]));

const saved = {
  pld: json('data/ccee-pld/results.json'),
  airport: json('data/airport-contract/results.json'),
  ledgerEval: json('data/ledger-eval/results.json'),
  ledgerKeyword: json('data/ask-the-ledger/results.json'),
  benchmark: { scored: json('data/ask-benchmark/2026-12/run.scores.json'), rescored: json('data/ask-benchmark/2026-12/run.rescored.json') },
  aviationExternal: json('data/aviation-reliability/external.json'),
  power: json('data/power-by-hour/story.json'),
};
const artifacts = benchArtifacts({ ...saved, records: RECORDS });

test('the bench: the clock change leads, then the experiments newest first, then the ventures', () => {
  const order = benchOrder(lab);
  assert.equal(order[0].slug, LEAD);
  assert.equal(by[LEAD].title, 'Every March, the US loses an hour. And about 30 lives.');
  assert.deepEqual(order.map((c) => c.slug).sort(), lab.map((c) => c.slug).sort(), 'every piece once');
  const rest = order.slice(1);
  const firstVenture = rest.findIndex((c) => c.kind === 'Venture');
  assert.ok(firstVenture > 0, 'a venture is on the bench');
  assert.ok(rest.slice(firstVenture).every((c) => c.kind === 'Venture'), 'the ventures come after the experiments');
  for (const group of [rest.slice(0, firstVenture), rest.slice(firstVenture)]) {
    for (let i = 1; i < group.length; i += 1) assert.ok(group[i - 1].published >= group[i].published, `${group[i - 1].slug} is not older than ${group[i].slug}`);
  }
  assert.throws(() => benchOrder(lab.filter((c) => c.slug !== LEAD)), /lead piece/);
});

test('sizes: the first piece beside the lead on the tint, then rows of three, the last row filling twelve columns', () => {
  assert.deepEqual(benchSizes(0), []);
  assert.deepEqual(benchSizes(1), [{ size: 'small', span: 4 }]);
  assert.deepEqual(benchSizes(6).map((s) => s.span), [4, 4, 4, 4, 7, 5], 'as on the design board');
  assert.deepEqual(benchSizes(7).map((s) => s.span), [4, 4, 4, 4, 4, 4, 4]);
  assert.deepEqual(benchSizes(5).map((s) => s.span), [4, 4, 4, 4, 12]);
  for (let n = 1; n <= 20; n += 1) {
    const sizes = benchSizes(n);
    assert.equal(sizes.length, n);
    assert.deepEqual(sizes.map((s) => s.size), ['small', ...Array(n - 1).fill('standard')]);
    // The lead's eight columns and the first piece fill the first row; every later row fills twelve.
    let row = 0;
    for (const s of sizes.slice(1)) { row += s.span; if (row === 12) row = 0; assert.ok(row < 12, `${n} pieces: a row runs past twelve columns`); }
    assert.equal(row, 0, `${n} pieces: the last row is full`);
    assert.equal(8 + sizes[0].span, 12);
  }
  assert.throws(() => benchSizes(-1), /whole number/);
});

test('the line of facts above a piece, and what a phone leaves out of it', () => {
  const card = (over) => ({ kind: 'Research', field: 'Roads', date: 'Nov 2026', status: 'Live', series: null, synthetic: false, ...over });
  const phone = (c, o) => metaParts(c, o).filter((p) => !p.wide).map((p) => p.text).join(' · ');
  assert.equal(metaText(card({ series: 'The Human Variable' })), 'Research · Roads · Nov 2026 · Live · The Human Variable');
  assert.equal(phone(card({ series: 'The Human Variable' }), { lead: true }), 'Research · Roads · Nov 2026 · Live', 'the lead keeps Live; the series is on the page');
  assert.equal(phone(card({ field: 'Energy' })), 'Research · Energy · Nov 2026', 'a live piece drops Live');
  assert.equal(phone(card({ field: 'Energy', status: 'Building' })), 'Research · Energy · Building', 'a status other than Live stands in for the month');
  assert.equal(phone(card({ kind: 'Experiment', field: 'Finance', synthetic: true })), 'Experiment · Finance · Synthetic data', 'synthetic data is always named');
  assert.equal(metaText(by[LEAD]), 'Research · Roads · Nov 2026 · Live · The Human Variable');
  for (const c of lab) {
    const parts = metaParts(c);
    assert.deepEqual(parts.slice(0, 2).map((p) => p.text), [c.kind, c.field]);
    assert.ok(parts.slice(0, 2).every((p) => !p.wide), `${c.slug}: the kind and the field show on every screen`);
    if (c.synthetic) assert.ok(parts.some((p) => p.text === 'Synthetic data' && !p.wide), `${c.slug}: synthetic data is labelled on every screen`);
  }
});

test('headlines: a "Name: question?" title shows its name above the question; any other title stays whole', () => {
  assert.deepEqual(splitTitle('The lost hour: does the spring clock change cost lives on the road?'), { name: 'The lost hour', headline: 'Does the spring clock change cost lives on the road?' });
  assert.deepEqual(splitTitle(by[LEAD].title), { name: null, headline: by[LEAD].title });
  assert.deepEqual(splitTitle('Flight reliability: what an average delay hides'), { name: null, headline: 'Flight reliability: what an average delay hides' });
  assert.equal(splitTitle("Which demands bend? Brazil's power load in the 2020 lockdowns").name, null);
  for (const c of lab) {
    const { name, headline } = splitTitle(c.title);
    assert.equal(name ? `${name}: ${headline[0].toLowerCase()}${headline.slice(1)}` : headline, c.title, `${c.slug}: the headline is the title's own words`);
  }
});

test('Lab notes: the type, the data and its licence, the first sentence of the running cost and the pull request', () => {
  assert.equal(firstSentence('US$0 a month. The page reads saved files.'), 'US$0 a month');
  assert.equal(firstSentence('US$0 to start (10,000 neurons a day, read on 2026-10-29). Measured later.'), 'US$0 to start (10,000 neurons a day, read on 2026-10-29)');
  assert.equal(firstSentence('One sentence only.'), 'One sentence only');
  for (const { id, data } of entries) {
    const cost = firstSentence(data.runningCost);
    assert.ok(data.runningCost.startsWith(cost) && cost.length >= 10, `${id}: the running cost's first sentence`);
    assert.match(cost, /^US\$\d/, `${id}: the cost opens with its figure`);
    assert.match(read(`src/content/lab/${id}.md`), data.format === 'story' ? /^<summary>How it was built<\/summary>$/m : /^## How it was built$/m, `${id}: the full cost stays in How it was built`);
    assert.ok(pullNumber(data.builtBy) > 0, id);
  }
  assert.throws(() => pullNumber('https://example.com/pull/1'), /Not a pull request/);
  assert.equal(dayLabel('2026-10-29T08:15:50.497Z'), '29 Oct 2026');
  assert.equal(dayLabel(new Date('2026-11-17T00:00:00Z')), '17 Nov 2026');
  const page = read('src/pages/lab/[slug].astro');
  assert.match(page, /\['Data', `\$\{d\.synthetic \? 'Synthetic' : 'Public'\}, as recorded \$\{dayLabel\(d\.dataFreshness\)\}`\]/);
  assert.match(page, /\['Licence', d\.dataLicence\]/);
  assert.match(page, /\{ label: 'Cost', value: firstSentence\(d\.runningCost\) \}/);
  assert.match(page, /\{ label: 'Built in', value: `Pull request #\$\{pullNumber\(d\.builtBy\)\}`, href: d\.builtBy \}/);
  // The airport and flight pages keep the facts their result pieces listed, now in Lab notes only.
  assert.match(page, /\['Runs', 'Mondays, and after each change to the pipeline'\]/);
  assert.match(page, /\['Limit', 'It checks shape, ranges and links, not whether a name or a coordinate is right'\]/);
  assert.match(page, /\['Flights', flights \? `\$\{fmtInt\(flights\.flights\)\} scheduled, \$\{flights\.from\} to \$\{flights\.to\}` : ''\]/);
  assert.match(page, /\['Limit', 'It shows what changed, not why\. No airport or airline is blamed'\]/);
  for (const hero of ['AirportHero', 'AviationHero']) {
    assert.doesNotMatch(read(`src/components/${hero}.astro`), /<h1>|class="eyebrow"|class="a[hv]-facts"/, `${hero}: the Lab header has the title, Lab notes the facts`);
  }
  const notes = read('src/components/LabNotes.astro');
  assert.match(notes, /<aside class="lab-notes" aria-labelledby="lab-notes-title">/);
  assert.match(notes, /<div><dt>\{r\.label\}<\/dt><dd>/);
});

test('each card shows an artifact from its piece’s saved results, and the numbers agree with its answer', () => {
  for (const c of lab) {
    if (c.slug === LEAD) continue;
    assert.ok(artifacts[c.slug], `${c.slug}: give its card an artifact in benchArtifacts() in src/lib/lab/bench.mjs`);
  }
  // Brazil power price: one square per check of the contract, as many passed as the answer says.
  const squares = artifacts['brazil-power-price-contract'];
  assert.equal(squares.cells.length, saved.pld.contract.length);
  assert.equal(`${squares.cells.filter((x) => x.status === 'pass').length}/${squares.cells.length}`, by['brazil-power-price-contract'].answer.value);
  assert.equal(squares.text, `${squares.cells.filter((x) => x.status === 'pass').length} of ${squares.cells.length} checks passed`);
  // Ask the Ledger: the December benchmark's governed data scores the answer; the open web scores its label's figure.
  const bars = artifacts['ask-the-ledger'];
  const ledger = by['ask-the-ledger'];
  assert.equal(`${bars.rows[0].right}/${bars.total}`, ledger.answer.value);
  assert.equal(bars.rows[0].right, saved.benchmark.scored.setups.D.right);
  assert.equal(bars.rows[1].right, saved.benchmark.scored.setups.B.right);
  assert.match(ledger.answer.label, new RegExp(`With the open web: ${bars.rows[1].right}\\.`));
  assert.equal(ledgerScores(saved.ledgerEval, saved.ledgerKeyword).model.id, DEFAULT_WORKERS_AI_MODEL, 'the run scored is the live box’s model');
  assert.equal(bars.link.href, '/lab/ask-the-ledger#ask-your-own-question-live-box');
  assert.match(read('src/content/lab/ask-the-ledger.md'), /^### Ask your own question \(live box\)$/m, 'the link lands on the live box');
  // Flight reliability: the platforms from the check record.
  assert.deepEqual(artifacts['aviation-reliability'].links.map((l) => l.href), [saved.aviationExternal.tableau.url, saved.aviationExternal.kaggle.notebook.url]);
  // Airport contract: the runs saved with the page, and the rehearsed break.
  const runs = saved.airport.runs.filter((r) => r.deliberate === false).slice(-2).map((r) => `${dayLabel(r.runDate)} · ${r.status === 'pass' ? 'passed' : 'failed'}`);
  assert.deepEqual(artifacts['airport-data-contract'].lines, [...runs, 'A failure staged on purpose turns the gate red']);
  assert.ok(saved.airport.runs.some((r) => r.deliberate === true && r.status === 'fail'));
  // The lockdown study's main artifact is embedded on its page.
  assert.match(read('src/content/lab/brazil-lockdown-power-load.md'), /<iframe class="power-docs-live" src="\/lab-docs\/semantic-layer\//);
  // A story shows its own picture: every line a Tuesday of the saved file, the one it follows in orange.
  const drawing = artifacts['brazil-power-lunch-and-dinner'];
  assert.equal(drawing.type, 'drawing');
  assert.match(drawing.svg, /^<svg class="story-drawing" viewBox="0 0 400 200" role="img" aria-label="A landscape made of 306 lines/);
  assert.equal(drawing.svg.split('stroke="#D64224"').length, 2, 'one orange line');
  assert.doesNotMatch(drawing.svg, /<text|<script/);
  // A venture shows the line its record gives its artifact.
  for (const r of RECORDS.filter((x) => x.world === 'lab')) assert.deepEqual(artifacts[r.slug], { type: 'lines', lines: [r.artifact.label] });
  // Broken results are refused, not drawn.
  assert.throws(() => pldChecks({ ...saved.pld, contract: saved.pld.contract.slice(1) }), /every rule/);
  assert.throws(() => ledgerScores({ runs: [] }, saved.ledgerKeyword), /one complete run/);
  assert.throws(() => airportRuns({ runs: [] }), /not a rehearsal/);
});

test('/lab is built from the records: the lead with its chart, every other piece as a card, no figure typed in', () => {
  const page = read('src/pages/lab/index.astro');
  assert.match(page, /const \[lead, \.\.\.pieces\] = benchOrder\(lab\);/);
  assert.match(page, /<LabCard card=\{lead\} size="lead" span=\{8\} chart=\{chart\} legend="Line: an ordinary day · White: the work week after the change" note=\{lives\} \/>/);
  assert.match(page, /\{pieces\.map\(\(c, i\) => <LabCard card=\{c\} size=\{sizes\[i\]\.size\} span=\{sizes\[i\]\.span\} artifact=\{artifacts\[c\.slug\] \?\? null\} \/>\)\}/);
  assert.match(page, /const chart = await dstLeadFigure\(dst\);/);
  assert.match(page, /const lives = `About \$\{Math\.round\(dst\.main\.excessDeathsPerYear\)\} extra deaths a year\.`;/);
  const dst = json('data/dst-crashes/results.json');
  assert.ok(by[LEAD].summary.includes(`about ${Math.round(dst.main.excessDeathsPerYear)} extra deaths a year`), 'the lead’s line on lives is its finding’s');
  const standalone = (text) => new RegExp(`(?<![\\w.,])${text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w.,%])`);
  for (const c of lab) {
    assert.ok(!page.includes(c.title) && !standalone(c.answer.value).test(page), `${c.slug}: its title and answer come from its record`);
  }
  assert.match(page, /css=\{\['lab'\]\}/, 'tokens, base and lab.css only');
  assert.doesNotMatch(page, /\bscript="/, 'and no script');
  assert.match(page, /bodyClass="lab-page"/);
  assert.match(page, /The Human Variable: questions about how people actually behave, tested on data about many people\./);
  assert.match(page, /<h2 id="bench-agents-title">AI agents build this Lab\. I decide what ships\.<\/h2>/);
  const card = read('src/components/LabCard.astro');
  assert.match(card, /<h2 class="piece-title" id=\{id\}><a href=\{card\.href\}>\{headline\}<\/a><\/h2>/, 'the question is the headline');
  assert.match(card, /<span class="piece-value">\{card\.answer\.value\}<\/span>/, 'then the answer’s number');
});

test('the filter by kind works with no JavaScript: one radio button per kind with its count, and a rule in lab.css for each', () => {
  const page = read('src/pages/lab/index.astro');
  const css = read('public/css/lab.css');
  assert.match(page, /<input type="radio" name="kind" id="kind-all" value="all" checked \/>\n\s*<label for="kind-all">All \{lab\.length\}<\/label>/);
  assert.match(page, /<input type="radio" name="kind" id=\{`kind-\$\{kindId\(k\.kind\)\}`\} value=\{kindId\(k\.kind\)\} \/>/);
  assert.match(page, /<label for=\{`kind-\$\{kindId\(k\.kind\)\}`\}>\{k\.kind\} \{k\.count\}<\/label>/);
  assert.match(page, /<legend class="visually-hidden">Show<\/legend>/);
  for (const kind of LAB_KINDS) {
    assert.ok(css.includes(`.lab-bench:has(#kind-${kindId(kind)}:checked) .piece:not([data-kind="${kind}"])`), `lab.css hides the other pieces when ${kind} is picked`);
  }
  assert.match(css, /\.bench-filter input:focus-visible\+label\{outline:2px solid var\(--color-ink\);outline-offset:2px\}/, 'the focus ring shows on the picked label');
  assert.match(css, /\.bench-filter label\{[^}]*min-height:44px/, 'a full-size tap target on a phone');
  assert.match(read('src/components/LabCard.astro'), /data-kind=\{card\.kind\}/);
  assert.equal(kindCounts(cards).reduce((n, k) => n + k.count, 0), lab.length, 'All counts every piece');
  assert.throws(() => kindId('Case'), /not a Lab kind/);
});

test('every Lab page ends with the Work cases in its field and the next piece, newest first', () => {
  const page = read('src/pages/lab/[slug].astro');
  assert.match(page, /<LabHeader card=\{card\} answer=\{d\.answer\} finding=\{d\.finding \?\? d\.question\} notes=\{notes\} \/>/);
  assert.match(page, /const cases: \{ title: string; href: string \}\[\] = casesFor\(entry\.id\);/);
  assert.match(page, /<h2 id="lab-related-title">From my work in the same field<\/h2>/);
  assert.match(page, /\{cases\.map\(\(c\) => <li><a href=\{c\.href\}>\{c\.title\}<\/a><\/li>\)\}/, 'the case title only');
  assert.match(page, /const next = nextPiece\(entry\.id, cards\);/);
  assert.match(page, /\{next && <NextPiece card=\{next\} \/>\}/);
  const order = lab.map((c) => c.slug);
  order.forEach((slug, i) => assert.equal(nextPiece(slug, cards).slug, order[(i + 1) % order.length], `after ${slug}`));
  assert.equal(nextPiece('no-such-piece', cards), null);
  assert.equal(nextPiece(order[0], cards.filter((c) => c.world === 'work' || c.slug === order[0])), null, 'one piece has no next');
  const next = read('src/components/NextPiece.astro');
  assert.match(next, /<span class="lab-next-meta">Next · \{card\.kind\} · \{card\.field\}<\/span>/);
});

test('Lab pages load the Lab’s styles, not the old design’s, and no page script', () => {
  const slug = read('src/pages/lab/[slug].astro');
  const venture = read('src/pages/case-studies/sinalvo.astro');
  assert.match(slug, /const css = \['lab', /);
  for (const page of [slug, venture, read('src/pages/lab/index.astro')]) {
    assert.doesNotMatch(page, /'styles'|'responsive'|'enhancements'|'site-fixes'|'illustrations'/);
    assert.doesNotMatch(page, /\bscript="script"/);
    assert.match(page, /world="lab"/);
  }
});

test('the venture: the Lab header with its Venture label, its facts as Lab notes, its own sections kept', () => {
  const page = read('src/pages/case-studies/sinalvo.astro');
  assert.equal(by.sinalvo.kind, 'Venture');
  assert.equal(metaText(by.sinalvo), `Venture · Tenders · ${by.sinalvo.date} · Stopped`);
  assert.match(page, /<LabHeader card=\{card\} title="Testing a data product in a week, and deciding not to build it\." notes=\{notes\}>/);
  assert.match(page, /<p class="cs-wordmark" slot="kicker">sinalvo<span>\.<\/span><\/p>/);
  for (const [label, value] of [['Role', 'Product lead, directing AI agents'], ['Data', '360,217 public notices · 3 public finance sources'], ['Effort', 'About 20 hours in one week · no money spent'], ['Outcome', 'Stopped before build']]) {
    assert.ok(page.includes(`{ label: '${label}', value: '${value}' }`), `${label}: ${value}`);
  }
  assert.match(page, /css=\{\['lab', 'case-charts'\]\}/);
  assert.match(page, /bodyClass="lab-page lab-piece lab-venture"/);
  assert.doesNotMatch(page, /class="case-hero|class="case-facts/);
  for (const id of ['context', 'idea', 'approach', 'evidence', 'decision', 'what-changed', 'ownership', 'public-context', 'reflection']) {
    assert.match(page, new RegExp(`<section class="case-section[^"]*" id="${id}">`), `the ${id} section is kept`);
  }
});

test('lab.css: only ink on the Lab orange, the check states point at the tokens, and no olive or beige', () => {
  const css = read('public/css/lab.css').replace(/\/\*[^]*?\*\//g, '');
  assert.match(css, /\.piece--lead\{[^}]*background:var\(--color-lab-orange\);color:var\(--color-ink\)\}/);
  assert.match(css, /\.piece--lead \.piece-meta\{color:var\(--color-ink\)\}/);
  for (const name of ['pass', 'pass-bg', 'warn', 'warn-bg', 'fail', 'fail-bg', 'code-bg', 'code-ink']) {
    assert.match(css, new RegExp(`\\.lab-page\\{[^}]*--${name}:var\\(--color-[a-z-]+\\)`), `--${name} points at a token on Lab pages`);
  }
  for (const name of ['ink', 'soft', 'paper', 'paper2', 'cream', 'line', 'olive', 'olive2', 'serif', 'sans', 'mono']) {
    assert.doesNotMatch(css, new RegExp(`--${name}[:)]`), `the retired name --${name} is gone`);
  }
  assert.doesNotMatch(css, /#69715a|#4f5744|#f0eee8|#e7e3d9|#f8f6f0|#a9b096|105,\s*113,\s*90|240,\s*238,\s*232/i, 'no olive or beige');
  assert.doesNotMatch(css, /:root/, 'the Lab’s colours change on Lab pages only');
  assert.match(css, /@media \(max-width:719px\)\{\.piece-meta-wide,\.lab-meta-wide\{display:none\}\}/);
});
