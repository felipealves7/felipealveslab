// The pictures under the titles of the Work cases (src/lib/pictures/): each one draws its page's own data, the same
// on every build, once for a phone and once for a wide screen. The numbers a picture states are computed here from the
// same data the page's explainer uses, and every class it wears is in public/css/base.css.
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
import { PHONE, WIDE, at, el, steps, words } from '../src/lib/pictures/draw.mjs';
import { CUT, SIGNALS, buildParticipants, howOften, rankings } from '../src/lib/artifacts/risk-signals.mjs';
import { buildFlights, isLate } from '../src/lib/case-studies/flights-by-stage.mjs';
import { BAGS, FLIGHT as STUCK_FLIGHT } from '../src/lib/case-studies/flight-bags.mjs';
import { buildFlight, checkFlight } from '../src/lib/case-studies/one-flight.mjs';
import { OPENING_JARGON } from './check-content.mjs';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const PICTURES = { payday, lists, six, forty, stuck, people, permission };
const css = read('public/css/base.css');
const page = (slug) => read(`src/pages/work/${slug}.astro`);
const textOf = (svg) => [...svg.matchAll(/<text\b[^>]*>([^]*?)<\/text>/g)].map((m) => m[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim());
const describe = (p) => (typeof p.description === 'function' ? p.description() : p.description);

test('every picture has its file, draws at two sizes, and comes out the same on every build', () => {
  const files = readdirSync(new URL('../src/lib/pictures/', import.meta.url)).filter((f) => f !== 'draw.mjs');
  assert.deepEqual(files.map((f) => f.replace(/\.mjs$/, '')).sort(), Object.keys(PICTURES).sort());
  for (const [name, p] of Object.entries(PICTURES)) {
    for (const [size, width] of [['phone', PHONE], ['wide', WIDE]]) {
      const svg = p[size]();
      assert.equal(svg, p[size](), `${name}: the ${size} drawing is the same twice`);
      assert.match(svg, new RegExp(`^<svg viewBox="0 0 ${width} \\d+" aria-hidden="true" focusable="false">`), `${name}: ${size}`);
      assert.doesNotMatch(svg, /NaN|undefined|Infinity|<script|<image|style=|(?:fill|stroke)="/, `${name}: ${size} is drawn in full, and coloured by the stylesheet`);
      assert.ok(svg.length < 40_000, `${name}: ${size} is ${svg.length} characters`);
    }
    const source = read(`src/lib/pictures/${name}.mjs`);
    assert.doesNotMatch(source, /Math\.random|new Date\(|Date\.now/, `${name}: nothing by chance or by the clock`);
  }
});

test('a picture is described in words, and its labels need no legend: few, short and in everyday words', () => {
  for (const [name, p] of Object.entries(PICTURES)) {
    const description = describe(p);
    assert.ok(description.length >= 60 && description.length <= 420, `${name}: the description has ${description.length} characters`);
    if (name !== 'people') assert.match(description, /\bsynthetic\b/i, `${name}: the description says the data is synthetic`);
    for (const size of ['phone', 'wide']) {
      const labels = textOf(p[size]());
      assert.ok(labels.length <= 12, `${name}: ${labels.length} labels on the ${size} drawing`);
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
