// The Lab pages told as stories (front matter format: story). The words are in the page's Markdown, the picture
// in src/lib/stories/ and public/js/, so these tests hold the two together: a step in the picture for every step
// in the words, the same numbers in both, one orange, and a still that says it all with no JavaScript. The
// scripts run here against a stand-in for the page, with no browser. The figures on the power page are pinned to
// data/power-by-hour/ and the lockdown story's to data/power-lockdown/story.json; the clock page's are in
// scripts/dst-page.test.mjs, the lockdown page's other figures in scripts/power-page.test.mjs, and the flight page's in
// scripts/aviation-page.test.mjs. The dams' figures are in scripts/gsf-page.test.mjs.
// Run: node --test scripts/story-pages.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { formatOf, storyProblems } from './check-content.mjs';
import { STORY_PAGES, scene } from '../src/lib/stories/index.mjs';
import { spread } from '../src/lib/stories/landscape.mjs';
import { inlineJson, readStory, sentenceLines } from '../src/lib/lab/story.mjs';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const json = (p) => JSON.parse(read(p));
const POWER = 'brazil-power-lunch-and-dinner', CLOCK = 'spring-clock-change-road-deaths', WEEKEND = 'brazil-lockdown-power-load', FLIGHTS = 'aviation-reliability', DAMS = 'brazil-gsf';
const page = Object.fromEntries(STORY_PAGES.map((s) => [s, read(`src/content/lab/${s}.md`)]));
/** The steps of a page: what each one says, in order. */
const steps = (slug) => [...page[slug].slice(0, page[slug].indexOf('\n## ', page[slug].indexOf('## The story') + 5)).matchAll(/^### (.+)\n\n(.+)$/gm)].map(([, line, note]) => ({ line, note }));
const note = (slug, line) => steps(slug).find((s) => s.line === line)?.note ?? assert.fail(`no step: ${line}`);

// ---------- A stand-in for the page, so that a story's script runs without a browser ----------
/** A pen that draws nothing and remembers the dots it was asked for, each with its place and its colour. */
function pen() {
  let path = [], colour = '';
  const own = {
    dots: [],
    beginPath() { path = []; }, arc(x) { path.push(x); }, fill() { own.dots.push(...path.map((x) => [x, colour])); }, measureText: () => ({ width: 50 }),
    // A copy of another drawing, cut `width` device pixels wide: two for each pixel of the page.
    drawImage(from, x, y, width) { own.dots.push(...from.getContext().dots.filter(([at]) => at * 2 < width)); },
  };
  return new Proxy(own, { get: (t, name) => t[name] ?? (() => {}), set: (_, name, value) => { if (name === 'fillStyle') colour = value; return true; } });
}
const element = () => ({
  textContent: '', innerHTML: '', value: '', style: {}, attributes: {}, on: {}, children: [], offsetHeight: 20, offsetWidth: 60, offsetTop: 0,
  classList: { toggle() {} },
  get parentElement() { return (this.holder ??= element()); },
  setAttribute(k, v) { this.attributes[k] = String(v); },
  addEventListener(type, f) { this.on[type] = f; },
  replaceChildren(...c) { this.children = c; },
  getContext() { return (this.pen ??= pen()); },
});
/** The words the page puts on the pictures, as many elements as each group holds. */
const GROUPS = { 'story-axis': 3, 'story-week': 7, 'story-months': 5, 'story-names': 2, 'story-marks': 3, 'story-when': 2, 'story-average': 2 };
const DAM_GROUPS = { 'story-axis': 3, 'story-months': 8, 'story-names': 12, 'story-marks': 2, 'story-line-name': 3, 'story-numbers': 8, 'story-came': 8, 'story-gap': 1, 'story-was': 1, 'story-river': 4, 'story-pot': 3, 'story-tag': 2 };
const getComputedStyle = () => ({ fontFamily: 'sans-serif' });
const groups = (at, slug) => { for (const [id, n] of Object.entries(slug === DAMS ? DAM_GROUPS : GROUPS)) (at[id] ??= element()).children = Array.from({ length: n }, element); };
/** Runs a story's script and returns what it handed to the stage, the page's elements and its view. */
function play(slug, { W = 390, H = 760, wide = false } = {}) {
  const { script, data } = scene(slug), at = {}, found = (id) => (at[id] ??= element());
  const world = vm.createContext({ window: {}, document: { getElementById: found, createElement: element, body: {} }, getComputedStyle, matchMedia: () => ({ matches: false }), console });
  vm.runInContext(read('public/js/story.js'), world);
  found('story-data').textContent = JSON.stringify(data);
  found('story-answer-note').innerHTML = steps(slug).at(-1).note;
  groups(at, slug);
  const view = { W, H, wide, hair: 1, intro: 1, calm: true, dt: 16, x: pen(), cv: Object.assign(element(), { width: W * 2 }), night() {}, bottom: () => 150 };
  let stage = null, drawn = 0;
  world.window.Story = { ...world.window.Story, stage(s) { stage = s; view.steps = s.beats.map(element); s.size(view); return { view, reader: { on: true }, wake() { drawn += 1; } }; } };
  vm.runInContext(read(`public/js/${script}.js`), world);
  return { ...stage, view, at: (name) => found(`story-${name}`), drawn: () => drawn, Story: world.window.Story };
}
const plays = Object.fromEntries(STORY_PAGES.map((s) => [s, play(s)]));

// ---------- The format ----------
test('every page told as a story has a picture, and every picture a page', () => {
  const told = readdirSync(new URL('../src/content/lab/', import.meta.url)).filter((f) => f.endsWith('.md') && !f.startsWith('_') && formatOf(read(`src/content/lab/${f}`)) === 'story').map((f) => f.slice(0, -3));
  assert.deepEqual([...STORY_PAGES].sort(), told.sort());
  const route = read('src/pages/lab/[slug].astro');
  for (const slug of STORY_PAGES) {
    assert.deepEqual(storyProblems(page[slug]), [], slug);
    assert.ok(existsSync(new URL(`../public/js/${scene(slug).script}.js`, import.meta.url)), slug);
    assert.ok(route.includes(`'${slug}': 'lab-story'`), `${slug} loads the story's stylesheet`);
    assert.ok((/^skills: "(.+)"$/m.exec(page[slug])?.[1].split(', ').length ?? 0) >= 3, `${slug}: the tools and methods used, beside the checks`);
  }
  assert.throws(() => scene('ask-the-ledger'), /give it a picture in src\/lib\/stories/);
});

test('the picture has a step for every step in the words, and the reader’s turn comes last', () => {
  for (const slug of STORY_PAGES) {
    const { beats, keys, explore, end } = plays[slug], words = steps(slug);
    assert.equal(beats.length, words.length + 1, `${slug}: the title and ${words.length} steps`);
    assert.equal(keys.length, beats.length);
    assert.ok(beats.every((b, i) => i === 0 || b > beats[i - 1]) && end > beats.at(-1), `${slug}: one after the other`);
    assert.equal(explore, beats.length - 1);
    assert.match(words.at(-1).line, /^Your turn\. /);
    // Every key says the same things about the picture, so that it can move from one to the next.
    for (const k of keys) assert.deepEqual(Object.keys(k).sort(), Object.keys(keys[0]).sort());
  }
});

test('while the days go by, the words keep up, from the first Tuesday of the lockdown to the day on the page', () => {
  const p = plays[WEEKEND], k = steps(WEEKEND).findIndex((s) => /^Day \d+$/.test(s.line)) + 1, seen = new Map();
  const { weekend, days } = json('data/power-lockdown/story.json');
  assert.equal(p.at('year').textContent, `Day ${weekend.days}`, 'before the page moves, the day in the words');
  for (let q = p.beats[k]; q <= p.beats[k + 1]; q += 0.002) { p.words(k, q); seen.set(p.at('year').textContent, p.at('year-note').textContent); }
  assert.deepEqual([...seen.keys()], Array.from({ length: weekend.days - 3 }, (_, i) => `Day ${i + 4}`), 'every day once, in order');
  assert.equal(seen.get(`Day ${weekend.days}`).replace('\n', ' '), note(WEEKEND, `Day ${weekend.days}`));
  assert.equal(seen.get('Day 4'), 'Tuesday, 24 March.\nIt looked like a Saturday.');
  const first = days.findIndex(([d]) => d === weekend.from);
  for (const [name, text] of seen) assert.ok(text.endsWith(`a ${days[first + Number(name.slice(4)) - 1][1].replace(/^s/, 'S')}.`), `${name}: ${text}`);
  for (const other of p.beats.keys()) if (other !== k) { p.at('year').textContent = 'x'; p.words(other, p.beats[k] + 1); assert.equal(p.at('year').textContent, 'x', 'only that step changes the day'); }
});

test('while the years go by, the words keep up, and the first one is the year on the page', () => {
  const years = (slug, from, to) => {
    const p = plays[slug], k = steps(slug).findIndex((s) => /^\d{4}$/.test(s.line)) + 1, out = new Map();
    for (let q = from; q <= to; q += 0.01) { p.words(k, q); out.set(p.at('year').textContent, p.at('year-note').textContent); }
    const before = p.at('year').textContent;
    p.at('year').textContent = 'x';
    for (const other of p.beats.keys()) if (other !== k) p.words(other, from);
    assert.equal(p.at('year').textContent, 'x', `${slug}: only that step changes the year`);
    p.at('year').textContent = before;
    return out;
  };
  const power = years(POWER, plays[POWER].beats[8], plays[POWER].beats[9]);
  assert.deepEqual([...power.keys()], ['2021', '2022', '2023', '2024', '2025', '2026']);
  assert.equal(power.get('2021'), note(POWER, '2021'));
  const { years: saved } = json('data/power-by-hour/results.json');
  for (const y of saved) assert.equal(power.get(String(y.year)), y.year === 2026 ? `So far, only ${y.flatTuesdays} of its ${y.tuesdays} Tuesdays cost the same all day.` : `${y.flatTuesdays} of its ${y.tuesdays} Tuesdays cost the same all day.`);

  const clock = years(CLOCK, plays[CLOCK].beats[5], plays[CLOCK].beats[6]);
  const { springs, extra } = json('data/dst-crashes/story.json');
  assert.deepEqual([...clock.keys()], springs.change.map(String));
  assert.equal(clock.get('2007'), note(CLOCK, '2007'));
  assert.equal(clock.get('2008'), `${-Math.round(extra.change[1])} fewer people died than in a normal week.`);
  assert.equal(clock.get('2014'), 'The same as a normal week.');
});

test('the reader’s turn: the sun and the years say the hour, the price and the sun’s part', () => {
  const p = play(POWER), { rows } = scene(POWER).data, day = rows.findIndex((r) => r[0] === '2026-09-01');
  const set = (name, value) => { p.at(name).value = String(value); p.at(name).on.input(); };
  const said = () => [p.at('answer').textContent, p.at('answer-note').textContent];
  assert.equal(p.at('days').value, day, 'it starts on the day the story follows');
  set('hours', 12);
  assert.deepEqual(said(), ['At noon, that shower cost 5 cents.', 'Tuesday, 1 September 2026. The sun was making 46% of Brazil’s power.']);
  set('hours', 18);
  assert.deepEqual(said(), ['At 6 pm, that shower cost R$1.48.', 'Tuesday, 1 September 2026. No sun.']);
  set('days', 0); set('hours', 12);
  assert.match(said()[1], /^Tuesday, 5 January 2021\. Big solar farms were making \d+% of Brazil’s power\.$/, 'before April 2023 the operator counts only the big farms');
  assert.equal(p.at('hours').attributes['aria-valuetext'], said()[0]);
  assert.equal(p.at('days').attributes['aria-valuetext'], said()[1]);
  assert.equal(p.drawn(), 4, 'each one draws the picture again');
  // The sun is dragged on the picture itself, an hour for each twenty-fourth of its width.
  p.view.cv.setPointerCapture = () => {};
  p.view.cv.on.pointerdown({ clientX: (18.4 / 24) * 390, pointerId: 1 });
  assert.match(said()[0], /^At 6 pm, /);
  p.view.cv.on.pointermove({ clientX: -50, buttons: 1 });
  assert.match(said()[0], /^At midnight, /);
  assert.deepEqual(p.at('years').children.map((c) => c.textContent), ['2021', '2022', '2023', '2024', '2025', '2026']);
});

test('the reader’s turn: turning the clock back gives the hour back, and fewer springs are said as such', () => {
  const p = play(CLOCK), { facts, share } = json('data/dst-crashes/story.json');
  const said = () => [p.at('answer').textContent, p.at('answer-note').textContent];
  const key = (k) => p.at('clock').on.keydown({ key: k, preventDefault() {} });
  key('ArrowRight');
  assert.deepEqual(said(), [`${Math.round((facts.change.ratio - 1) * 100)}% more deaths.`, 'Monday to Friday, right after losing the hour, 17 springs, 2007 to 2024.']);
  assert.equal(p.at('clock').attributes['aria-valuenow'], '180');
  key('ArrowLeft');
  assert.deepEqual(said(), [`${-Math.round((facts.none.ratio - 1) * 100)}% fewer deaths.`, 'The same week of March with the hour left alone, 11 springs, 1996 to 2006.']);
  assert.equal(p.at('clock').attributes['aria-valuenow'], '120');
  assert.equal(p.at('clock').attributes['aria-valuetext'], '2:00, the hour left alone. 2% fewer deaths.');
  key('Enter');
  p.at('springs').value = '1'; p.at('springs').on.input();
  assert.deepEqual(said(), [`${Math.round(share.change[0] * 100)}% more deaths.`, 'Monday to Friday, right after losing the hour, the spring of 2007.']);
  assert.equal(p.at('tag').textContent, '+8%', 'the number on the picture');
  assert.equal(play(CLOCK, { W: 1440, H: 820, wide: true }).at('tag').textContent, '8% more');
});

test('the reader’s turn: every day of the strip says what it looked like, and what the calendar knows about it', () => {
  const p = play(WEEKEND), { days } = json('data/power-lockdown/story.json');
  const drag = (date) => { p.at('days').value = String(days.findIndex(([d]) => d === date)); p.at('days').on.input(); return [p.at('answer').textContent, p.at('answer-note').textContent]; };
  assert.equal(p.at('days').max, days.length - 1);
  assert.equal(days[p.at('days').value][0], '2020-04-14', 'it starts in the middle of it');
  assert.deepEqual(drag('2020-03-17'), ['It looked like a workday.', 'Tuesday, 17 March.']);
  assert.deepEqual(drag('2020-03-21'), ['It looked like a Saturday.', 'Saturday, 21 March. Day 1 of 74.']);
  assert.deepEqual(drag('2020-05-01'), ['It looked like a Sunday.', 'Friday, 1 May. Labour Day.']);
  assert.deepEqual(drag('2020-06-02'), ['It looked like a Saturday.', 'Tuesday, 2 June. Day 74 of 74.']);
  assert.equal(p.at('days').attributes['aria-valuetext'], 'Tuesday, 2 June. Day 74 of 74. It looked like a Saturday.');
  assert.deepEqual(drag('2020-06-03'), ['It looked like a workday.', 'Wednesday, 3 June.']);
  assert.equal(p.drawn(), 5, 'each one draws the picture again');
});

/** The flights left once every one at least `cut` minutes late is cancelled, counted here on their own. */
function leftAfter({ landed, delaySum, from, perMinute, after }, cut) {
  const late = perMinute.map((n, i) => [n, from + i]).filter(([, m]) => m >= cut);
  const gone = late.reduce((a, [n]) => a + n, after.flights), minutes = late.reduce((a, [n, m]) => a + n * m, after.sum);
  return { gone, mean: (delaySum - minutes) / (landed - gone) };
}

test('the reader’s turn: cancelling the latest flights moves the average, and says how many are gone', () => {
  const p = play(FLIGHTS), y = json('data/aviation-minutes/story.json').years[2026];
  const cut = (m) => { p.at('cut').value = String(m); p.at('cut').on.input(); return [p.at('answer').textContent, p.at('answer-note').textContent].map((text) => text.replaceAll('\u00a0', ' ')); };
  for (const [m, late] of [[15, '15 minutes'], [60, '1 hour'], [90, '1 hour 30 minutes'], [120, '2 hours'], [180, '3 hours']]) {
    const { gone, mean } = leftAfter(y, m), said = `${Math.abs(mean).toFixed(1)} minutes ${mean < 0 ? 'early' : 'late'}, on average.`;
    assert.deepEqual(cut(m), [said, `You cancelled ${gone.toLocaleString('en-US')} flights, all of them ${late} late or more. The number in the corner didn’t move.`]);
    assert.equal(p.at('cut').attributes['aria-valuetext'].replaceAll('\u00a0', ' '), cut(m).join(' '));
  }
  assert.ok(leftAfter(y, 15).mean < -9 && leftAfter(y, 180).mean < y.delaySum / y.landed, 'the average only gets better');
  // At the end of the ruler nothing is cancelled: the flights that landed, and the question as the page asks it.
  assert.deepEqual([cut(185)[0], p.at('answer-note').innerHTML], ['9.3 minutes late, on average.', steps(FLIGHTS).at(-1).note]);
  // And the number in the corner is right to stay: no flight on time is late enough for the handle to reach.
  const onTime = y.perMinute.reduce((a, n, i) => a + (y.from + i < 15 ? n : 0), y.before.flights);
  assert.equal(onTime, y.onTime);
  assert.equal(scene(FLIGHTS).data.kept, ((100 * onTime) / y.scheduled).toFixed(1));
});

test('on the ruler every dot is accounted for: the flights that landed in ink, the cancelled ones in orange', () => {
  const story = json('data/aviation-minutes/story.json'), { 2025: before, 2026: now } = story.years, thousandsOf = (n) => Math.round(n / 1000);
  for (const size of [{}, { W: 375, H: 553 }, { W: 1440, H: 820, wide: true }]) {
    const p = play(FLIGHTS, size);
    /** The dots of each colour in one moment of the picture, at rest. */
    const dots = (k, change = {}) => {
      p.view.x = pen(); p.size(p.view); p.draw({ ...p.keys[k], ...change }, p.view);
      const orange = p.view.x.dots.filter(([, colour]) => colour.startsWith(`rgba(${p.Story.ORANGE.day.join()}`)).length;
      return { ink: p.view.x.dots.length - orange, orange };
    };
    assert.deepEqual(dots(4), { ink: story.day.landed, orange: story.day.cancelled }, 'a dot for each flight of the day');
    assert.deepEqual(dots(5), { ink: thousandsOf(before.landed), orange: thousandsOf(before.cancelled) }, 'a dot for each thousand of 2025');
    assert.deepEqual(dots(6), { ink: thousandsOf(now.landed), orange: thousandsOf(now.cancelled) }, 'and of 2026');
    assert.deepEqual(dots(0), dots(6), 'the title’s picture is that one');
    for (const cut of [15, 60, 180]) {
      // A flight the reader cancels changes colour and place, and stays in the picture.
      const gone = thousandsOf(leftAfter(now, cut).gone);
      assert.deepEqual(dots(7, { cut }), { ink: thousandsOf(now.landed) - gone, orange: thousandsOf(now.cancelled) + gone }, `every flight ${cut} minutes late or more`);
    }
  }
  // The still shows as many.
  const still = scene(FLIGHTS).still, columns = [...still.matchAll(/M[\d.]+ [\d.]+v-([\d.]+)/g)], gap = Number(/stroke-dasharray="0 ([\d.]+)"/.exec(still)[1]);
  assert.equal(columns.reduce((n, [, tall]) => n + Math.round(Number(tall) / gap) + 1, 0), thousandsOf(now.landed));
});

test('the flight that has just landed is named beside the picture, and the pile of the months says which', () => {
  const p = play(FLIGHTS), { day } = json('data/aviation-minutes/story.json');
  const beside = (k, change) => { p.draw({ ...p.keys[k], ...change }, p.view); return p.at('when').children.map((c) => String(c.textContent)); };
  const last = day.flights.filter((f) => f[2] !== null).at(-1), [h, m] = last[0].split(':').map(Number);
  const landed = last[2] === 0 ? 'on time' : `${Math.abs(last[2])} min ${last[2] < 0 ? 'early' : 'late'}`;
  assert.deepEqual(beside(1), [`${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`, `to ${last[1]}, ${landed}`]);
  assert.deepEqual(beside(1, { day: 0 }), ['', ''], 'nothing before the first one is down');
  assert.deepEqual([beside(5), beside(6)], [['2025', 'January to August'], ['2026', 'January to August']]);
  assert.deepEqual(beside(7), [`${scene(FLIGHTS).data.kept}% on time`, 'counting the cancelled']);
});

/** Runs a story on the real stage, its drawing left out: scroll to a step, and read the picture once it has come to rest. */
function onStage(slug, { W = 390, H = 760 } = {}) {
  const { script, data } = scene(slug), at = {}, found = (id) => (at[id] ??= element()), frames = [];
  const root = { dataset: {}, classList: { remove() {} } }, body = { classList: { toggle() {}, remove() {} } };
  const world = vm.createContext({
    window: {}, document: { getElementById: found, createElement: element, body, documentElement: root, fonts: { ready: { then() {} } } },
    matchMedia: () => ({ matches: false }), devicePixelRatio: 1, addEventListener() {}, requestAnimationFrame: (f) => frames.push(f),
    ResizeObserver: class { observe() {} }, getComputedStyle, console,
  });
  vm.runInContext(read('public/js/story.js'), world);
  found('story-data').textContent = JSON.stringify(data);
  groups(at);
  Object.assign(found('story-stage'), { clientWidth: W, clientHeight: H, querySelectorAll: () => Array.from({ length: steps(slug).length + 1 }, element) });
  found('story-canvas').getContext = () => ({ setTransform() {} });
  let place = 0, picture = null, told = null, beats = null, time = 0;
  found('story').getBoundingClientRect = () => ({ top: -place * H * 0.8, bottom: 1e6 });
  const { stage } = world.window.Story;
  world.window.Story.stage = (s) => { ({ beats } = s); told = stage({ ...s, draw: (now) => { picture = { ...now }; } }); return told; };
  vm.runInContext(read(`public/js/${script}.js`), world);
  const rest = () => { for (let i = 0; frames.length; i++) { assert.ok(i < 5000, 'the picture comes to rest'); frames.shift()((time += 16)); } return picture; };
  return { beats, at: (name) => found(`story-${name}`), rest, scroll(p) { place = p; told.wake(); return rest(); } };
}

test('the reader’s turn: the picture answers a handle from the moment the handles are there', () => {
  // The words of the last step, and the handles, come a little before the picture has finished its way there.
  const clock = onStage(CLOCK), first = clock.beats.at(-1) - 0.41;
  clock.scroll(first - 0.02);
  assert.equal(clock.at('controls').inert, true, 'no handles before the last step');
  const before = clock.scroll(first);
  assert.equal(clock.at('controls').inert, false);
  assert.ok(before.turn < 0.01 && before.hand < 1, 'the picture is still on its way');
  clock.at('clock').on.keydown({ key: 'ArrowLeft', preventDefault() {} });
  const back = clock.rest();
  assert.deepEqual([back.turn, back.hr, back.others, back.was, back.hand], [1, 2, 0, 1, 1], 'the hour is given back, in the picture too');
  assert.match(clock.at('answer').textContent, /fewer deaths/);

  const power = onStage(POWER);
  power.scroll(power.beats.at(-1) - 0.41);
  power.at('hours').value = '18'; power.at('hours').on.input();
  power.at('days').value = '0'; power.at('days').on.input();
  const evening = power.rest();
  assert.deepEqual([evening.h, evening.F, evening.sel, evening.hand], [18, 0, 0, 1], 'the sun and the Tuesday are the reader’s');

  // The one day that is orange is a day of the long weekend, and the lights are down only while it lasts.
  const weekend = onStage(WEEKEND);
  weekend.scroll(weekend.beats.at(-1));
  const on = (i) => { weekend.at('days').value = String(i); weekend.at('days').on.input(); const s = weekend.rest(); return [s.day, s.long, s.dark]; };
  assert.deepEqual([on(15), on(18), on(19), on(92), on(93)], [[15, 0, 0], [18, 0, 0], [19, 1, 1], [92, 1, 1], [93, 0, 0]]);
});

test('the picture’s pile and the slider count the same springs', () => {
  const { lines, springs, facts } = json('data/dst-crashes/story.json');
  const kept = (k) => k === 1 || (k <= 48 ? k % 2 === 0 : k % 8 === 0);
  const front = /const frontOf = \(springs\) => (\d+) \+ (\d+) \* \(springs - 1\);/.exec(read('public/js/story-clock.js')).slice(1).map(Number);
  for (const set of ['change', 'none']) springs[set].forEach((_, i) => {
    const units = facts[set].states * (i + 1), line = Array.from({ length: units }, (_, u) => u + 1).filter(kept).length - 1;
    assert.equal(front[0] + front[1] * i, line, `${set}, spring ${i + 1}`);
    assert.ok(line < lines[set].length);
  });
});

// ---------- The drawing ----------
test('lines are smooth and never go past the hours they join', () => {
  const { smooth, at } = plays[POWER].Story;
  for (const v of [[57, 57, 57, 1611, 60, 57], [0, 1, 2, 3], [5, 5, 5], [1, 0, 1, 0]]) {
    const c = smooth(v);
    v.forEach((x, h) => assert.equal(at(c, h), x));
    for (let h = 0; h <= v.length - 1; h += 0.05) {
      const k = Math.min(v.length - 2, Math.floor(h)), y = at(c, h);
      assert.ok(y >= Math.min(v[k], v[k + 1]) - 1e-9 && y <= Math.max(v[k], v[k + 1]) + 1e-9, `${v} at ${h}`);
    }
    // The still draws the same curve.
    spread(v, v.length * 10).forEach((y, j) => assert.ok(Math.abs(y - at(c, j / 10 - 0.5)) < 1e-9, `${v}, step ${j}`));
  }
});

test('a line behind a higher one is hidden, and one that stands above it shows', () => {
  const { horizon } = plays[POWER].Story, land = horizon();
  land.size(4);
  const draw = (v, y) => { const path = []; const P = { moveTo: (a, b) => path.push(['M', a, b]), lineTo: (a, b) => path.push(['L', a, b]) }; land.line([P, P], v, y, 10, 4); return path; };
  land.clear();
  assert.deepEqual(draw([0, 0, 0, 0, 0], 100), [['M', 0, 100], ['L', 0, 100], ['L', 4, 100]], 'a flat line takes no point for each step');
  assert.deepEqual(draw([-1, -1, -1, -1, -1], 100), [], 'below it: hidden');
  const peak = draw([0, 0, 2, 0, 0], 95);
  assert.ok(peak.some(([, a, b]) => a === 2 && b === 75), 'its peak shows');
  assert.deepEqual(draw([0, 0, 1, 0, 0], 95.5).filter(([, a]) => a === 2), [], 'and hides the smaller one behind it');
});

test('orange is one colour on a page, the site’s own by day: the same two values in the script, the stylesheet and the stills', () => {
  const hex = (c) => `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`.toUpperCase();
  const { day, night } = plays[POWER].Story.ORANGE, css = read('public/css/lab-story.css');
  assert.ok(css.includes('.story-page{--story-orange:var(--color-follow)}'));
  assert.match(read('public/css/tokens.css'), new RegExp(`--color-follow: ${hex(day)};`));
  assert.ok(css.includes(`.story-page.story-night{--story-orange:${hex(night)}}`));
  assert.ok(scene(POWER).still.includes(`stroke="${hex(day)}"`), 'the power story is told by day');
  assert.ok(scene(CLOCK).still.includes(`stroke="${hex(night)}"`), 'the clock story by night');
  assert.equal(scene(WEEKEND).still.split(`stroke="${hex(day)}"`).length - 1, 12, 'the long weekend runs over twelve weeks of the calendar, and nothing else is orange');
  assert.equal(scene(POWER).still.split(`stroke="${hex(day)}"`).length, 2, 'one day is followed');
  assert.deepEqual([...scene(FLIGHTS).still.matchAll(new RegExp(`<(\\w+)[^>]*${hex(day)}`, 'g'))].map((m) => m[1]), ['path', 'text'], 'the cancelled flights and their number');
  // Where the screen is taller than the stage, the stylesheet carries the picture's own ground on under it.
  const ground = (selector) => new RegExp(`^${selector}\\{--story-ground:(#[0-9A-F]{6})\\}$`, 'm').exec(css)[1];
  for (const [script, selectors] of [['story-power', ['\\.story', '\\.story-night \\.story']], ['story-clock', ['\\.story-clock-scene', '\\.story-night \\.story-clock-scene']]]) {
    const light = /const LIGHT = ramp\(\[([^]*?)\]\);/.exec(read(`public/js/${script}.js`))[1];
    for (const s of selectors) assert.match(light, new RegExp(`'${ground(s)}'\\]`), `${script}: ${ground(s)} is a ground it draws`);
  }
  const colour = (name) => hex(JSON.parse(new RegExp(`\\b${name} = (\\[[\\d, ]+\\])`).exec(read('public/js/story-weekend.js'))[1]));
  assert.deepEqual([colour('PAPER'), colour('DUSK')], [ground('\\.story'), ground('\\.story-night \\.story-weekend-scene')]);
  assert.equal(hex(JSON.parse(/\bPAPER = (\[[\d, ]+\])/.exec(read('public/js/story-balance.js'))[1])), ground('\\.story'));
});

test('with no JavaScript a page still has its picture, in one drawing with its words, and every step', () => {
  for (const slug of STORY_PAGES) {
    const { still, description } = scene(slug);
    assert.match(still, /^<svg class="story-drawing" viewBox="0 0 400 (300|450)" role="img" aria-label="[^"]{80,}"/, slug);
    assert.ok(still.includes(`aria-label="${description}"`));
    assert.doesNotMatch(still, /<script|NaN|undefined|href=/);
    for (const [, size] of still.matchAll(/font-size="([\d.]+)"/g)) assert.ok(Number(size) >= 12.5, `${slug}: readable on a phone`);
    assert.ok(still.length < 60_000, `${slug}: ${still.length} characters`);
  }
  assert.match(scene(POWER).still, />lunch<.*>dinner</);
  assert.match(scene(CLOCK).still, />the clocks change<.*>Monday to Friday</);
  assert.match(scene(WEEKEND).still, />Mar<.*>Jul<.*>Mon<.*>Sun</);
  assert.match(scene(FLIGHTS).still, />1 h early<.*>on time<.*>3 h\+<.*>9\.33 min late<.*>103,925 cancelled</);
  assert.equal(scene(POWER).description.match(/\d+/)[0], String(json('data/power-by-hour/results.json').tuesdays));
  // The stage exists only where the script runs: everything that hides the words is under .js.
  const css = read('public/css/lab-story.css').replace(/\/\*[^]*?\*\//g, '');
  for (const [, selector] of css.matchAll(/([^{}]*)\{[^{}]*opacity:0[^{}]*\}/g)) assert.match(selector, /\.js /, selector.trim());
  assert.match(read('src/pages/lab/[slug].astro'), /if \(document\.documentElement\.dataset\.story !== 'on'\) document\.documentElement\.classList\.remove\('js'\);/, 'and if the picture fails, the still and the words come back');
});

test('nothing is fetched and no library is used', () => {
  for (const file of ['story', ...STORY_PAGES.map((s) => scene(s).script)]) {
    assert.doesNotMatch(read(`public/js/${file}.js`), /\bfetch\(|XMLHttpRequest|import\s*[({]|\brequire\(|https?:|eval\(/, file);
  }
});

// ---------- From Markdown to the stage ----------
test('the page’s Markdown, rendered, becomes the caption, the steps and the rows', () => {
  const html = '<h2 id="the-story">The story</h2>\n<p>A <em>caption</em>.</p>\n<h3 id="one">One. Two.</h3>\n<p>First.</p>\n<h3 id="2021">2021</h3>\n<p>Second.</p>\n<h2 id="why">Why?</h2>\n<p>Because.</p>\n<p>And so.</p>\n<h2 id="how">How?</h2>\n<p>So.</p>\n<h2 id="work">If you want to check my work</h2>\n<details><summary>How I know</summary><h3 id="x">x</h3></details>\n';
  const s = readStory(html);
  assert.equal(s.caption, 'A <em>caption</em>.');
  assert.deepEqual(s.steps, [{ line: 'One. Two.', note: 'First.' }, { line: '2021', note: 'Second.' }]);
  assert.deepEqual(s.rows.map((r) => [r.id, r.title]), [['why', 'Why?'], ['how', 'How?'], ['work', 'If you want to check my work']]);
  assert.match(s.rows[2].html, /<h3 id="x">/, 'a heading in a fold is not a step');
  assert.throws(() => readStory(html.replace('<p>First.</p>', '<p>First.</p>\n<p>More.</p>')), /One\. Two\." is one paragraph/);
  assert.throws(() => readStory(`<p>Before.</p>${html}`), /A story page has/);
  assert.deepEqual(sentenceLines('On Monday, it costs R$1.48. Is it? Yes.'), ['On Monday, it costs R$1.48.', 'Is it?', 'Yes.']);
  assert.deepEqual(sentenceLines('On average, 12 minutes early.'), ['On average, 12\u00a0minutes early.'], 'a number stays with its unit');
  assert.equal(inlineJson({ a: '</script>' }), '{"a":"\\u003c/script>"}');
});

// ---------- The figures on the power page ----------
const r = json('data/power-by-hour/results.json');
const has = (text) => assert.ok(page[POWER].includes(text), `the page should say: ${text}`);
const thousands = (x) => x.toLocaleString('en-US');
const gw = (x) => x.toFixed(1);

test('the title, the finding and the answer quote the saved price', () => {
  const front = (key) => new RegExp(`^${key}: "(.*)"$`, 'm').exec(page[POWER])[1], times = Math.round(r.day.climb);
  assert.equal(front('title'), `At lunch, Brazil throws power away. By dinner, it can cost ${times} times more.`);
  assert.match(front('finding'), new RegExp(`on 1 September 2026 the same power cost ${times} times more\\.$`));
  assert.equal(front('  value'), `${times}×`);
  const [first, normal] = [r.years[0], r.years.at(-1)];
  assert.match(front('limits'), new RegExp(`its ceiling on ${r.y2026.ceilingDays.length} of ${r.y2026.days} days\\. On a normal day of 2026 the most expensive hour cost ${normal.spread} times the cheapest`));
  assert.equal(first.year, 2021);
  assert.match(page[POWER], new RegExp(`^dataFreshness: ${r.to}$`, 'm'));
});

test('every number in the story is the saved one', () => {
  const { six, noon, evening } = r.day, reais = (c) => `R$${(c / 100).toFixed(2)}`;
  assert.equal(r.day.weekday, 'Tuesday');
  assert.equal(note(POWER, 'Take the first of September.'), `At six in the morning, the power to heat a ten-minute shower costs ${Math.round(six.cents)} cents.`);
  assert.ok(steps(POWER).some((s) => s.line === `By lunch, the same shower costs ${Math.round(noon.cents)} cents.`));
  assert.ok(steps(POWER).some((s) => s.line === `At six in the evening, it costs ${reais(evening.cents)}.`));
  assert.deepEqual([noon.price, evening.price], [r.y2026.floor, r.y2026.ceiling], 'as low and as high as the rules let it go');
  assert.match(note(POWER, 'I assumed everybody had got home and switched something on.'), new RegExp(`only ${r.day.useUpPct}% more power than at lunch`));
  assert.ok(noon.sunShare > 45 && noon.sunShare < 50 && evening.sunShare < 0.2, 'almost half of it, then none');
  assert.ok(r.sunday.weekday === 'Sunday' && r.sunday.hour === 10 && r.sunday.lostShare > 45 && r.sunday.lostShare < 52, 'half as much as it was using');
  assert.match(note(POWER, 'The canyon is lunch. The mountains are dinner.'), /cost four times the cheapest\.$/);
  assert.equal(Math.round(r.years.at(-1).spread), 4);
});

test('every number in the answers is the saved one', () => {
  const won = r.sunny.filter((m) => m.sunny > m.cloudy).length;
  assert.deepEqual([won, r.sunny.length], [9, 11]);
  has('In nine months out of eleven, it did.');
  assert.equal(r.thrownAway.tenGw, 10);
  has('on an average day in 2026, it was throwing away 10.');
  assert.equal(Math.round(100 / r.thrownAway.homesPct), 7);
  has('would have run [one in seven Brazilian homes]');
});

test('the checks quote the saved figures: the years, the sunny days and what each number is', () => {
  has(`That's ${thousands(r.hours)} hours, with none missing.`);
  for (const y of r.years) has(`| ${y.year} | ${y.noon} | ${y.evening} | ${y.climb.toFixed(1)} | ${y.flatTuesdays} of ${y.tuesdays} |`);
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November, to the 14th'];
  r.sunny.forEach((m, i) => has(`| ${MONTHS[i]} | ${m.sunny} | ${m.cloudy} |`));
  has('**The sunnier half climbed more in 9 of 11 months.** April and October are the two misses.');
  assert.deepEqual(r.sunny.filter((m) => m.sunny <= m.cloudy).map((m) => m.month), ['2026-04', '2026-10']);
  const { shower, day, y2026, thrownAway: t, sunday, roofs } = r, [first, last] = [r.years[0], r.years.at(-1)];
  has(`uses ${thousands(shower.watts)} watts`); has(`take ${shower.kwh} kilowatt-hours`);
  has(`6 pm cost R$${thousands(day.evening.price)} per megawatt-hour and noon cost R$${day.noon.price}. That's ${day.climb} times as much.`);
  has(`a floor of R$${y2026.floor} and an hourly ceiling of R$${thousands(y2026.ceiling)}`);
  has(`Noon was at the floor on ${y2026.noonAtFloor} of ${y2026.days} days.`);
  const climbs = Object.values(y2026.climbByWeekday);
  has(`between ${Math.min(...climbs).toFixed(1)} and ${Math.max(...climbs).toFixed(1)} times as much as noon on every day of the week`);
  has(`its most expensive hour cost ${last.spread} times its cheapest. In 2021 it was ${first.spread}.`);
  has(`Brazil used ${gw(day.noon.useGw)} gigawatts at noon and ${gw(day.evening.useGw)} at 6 pm. The sun made ${gw(day.noon.sunGw)} of the first and ${gw(day.evening.sunGw)} of the second.`);
  has(`is 4 October 2026. At 10 am Brazil used ${gw(sunday.useGw)} gigawatts, and wind and solar farms were held back by ${gw(sunday.lostGw)}.`);
  has(`${t.twh} terawatt-hours to 14 November, ${t.dayPct}% of it between 7 am and 4 pm. Wind was ${t.windTwh} of that and solar ${t.sunTwh}.`);
  has(`Homes used ${t.homesTwh} in 2024, so it's ${t.homesPct}% of a year.`);
  assert.deepEqual(y2026.ceilingDays, ['2026-03-30', '2026-08-31', '2026-09-01']);
  has(`on three days out of ${y2026.days}: 30 March, 31 August and 1 September.`);
  has(`at its floor for ${y2026.sinceOctoberAtFloorPct}% of the hours since 1 October`);
  has(`the daily peak jumps from about ${Math.round(roofs.before)} to ${Math.round(roofs.after)} gigawatts`);
  assert.equal(roofs.from, '2023-04-29'); has('before 29 April 2023');
  has(`About ${t.tooMuchPct}% is marked as too much power for the country to use.`);
});

test('the words on the picture and on the page are typed the same way', () => {
  assert.doesNotMatch(STORY_PAGES.map((s) => read(`public/js/${scene(s).script}.js`)).join(''), /textContent = [`'][^`']*[a-z]'[a-z]/, 'curly apostrophes, as the page’s Markdown gives them');
});
