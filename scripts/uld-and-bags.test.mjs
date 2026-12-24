// Two parts of the baggage case: /work/uld-planning with its "right total, wrong mix" explainer, and
// /work/bags-at-risk with its 40 flights shown two ways. The synthetic data, the counts the pages state, the
// markup and the scripts. They read the files and run each script against a small stand-in for the page; they do
// not build the site.
// Run: node --test scripts/uld-and-bags.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { CLASSES, FLIGHT, START, checkStart, classAt, countMix, gapText, mixLine, slotsFor } from '../src/lib/case-studies/uld-mix.mjs';
import { BAGS, STAGES, TRAVEL, buildFlights, checkFlights, groupByStage, isLate, stageAt, summary } from '../src/lib/case-studies/flights-by-stage.mjs';
import { RECORDS } from '../src/data/records.ts';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const words = (source) => source.replace(/^---[\s\S]*?---/, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const copy = (x) => JSON.parse(JSON.stringify(x));
const record = (slug) => RECORDS.find((r) => r.slug === slug);
const uld = { page: read('src/pages/work/uld-planning.astro'), component: read('src/components/UldMixPlanner.astro'), script: read('public/js/uld-mix.js'), css: read('public/css/case-uld.css') };
const bags = { page: read('src/pages/work/bags-at-risk.astro'), component: read('src/components/FlightsByStage.astro'), script: read('public/js/flights-by-stage.js'), css: read('public/css/case-bags.css') };

/** A small stand-in for the page: elements with attributes, children, a hidden flag, text and events. */
class El {
  constructor(attrs = {}, children = []) {
    this.hidden = 'hidden' in attrs;
    this.attrs = Object.fromEntries(Object.entries(attrs).filter(([k]) => k !== 'hidden' && k !== 'text'));
    this.textContent = attrs.text ?? '';
    this.children = [];
    this.parent = null;
    this.listeners = {};
    for (const c of children) this.appendChild(c);
  }
  getAttribute(name) { return name in this.attrs ? String(this.attrs[name]) : null; }
  setAttribute(name, value) { this.attrs[name] = String(value); }
  appendChild(child) {
    if (child.parent) child.parent.children.splice(child.parent.children.indexOf(child), 1);
    child.parent = this;
    this.children.push(child);
    return child;
  }
  *walk() { for (const c of this.children) { yield c; yield* c.walk(); } }
  querySelectorAll(selector) {
    const m = /^\[([\w-]+)\]$/.exec(selector);
    if (!m) throw new Error(`the stand-in reads [attribute] selectors only, not ${selector}`);
    return [...this.walk()].filter((n) => m[1] in n.attrs);
  }
  querySelector(selector) { return this.querySelectorAll(selector)[0] ?? null; }
  addEventListener(type, fn) { (this.listeners[type] ??= []).push(fn); }
  send(type, event = {}) { for (const fn of this.listeners[type] ?? []) fn({ currentTarget: this, preventDefault() {}, ...event }); }
  click() { assert.equal(this.hidden, false, 'a reader can only press a button that shows'); this.send('click'); }
  focus() { El.focused = this; }
}
const run = (script, root, attr) => vm.runInNewContext(script, { document: { querySelector: (s) => (s === `[${attr}]` ? root : null) }, window: {} });

// ---------- ULD planning: the synthetic flight ----------

test('the flight has the right number of ULDs and the wrong mix, and breaking a rule fails the check', () => {
  assert.equal(checkStart(CLASSES, START), true);
  const mix = countMix(CLASSES, START);
  assert.deepEqual([mix.needed, mix.registered, mix.pool], [6, 6, 0]);
  assert.deepEqual(mix.rows.map((r) => [r.id, r.needed, r.registered, r.short, r.extra]), [['economy', 4, 3, 1, 0], ['mixed', 2, 3, 0, 1]]);
  assert.equal(mixLine(mix), '6 of 6 ULDs registered, but the mix is wrong: economy is 1 short, mixed is 1 extra.');
  const breakers = {
    'its own number': (u) => { u[1].id = u[0].id; },
    'a slot holds one ULD': (u) => { u[1].at = u[0].at; },
    'the synthetic owner ZZ': (u) => { u[0].id = 'AKE 41207 EK'; },
    'unknown place': (u) => { u[0].at = 'cargo-1'; },
    'the total matches at the start': (u) => { u[5].at = 'pool'; },
    'the mix is wrong at the start': (u) => { u[5].at = 'economy-4'; },
  };
  for (const [message, breakIt] of Object.entries(breakers)) {
    const u = copy(START);
    breakIt(u);
    assert.throws(() => checkStart(CLASSES, u), new RegExp(message), message);
  }
  // It is the flight and the first ULD of the loader prototype on the hub.
  const prototype = read('data/aviation-platform/prototype.json');
  assert.ok(prototype.includes(`${START[0].id} for flight ${FLIGHT.number} to LHR, departs ${FLIGHT.departs}, Economy`));
});

/** The explainer as UldMixPlanner.astro draws it. */
function planner() {
  const unitEl = (u) => new El({ 'data-um-unit': '' }, [new El({ 'data-um-id': '', text: u.id }), new El({ 'data-um-act': '', hidden: '', text: 'Release' })]);
  const slotEl = (id, put) => {
    const u = START.find((x) => x.at === id);
    return new El({ 'data-um-place': id }, [new El({ 'data-um-open': '', ...(u ? { hidden: '' } : {}) }), ...(put ? [new El({ 'data-um-put': '', hidden: '' })] : []), ...(u ? [unitEl(u)] : [])]);
  };
  const mix = countMix(CLASSES, START);
  return new El({ 'data-um': '' }, [
    new El({ 'data-um-line': '', text: mixLine(mix) }),
    ...mix.rows.map((r) => new El({ 'data-um-class': r.id, 'data-um-needed': r.needed, 'data-um-name': r.name }, [new El({ 'data-um-registered': '', text: String(r.registered) }), new El({ 'data-um-gap': '', text: gapText(r) })])),
    new El({ 'data-um-total': '', text: '6' }),
    ...slotsFor(CLASSES).map((s) => slotEl(s.id, true)),
    slotEl('extra:mixed', false),
    new El({ 'data-um-place': 'pool' }, [new El({ 'data-um-open': '' })]),
    new El({ 'data-um-help': '' }),
    new El({ 'data-um-reset': '', hidden: '' }),
  ]);
}

test('the script moves the same six ULDs until the mix is right, and states every step as the data does', () => {
  const root = planner();
  run(uld.script, root, 'data-um');
  const q = (s) => root.querySelector(s);
  const place = (id) => root.querySelectorAll('[data-um-place]').find((p) => p.getAttribute('data-um-place') === id);
  const units = root.querySelectorAll('[data-um-unit]');
  const unit = (id) => units.find((u) => u.querySelector('[data-um-id]').textContent === id);
  const act = (u) => u.querySelector('[data-um-act]');
  // After every move, the page's words are the ones src/lib/case-studies/uld-mix.mjs gives for the same places.
  const agree = () => {
    const now = units.map((u) => ({ id: u.querySelector('[data-um-id]').textContent, at: u.parent.getAttribute('data-um-place') }));
    const mix = countMix(CLASSES, now);
    assert.equal(q('[data-um-line]').textContent, mixLine(mix));
    assert.equal(q('[data-um-total]').textContent, String(mix.registered));
    root.querySelectorAll('[data-um-class]').forEach((row, i) => {
      assert.equal(row.querySelector('[data-um-registered]').textContent, String(mix.rows[i].registered));
      assert.equal(row.querySelector('[data-um-gap]').textContent, gapText(mix.rows[i]));
    });
    assert.equal(units.length, START.length, 'no ULD appears or disappears');
    return mix;
  };
  agree();
  assert.ok(units.every((u) => !act(u).hidden) && !q('[data-um-reset]').hidden, 'the buttons show once the script runs');

  const extra = unit(START[5].id);
  assert.equal(act(extra).getAttribute('aria-label'), `Release ${START[5].id} to the pool`);
  act(extra).click();
  assert.equal(extra.parent, place('pool'));
  assert.equal(agree().registered, 5);
  assert.equal(place('economy-4').querySelector('[data-um-put]').hidden, true, 'no slot asks for a ULD before one is chosen');
  act(extra).click();
  assert.equal(act(extra).getAttribute('aria-pressed'), 'true');
  const ready = root.querySelectorAll('[data-um-put]').filter((b) => !b.hidden);
  assert.deepEqual(ready, [place('economy-4').querySelector('[data-um-put]')], 'only the open slot can take it');
  ready[0].click();
  assert.equal(extra.parent, place('economy-4'));
  assert.equal(El.focused, act(extra), 'the keyboard focus follows the ULD');
  assert.equal(agree().registered, 6);
  assert.equal(q('[data-um-line]').textContent, '6 of 6 ULDs registered, and the mix is right.');

  q('[data-um-reset]').click();
  assert.equal(extra.parent, place('extra:mixed'));
  assert.equal(q('[data-um-line]').textContent, mixLine(countMix(CLASSES, START)));

  // By dragging: only a ULD in the pool moves, and only to an open slot.
  const drag = (u, to) => { u.send('dragstart'); place(to).send('drop'); u.send('dragend'); };
  drag(extra, 'economy-4');
  assert.equal(extra.parent, place('extra:mixed'), 'a registered ULD goes to the pool first');
  act(extra).click();
  drag(extra, 'economy-1');
  assert.equal(extra.parent, place('pool'), 'a slot holds one ULD');
  drag(extra, 'economy-4');
  assert.equal(extra.parent, place('economy-4'));
  assert.deepEqual(agree().rows.map(gapText), ['matches', 'matches']);
});

test('the ULD page: the counts it states, its credits and its outcome', () => {
  const text = words(uld.page);
  const mix = countMix(CLASSES, START);
  const [economy, mixed] = mix.rows;
  assert.ok(text.includes(`needs ${economy.needed} economy ULDs and ${mixed.needed} mixed`));
  assert.ok(text.includes(`it has ${economy.registered} economy and ${mixed.registered} mixed`));
  assert.ok(text.includes(`economy ${gapText(economy)} and mixed ${gapText(mixed)}`));
  assert.deepEqual(record('uld-planning').artifact.panel.rows.map((r) => r.value), [String(economy.registered), String(mixed.registered)]);
  assert.match(text, /ULDs \(unit load devices, the containers loaded into the aircraft\)/);
  assert.match(text, /The pool and the slots filled in ahead of time were my ideas\. Dragging a ULD onto its slot was the business’s\./);
  // The plan is a count by class. Which ULD fills a slot is the team leader's call, on the floor.
  assert.match(text, /No plan can say which ULD will be the fourth economy one\. Only the team leader can decide that/);
  assert.match(text, /Only the ULD’s number is missing/);
  assert.match(text, /ULDs already registered stay (where|as) they are/);
  // Built and demoed, not live: the airlines' format was still being settled.
  assert.match(text, /built and demoed in August 2025/);
  assert.match(text, /Getting them into one format was still under way when I moved to Group Finance in March 2026/);
  assert.equal((uld.page.match(/<UldMixPlanner \/>/g) ?? []).length, 1);
  assert.match(uld.page, /css=\{\['case-uld'\]\}\s+script="uld-mix"/);
});

// ---------- Bags at risk: the synthetic flights ----------

const flights = buildFlights();

test('40 synthetic flights, five minutes apart, with the same late ones in both views', () => {
  assert.equal(checkFlights(flights), true);
  assert.equal(flights.length, 40);
  assert.deepEqual([flights[0].departs, flights.at(-1).departs], ['13:15', '16:30']);
  assert.equal(flights.find((f) => f.flight === FLIGHT.number).departs, FLIGHT.departs, 'the flight of the loader prototype');
  assert.deepEqual(buildFlights(), flights, 'the same flights every time');
  const s = summary(flights);
  const stages = groupByStage(flights);
  assert.deepEqual(stages.map((g) => g.name), ['Planning', 'Execution', 'Close-out', 'After departure']);
  assert.equal(stages.reduce((n, g) => n + g.flights, 0), flights.length, 'each flight is in one stage');
  assert.deepEqual(stages.flatMap((g) => g.late.map((f) => f.flight)).sort(), flights.filter(isLate).map((f) => f.flight));
  assert.equal(s.late + s.onTrack, flights.length);
  for (const g of stages) assert.ok(g.late.slice(0, g.critical).every((f) => f.status === 'Critical'), `${g.name}: critical comes first`);
  assert.deepEqual(['13:45', '13:50', '14:20', '15:50'].map((t) => stageAt(t)), ['departed', 'closeout', 'execution', 'planning']);
  assert.equal(s.stageLine, 'By stage: start at execution, where 5 flights have something late and 2 are critical.');
  assert.equal(s.listLine, 'As a list: 40 rows, and 30 of them need nobody.');
  const breakers = {
    'appears once': (f) => { f[1].flight = f[0].flight; },
    'synthetic code ZZ': (f) => { f[0].flight = 'EK 301'; },
    'follows from its departure': (f) => { f[0].stage = 'planning'; },
    'unknown status': (f) => { f[0].status = 'Fine'; },
    'says why': (f) => { f[0].status = 'Critical'; },
  };
  for (const [message, breakIt] of Object.entries(breakers)) {
    const f = copy(flights);
    breakIt(f);
    assert.throws(() => checkFlights(f), new RegExp(message), message);
  }
});

test('the connecting bags: one of each flag, and the critical one still makes it by the short route', () => {
  assert.deepEqual(BAGS.map((b) => [b.margin, b.flag]), [[35, 'On time'], [5, 'At risk'], [-10, 'Critical']]);
  for (const b of BAGS) assert.equal(b.margin, b.connection - TRAVEL.usual);
  const missed = BAGS.at(-1);
  assert.equal(missed.short, missed.connection - TRAVEL.short);
  assert.ok(missed.margin < 0 && missed.short > 0);
});

test('the script shows one view at a time, starting with the stages', () => {
  const button = (by) => new El({ 'data-fs-by': by, 'aria-pressed': by === 'stage' ? 'true' : 'false' });
  const root = new El({ 'data-fs': '' }, [
    new El({ 'data-fs-switch': '', hidden: '' }, [button('stage'), button('list')]),
    new El({ 'data-fs-view': 'stage' }), new El({ 'data-fs-view': 'list' }),
  ]);
  const shown = () => root.querySelectorAll('[data-fs-view]').filter((v) => !v.hidden).map((v) => v.getAttribute('data-fs-view'));
  assert.deepEqual(shown(), ['stage', 'list'], 'without a script both views show');
  run(bags.script, root, 'data-fs');
  assert.equal(root.querySelector('[data-fs-switch]').hidden, false);
  assert.deepEqual(shown(), ['stage']);
  const [byStage, asList] = root.querySelectorAll('[data-fs-by]');
  asList.click();
  assert.deepEqual(shown(), ['list']);
  assert.deepEqual([byStage, asList].map((b) => b.getAttribute('aria-pressed')), ['false', 'true']);
  byStage.click();
  assert.deepEqual(shown(), ['stage']);
});

test('the bags-at-risk page: its counts, who did the analysis, and how far the screen got', () => {
  const text = words(bags.page);
  assert.ok(text.includes(`${flights.length} rows to read`) && text.includes(`${STAGES.length} stages to compare`));
  assert.deepEqual(record('bags-at-risk').artifact.panel.rows.map((r) => r.value), [`${flights.length} rows`, `${STAGES.length} stages`]);
  assert.match(text, /It is a simplification: a usual time says nothing about today’s queue\./);
  assert.match(text, /A dnata analyst pulled a sample of bag journeys, and we worked through the travel times together in Excel/);
  assert.match(text, /The business approved it in July 2025, and it was demoed in September\./);
  assert.doesNotMatch(text, /Python|machine learning|\bmodel\b/i);
  assert.equal((bags.page.match(/<FlightsByStage \/>/g) ?? []).length, 1);
  assert.match(bags.page, /css=\{\['case-bags'\]\}\s+script="flights-by-stage"/);
});

// ---------- both ----------

test('both explainers are complete before a script runs, name their data as synthetic, and load nothing', () => {
  for (const [name, x] of Object.entries({ uld, bags })) {
    assert.match(x.component, /<p class="illustration-label"><strong>[^<]*synthetic flights?/, `${name}: the label says so`);
    assert.doesNotMatch(x.component, /<script/, 'the script comes once, from the page');
    assert.match(x.component, /aria-live="polite"|aria-pressed="true"/);
    assert.doesNotMatch(x.script, /\bfetch\b|XMLHttpRequest|import\s*\(|\bimport\s|createElement|\.src\s*=|innerHTML|eval\(/, name);
    assert.doesNotMatch(x.script, /=>|\blet\b|\bconst\b|`|\bclass\s+\w+\s*\{/, `${name}: plain ES5, like the site's other scripts`);
    assert.match(x.css, /-frame \[hidden\]\{display:none\}/, 'hidden stays hidden where the stylesheet sets display');
    assert.deepEqual(x.css.replace(/\/\*[^]*?\*\//g, '').match(/#[0-9a-f]{3,6}\b/gi) ?? [], [], `${name}: colours come from the tokens`);
    // Neither page names an internal system or measures the operation.
    assert.doesNotMatch(`${x.page}${x.component}`, /\bBELT\b|MADAR|4D BMS|Baggage 360|99\.9%|\b\d+\s+features\b/);
  }
  // Buttons that need the script stay hidden until it runs.
  assert.doesNotMatch(uld.component, /<button(?![^>]*\bhidden\b)/);
  assert.match(bags.component, /data-fs-switch hidden/);
  assert.equal(classAt('pool'), null);
});

test('the hub links both parts from its timeline', () => {
  const hub = read('src/pages/work/aviation-platform.astro');
  for (const slug of ['baggage-discovery', 'uld-planning', 'bags-at-risk']) {
    assert.ok(hub.includes(`href="/work/${slug}"`), slug);
    assert.equal(record(slug).parent, 'aviation-platform');
  }
});
