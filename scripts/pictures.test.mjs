// The pictures under the titles of the short pages, Work cases and Lab pages alike (src/lib/pictures/): each one draws
// its page's own data, the same on every build, once for a phone and once for a wide screen. The numbers a picture
// states are computed here from the data its page explains, and every class it wears is in public/css/base.css.
// Run: node --test scripts/pictures.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { payday, paydays } from '../src/lib/pictures/payday.mjs';
import { lists } from '../src/lib/pictures/lists.mjs';
import { six, sixes } from '../src/lib/pictures/six.mjs';
import { forty } from '../src/lib/pictures/forty.mjs';
import { stuck, stuckBag } from '../src/lib/pictures/stuck.mjs';
import { people, suitcase, PEOPLE } from '../src/lib/pictures/people.mjs';
import { permission } from '../src/lib/pictures/permission.mjs';
import { exam, publicScore } from '../src/lib/pictures/exam.mjs';
import { zero } from '../src/lib/pictures/zero.mjs';
import { runways } from '../src/lib/pictures/runways.mjs';
import { notices, week } from '../src/lib/pictures/notices.mjs';
import { PHONE, WIDE, at, el, steps, words } from '../src/lib/pictures/draw.mjs';
import { CUT, SIGNALS, buildParticipants, howOften, rankings } from '../src/lib/artifacts/risk-signals.mjs';
import { buildFlights, isLate } from '../src/lib/case-studies/flights-by-stage.mjs';
import { BAGS, FLIGHT as STUCK_FLIGHT } from '../src/lib/case-studies/flight-bags.mjs';
import { buildFlight, checkFlight } from '../src/lib/case-studies/one-flight.mjs';
import { OPENING_JARGON } from './check-content.mjs';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const json = (p) => JSON.parse(read(p));
const scores = json('data/ask-benchmark/2026-12/run.scores.json');
const spelling = json('data/ccee-pld/days-2025.json');
const lengths = json('data/airport-contract/runway-lengths.json');
const probe = json('data/sinalvo/figures.json');
// The Work cases draw synthetic data, or the people behind the research; the Lab pages draw real data.
const WORK = { payday, lists, six, forty, stuck, people, permission };
const LAB = { exam: exam(scores), zero: zero(spelling), runways: runways(lengths), notices: notices(probe) };
const PICTURES = { ...WORK, ...LAB };
const css = read('public/css/base.css');
const page = (slug) => read(`src/pages/work/${slug}.astro`);
const labPage = (slug) => read(`src/content/lab/${slug}.md`);
/** The words on a drawing. A calendar's days are its marks, not its words. */
const textOf = (svg) => [...svg.matchAll(/<text class="([^"]*)"[^>]*>([^]*?)<\/text>/g)].filter(([, is]) => !/\bp-day\b/.test(is)).map(([, , inner]) => inner.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim());
const count = (svg, mark) => svg.split(mark).length - 1;
const describe = (p) => (typeof p.description === 'function' ? p.description() : p.description);

test('every picture has its file, draws at two sizes, and comes out the same on every build', () => {
  const files = readdirSync(new URL('../src/lib/pictures/', import.meta.url)).filter((f) => f !== 'draw.mjs');
  assert.deepEqual(files.map((f) => f.replace(/\.mjs$/, '')).sort(), Object.keys(PICTURES).sort());
  for (const [name, p] of Object.entries(PICTURES)) {
    for (const [size, width] of [['phone', PHONE], ['wide', WIDE]]) {
      const svg = p[size]();
      assert.equal(svg, p[size](), `${name}: the ${size} drawing is the same twice`);
      assert.match(svg, new RegExp(`^<svg viewBox="0 0 ${width} \\d+" aria-hidden="true" focusable="false">`), `${name}: ${size}`);
      assert.doesNotMatch(svg, /NaN|undefined|Infinity|<script|<image|style=|(?:fill|stroke)="(?!url\(#)/, `${name}: ${size} is drawn in full, and coloured by the stylesheet`);
      assert.ok(svg.length < 40_000, `${name}: ${size} is ${svg.length} characters`);
    }
    const source = read(`src/lib/pictures/${name}.mjs`);
    assert.doesNotMatch(source, /Math\.random|new Date\((?!Date\.UTC\()|Date\.now/, `${name}: nothing by chance or by the clock`);
  }
});

test('a picture is described in words, and its labels need no legend: few, short and in everyday words', () => {
  for (const [name, p] of Object.entries(PICTURES)) {
    const description = describe(p);
    assert.ok(description.length >= 60 && description.length <= 420, `${name}: the description has ${description.length} characters`);
    if (name in LAB) assert.doesNotMatch(description, /\bsynthetic\b/i, `${name}: the data is real`);
    else if (name !== 'people') assert.match(description, /\bsynthetic\b/i, `${name}: the description says the data is synthetic`);
    for (const size of ['phone', 'wide']) {
      const labels = textOf(p[size]());
      assert.ok(labels.length <= 12 && (labels.length > 0 || name === 'people'), `${name}: ${labels.length} labels on the ${size} drawing`);
      for (const l of labels) {
        assert.ok(l.length <= 62, `${name}: "${l}" is long for a label`);
        for (const term of OPENING_JARGON) assert.ok(!new RegExp(`(^|\\W)${term}(\\W|$)`, 'i').test(l), `${name}: "${l}" uses "${term}"`);
      }
    }
  }
  // The two sizes say the same things.
  for (const [name, p] of Object.entries(PICTURES)) assert.deepEqual(textOf(p.phone()).sort(), textOf(p.wide()).sort(), `${name}: same labels at both sizes`);
});

test('the colours come from the tokens, and every class a picture wears is in the stylesheet', () => {
  const section = css.slice(css.indexOf('/* The picture under the title'));
  assert.ok(section.length > 500);
  assert.doesNotMatch(section.replace(/\/\*[^]*?\*\//g, ''), /#[0-9a-f]{3,6}\b|rgba?\(/i, 'only tokens');
  // Orange is the one thing the page is about: every orange rule belongs to a class that says so.
  for (const [, selector, body] of section.matchAll(/([^{}]+)\{([^{}]*--color-follow[^{}]*)\}/g)) assert.match(selector, /p-one|p-uld--wrong/, `${selector.trim()}: ${body}`);
  for (const [name, p] of Object.entries(PICTURES)) {
    for (const size of ['phone', 'wide']) {
      const svg = p[size]();
      const worn = new Set([...svg.matchAll(/class="([^"]+)"/g)].flatMap((m) => m[1].split(' ')));
      for (const c of worn) assert.ok(new RegExp(`\\.${c}(?![\\w-])`).test(section), `${name}: .${c} is in base.css`);
      assert.ok([...worn].some((c) => /^p-one|^p-uld--wrong$/.test(c)), `${name}: something on it is orange`);
    }
  }
  // Its motion is one line drawing itself, only on screens and only for readers who don't mind motion.
  assert.match(section, /@media screen and \(prefers-reduced-motion:no-preference\)\{\s*\.p-draw\{/);
  assert.equal((css.match(/animation:/g) ?? []).length, 1);
});

test('the frame shows the drawing that fits the screen, with one description and its caption', () => {
  const frame = read('src/components/LeadPicture.astro');
  assert.match(frame, /<div role="img" aria-label=\{description\}>/);
  assert.match(frame, /<div class="lead-picture-phone"><Fragment set:html=\{picture\.phone\(\)\} \/><\/div>\s*<div class="lead-picture-wide"><Fragment set:html=\{picture\.wide\(\)\} \/><\/div>/);
  assert.match(frame, /<figcaption>\{caption\}<\/figcaption>/);
  assert.match(css, /\.lead-picture-wide\{display:none\}/);
  assert.match(css, /@media \(min-width:820px\)\{[^@]*\.lead-picture-phone\{display:none\}\s*\.lead-picture-wide\{display:block\}/);
});

test('the kit rounds to a tenth, escapes words and falls softly from place to place', () => {
  assert.equal(at(1.26), '1.3');
  assert.equal(el('circle', { cx: 1.234, r: 2, class: null }), '<circle cx="1.2" r="2"/>');
  assert.equal(words(5, 6, 'A < B'), '<text class="p-words" x="5" y="6">A &lt; B</text>');
  assert.match(words(5, 6, ['One', 'Two'], { is: 'one big', anchor: 'end', leading: 9 }), /^<text class="p-words p-one p-big" x="5" y="6" text-anchor="end">One<tspan x="5" dy="9">Two<\/tspan><\/text>$/);
  assert.equal(steps([[0, 1], [10, 1]], 4), 'M0 1H10');
  assert.equal(steps([[0, 1], [10, 5]], 4), 'M0 1H6C8 1 8 5 10 5');
});

// ---------- what each picture says ----------

test('payday: one early payment moves every forecast after it, until the rule changes', () => {
  const { paid, expected, once, changed } = paydays();
  assert.equal(paid.length, 14);
  assert.deepEqual(paid.map((day, i) => [day, i]).filter(([day]) => day !== 25), [[22, once]], 'one month out of fourteen pays early');
  assert.ok(changed > once + 3, 'the rule changes some months later');
  // The old rule expects the early day in every month after it; the new one goes back to the usual day at once.
  expected.forEach((day, i) => assert.equal(day, i > once && i < changed ? 22 : 25, `month ${i + 1}`));
  assert.match(page('finance-forecasting'), /caption="Synthetic payroll, 14 months"/);
  assert.match(page('finance-forecasting'), /salaries went out three days early, once/);
});

test('lists: the company in nobody’s five comes first when the three lists are joined, and no tie decides it', () => {
  const all = rankings();
  assert.equal(all.length, 24);
  const one = all.filter((c) => c.hidden);
  assert.equal(one.length, 1);
  assert.deepEqual(one[0].ranks, { audit: 7, security: 6, dataChecks: 6, together: 1 });
  const rows = buildParticipants();
  const row = rows.find((r) => r.name === one[0].name);
  for (const s of SIGNALS) {
    const fifth = rows.map((r) => r[s.key]).sort((a, b) => b - a)[CUT - 1];
    assert.ok(row[s.key] < fifth, `${s.label}: its count is under the fifth highest, not level with it`);
  }
  for (const key of ['audit', 'security', 'dataChecks', 'together']) assert.deepEqual(all.map((c) => c.ranks[key]).sort((a, b) => a - b), Array.from({ length: 24 }, (_, i) => i + 1), `${key}: places 1 to 24, once each`);
  const labels = textOf(lists.phone());
  for (const l of ['7th', '6th', '1st', 'All three together']) assert.ok(labels.includes(l), l);
  assert.match(page('risk-analysis'), /This one is seventh on one list and sixth on the other two, so it’s in nobody’s top five\. Put the three lists together and it comes first\./);
  assert.match(page('risk-analysis'), /caption="24 synthetic companies"/);
  // The market is picked, so the page also says how often it happens in markets drawn at random.
  assert.deepEqual(howOften(), { markets: 10000, inFive: 1181, first: 6 });
});

test('six: the total is right and one class is one short', () => {
  const { needs, has, wrong, mix } = sixes();
  assert.deepEqual([needs.length, has.length, mix.needed, mix.registered], [6, 6, 6, 6]);
  const count = (list) => list.reduce((n, c) => ({ ...n, [c]: (n[c] ?? 0) + 1 }), {});
  assert.deepEqual(count(needs), { economy: 4, mixed: 2 });
  assert.deepEqual(count(has), { economy: 3, mixed: 3 });
  assert.equal(needs[wrong], 'economy');
  assert.equal(has[wrong], 'mixed');
  for (const size of ['phone', 'wide']) assert.equal((six[size]().match(/p-uld--wrong/g) ?? []).length, 1, 'one of the six is orange');
  assert.match(page('uld-planning'), /This one needed four for economy and two mixed\. Six were registered/);
});

test('forty: 30 flights need nobody, 7 need a look and 3 need somebody now', () => {
  const flights = buildFlights();
  const critical = flights.filter((f) => f.status === 'Critical');
  assert.deepEqual([flights.length, flights.filter((f) => !isLate(f)).length, flights.filter((f) => isLate(f) && f.status !== 'Critical').length, critical.length], [40, 30, 7, 3]);
  for (const size of ['phone', 'wide']) {
    const svg = forty[size]();
    assert.equal((svg.match(/class="p-one-disc"/g) ?? []).length, 3);
    assert.equal((svg.match(/class="p-dot p-dot--far"/g) ?? []).length, 30);
    // Each disc says what its own flight's line says, in fewer words.
    for (const f of critical) {
      const n = /^\d+/.exec(f.why)[0];
      assert.ok(textOf(svg).some((l) => l.startsWith(`${n} `)), `${f.why}: ${n} is on a disc`);
    }
  }
  assert.match(page('bags-at-risk'), /In this example, 30 of those flights need nobody\./);
  assert.match(page('bags-at-risk'), /the one with 18 bags nobody has loaded/);
});

test('stuck: twelve bags, one that goes in and never comes out, and one taken off again', () => {
  const bag = stuckBag();
  assert.equal(BAGS.length, 12);
  assert.equal(bag.entered, '14:48');
  assert.equal(BAGS.filter((b) => b.entered && !b.out).length, 1, 'only one is stuck');
  assert.equal(BAGS.filter((b) => b.off).length, 1, 'only one comes off');
  assert.equal(STUCK_FLIGHT.departs, '15:25');
  for (const size of ['phone', 'wide']) {
    const svg = stuck[size]();
    assert.equal((svg.match(/<path class="p-line"/g) ?? []).length, 11);
    assert.equal((svg.match(/class="p-one-line p-draw"/g) ?? []).length, 1);
    assert.ok(textOf(svg).join(' ').includes('In at 14:48. Never out.'));
  }
  assert.match(page('flight-status'), /The third went into the baggage system at 14:48/);
});

test('people: 116 figures, one for each person interviewed', () => {
  assert.equal(PEOPLE, 116);
  assert.equal(suitcase(12, 10).length, 116);
  assert.equal(suitcase(15, 8).length, 116);
  for (const size of ['phone', 'wide']) {
    // Each figure is a head and shoulders: two closed shapes in one path.
    const d = /class="p-people" d="([^"]+)"/.exec(people[size]())[1];
    assert.equal((d.match(/z/g) ?? []).length, 116 * 2);
  }
  assert.match(page('baggage-discovery'), /Every figure is somebody we interviewed\./);
});

test('permission: 180 bags, one refused by the scan and left behind', () => {
  const flight = buildFlight();
  assert.equal(checkFlight(flight), true);
  assert.equal(flight.length, 180);
  const refused = flight.filter((b) => !b.loaded);
  assert.equal(refused.length, 1);
  // The refused bag carries the tag that the prototype on the same page refuses as offloaded.
  const proto = JSON.parse(read('data/aviation-platform/prototype.json'));
  assert.ok(proto.screens.some((s) => /Baggage offloaded/.test(s.alt) && s.alt.includes(refused[0].tag)), `${refused[0].tag} is on the prototype's red screen`);
  assert.match(page('aviation-platform'), /caption="Synthetic flight ZZ 301, 180 bags"/);
});

test('exam: 60 answers twice, six of them right with the web and all of them with the files', () => {
  const [web, files] = [publicScore(scores, 'B'), publicScore(scores, 'D')];
  assert.deepEqual([web, files], [{ right: 6, of: 60 }, { right: 60, of: 60 }]);
  for (const size of ['phone', 'wide']) {
    const svg = LAB.exam[size]();
    assert.equal(count(svg, 'class="p-one-disc"'), web.right);
    assert.equal(count(svg, 'class="p-blank"'), web.of - web.right);
    assert.equal(count(svg, 'class="p-people"'), files.right);
    assert.deepEqual(textOf(svg), ['6', 'right, with the whole web to search', '60', 'right, with five files from the source']);
  }
  const md = labPage('ask-the-ledger');
  assert.match(md, /^title: "I gave an AI the whole internet\. It got 6 answers out of 60\."$/m);
  assert.match(md, /^caption: "One dot for each answer: 20 questions, asked three times each\. 4 December 2026"$/m);
  // The same answers make both columns of the table on the page.
  assert.ok(md.includes('With the web, 6 of 60 were right; with the files, 60 of 60.'));
});

test('zero: the 27 days the file writes with a zero in front, and every other day of 2025 as it is', () => {
  const days = (svg, is) => [...svg.matchAll(new RegExp(`<text class="p-words ${is}"[^>]*>(\\d+)</text>`, 'g'))].map((m) => m[1]);
  assert.equal(spelling.padded.length, 27);
  for (const [size, shown] of [['phone', 12 * 13], ['wide', 365]]) {
    const svg = LAB.zero[size]();
    const orange = days(svg, 'p-day p-one');
    assert.equal(orange.length, 27, `${size}: every one of them is on the drawing`);
    assert.deepEqual([...new Set(orange)], ['01', '02', '03', '04', '05', '06', '07', '08', '09']);
    assert.equal(orange.length + days(svg, 'p-day').length + days(svg, 'p-day p-faint').length, shown);
    assert.ok(days(svg, 'p-day').every((n) => !n.startsWith('0')));
    assert.deepEqual(textOf(svg), ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']);
  }
  assert.deepEqual([...new Set(spelling.padded.map((d) => d.slice(0, 7)))], ['2025-08', '2025-09', '2025-10'], 'the months its description names');
  assert.match(labPage('brazil-power-price-contract'), /^title: "For 27 days, Brazil’s power prices had an extra zero\. In the date\."$/m);
});

test('runways: six dots at zero, and one line for every 400 runways, to one scale', () => {
  const run = json('data/airport-contract/results.json').runs.filter((r) => !r.deliberate).at(-1);
  assert.equal(lengths.zero, run.checks.find((c) => c.id === 'runways.length_positive').failed, 'the picture and the last check found as many');
  assert.equal(lengths.zero, 6);
  for (const [size, width] of [['phone', PHONE], ['wide', WIDE]]) {
    const svg = LAB.runways[size]();
    assert.equal(count(svg, 'class="p-one-disc"'), 6);
    const lines = [.../class="p-line p-line--runway" d="([^"]+)"/.exec(svg)[1].matchAll(/M([\d.]+) [\d.]+H([\d.]+)/g)].map(([, a, b]) => b - a);
    assert.equal(lines.length, lengths.lengths.length);
    // Shortest first, and the ends of a line are as far apart as its runway is long, on one scale for all of them.
    const scale = lines.at(-1) / lengths.lengths[0];
    [...lengths.lengths].reverse().forEach((ft, i) => assert.ok(Math.abs(lines[i] - Math.max(1, ft * scale)) < 0.21, `${size}: ${ft} feet`));
    assert.ok(lines.at(-1) > width * 0.95, 'the longest fills the drawing');
    assert.deepEqual(textOf(svg), ['zero feet', `half are ${lengths.middle.toLocaleString('en-GB')} feet or shorter`]);
  }
  const md = labPage('airport-data-contract');
  const [year, month, day] = lengths.listed.split('-').map(Number);
  const listed = `${day} ${['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][month - 1]}`;
  assert.ok(md.includes(`caption: "One line for every ${lengths.every} runways, to one scale. OurAirports, ${listed} ${year}"`));
  // The list grows between the last check and the day the lengths were saved, and the page says by how many.
  const n = (v) => v.toLocaleString('en-GB');
  assert.equal(lengths.runways - run.rows.runways, 4);
  assert.ok(run.runDate.startsWith('2026-12-21'));
  assert.ok(md.includes(`It uses the list of ${listed}, four runways longer than the one checked on the 21st: ${n(lengths.runways)} in all. The ${n(lengths.runways - lengths.unknown - lengths.zero)} with a length are sorted by it, with one line for every ${lengths.every}. The six at zero are drawn on their own, and ${lengths.unknown} have no length at all.`));
});

test('notices: a dot for each notice of the week, and an orange one for each tender a customer could bid on', () => {
  const { all, open } = week(probe);
  assert.deepEqual([all, open], [24847, 87]);
  for (const [size, columns] of [['phone', 150], ['wide', 240]]) {
    const svg = LAB.notices[size]();
    assert.equal(count(svg, 'class="p-one-dot p-one-dot--tight"'), open);
    // The field is whole rows of dots and what is left over in the last one: as many cells as notices.
    const width = size === 'phone' ? PHONE : WIDE;
    const [, top, full, last, end] = /d="M0 ([\d.]+)H[\d.]+V([\d.]+)H([\d.]+)V([\d.]+)H0z"/.exec(svg).map(Number);
    const pitch = width / columns;
    const cells = Math.round((full - top) / pitch) * columns + Math.round(last / pitch);
    assert.equal(cells, all);
    assert.equal(Math.round((end - top) / pitch), Math.ceil(all / columns));
    for (const [, y] of svg.matchAll(/class="p-one-dot p-one-dot--tight" cx="[\d.]+" cy="([\d.]+)"/g)) assert.ok(Number(y) > top && Number(y) < end);
  }
  assert.match(read('src/pages/case-studies/sinalvo.astro'), /caption="Every public notice in Brazil from 1 to 7 November 2026, one dot each"/);
  assert.deepEqual([probe.probe.from, probe.probe.to], ['2026-11-01', '2026-11-07']);
});
