// The home page's opening picture: Brazil's power price on Tuesdays since 2021, drawn at build time by
// src/lib/home/land.mjs, then lit by the reader's own hour by src/lib/home/hero.js. The script runs here against a
// stand-in for the page, with a clock the test sets, so every hour of the day is checked: what the picture says, whether
// its words can be read on that hour's sky and ground, and how it answers a finger, a mouse and the keyboard.
// Run: node --test scripts/home-picture.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { land, money, outline, days, SHOWER_MWH } from '../src/lib/home/land.mjs';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const story = JSON.parse(read('data/power-by-hour/story.json'));
const picture = land(story);
const { prices } = picture.data;
const HOURS = Array.from({ length: 24 }, (_, h) => h);

// ---------- A stand-in for the page ----------
/** Runs the script as a browser would when somebody opens the page at an hour, on a phone or a wide screen. */
function open({ at = 12, wide = false, still = true, data = picture.data } = {}) {
  const width = wide ? 1440 : 390;
  const element = (box = {}, more = {}) => ({
    style: { set: {}, setProperty(k, v) { this.set[k] = v; } }, attributes: {}, on: {}, classes: new Set(), offsetWidth: 48, textContent: '', disabled: true,
    get classList() { return { add: (c) => this.classes.add(c), toggle: (c, yes) => (yes ? this.classes.add(c) : this.classes.delete(c)) }; },
    getBoundingClientRect: () => ({ left: 0, top: 0, right: width, bottom: 0, width, height: 0, ...box }),
    setAttribute(k, v) { this.attributes[k] = String(v); },
    addEventListener(type, f) { this.on[type] = f; },
    ...more,
  });
  // Where things stand on the page: the words, then the scene with the land at its foot.
  const top = wide ? 270 : 330;
  const at_ = {
    '.hero': element({ top: 0, height: 900 }),
    '.hero-who': element({ top: 70, bottom: top, right: wide ? 700 : width }),
    '.hero h1': element({ right: wide ? 760 : width }),
    '.scene': element({ top, height: wide ? 470 : 356 }),
    '.land': element({ top: top + (wide ? 60 : 36), height: wide ? 410 : 320 }),
    '.masthead': element({ bottom: 64 }),
    '.sun': element(), '.stem': element(), '.dot': element(), '.tale-says': element(), 'meta[name="theme-color"]': element(),
    '.tag': element({}, { firstElementChild: element(), lastElementChild: element(), offsetWidth: 90 }),
  };
  const root = element(), page = { on: {}, frames: [], every: null, clock: at, ms: 0 };
  const world = vm.createContext({
    document: { documentElement: root, querySelector: (s) => at_[s] ?? assert.fail(`nothing on the page is ${s}`), getElementById: () => ({ textContent: JSON.stringify(data) }) },
    innerWidth: width,
    Date: class { getHours() { return Math.floor(page.clock); } getMinutes() { return Math.round((page.clock % 1) * 60); } },
    performance: { now: () => page.ms },
    addEventListener: (type, f) => { page.on[type] = f; },
    requestAnimationFrame: (f) => { page.frames.push(f); return page.frames.length; },
    setInterval: (f) => { page.every = f; },
    matchMedia: () => ({ matches: still }),
    ResizeObserver: class { observe() {} },
  });
  vm.runInContext(read('src/lib/home/hero.js'), world);
  /** Lets the page paint, `ms` later. */
  const paint = (ms = 0) => { page.ms += ms; for (const f of page.frames.splice(0)) f(page.ms); };
  const tag = at_['.tag'];
  const place = (e) => /translate\((-?[\d.]+)px,(-?[\d.]+)px\)/.exec(e.style.transform).slice(1).map(Number);
  return {
    width, page, paint, scene: at_['.scene'], sun: at_['.sun'], hero: at_['.hero'],
    /** The page some time later, with the reader's clock at `hour`. */
    later(hour) { page.clock = hour; page.every(); paint(); },
    /** A tap on the picture at an hour. */
    tap(hour) { at_['.scene'].on.pointerdown({ pointerId: 1, button: 0, clientX: 0, clientY: 0 }); page.on.pointerup({ pointerId: 1 }); at_['.scene'].on.click({ detail: 1, clientX: (hour / 24) * width }); paint(); },
    key(name) { const e = { key: name, stopped: false, preventDefault() { e.stopped = true; } }; at_['.sun'].on.keydown(e); paint(); return e.stopped; },
    night: () => root.classes.has('night'),
    light: () => Object.fromEntries(['--air', '--low', '--ground'].map((k) => [k.slice(2), at_['.hero'].style.set[k]])),
    says: () => at_['.tale-says'].textContent,
    price: () => tag.firstElementChild.textContent,
    when: () => tag.lastElementChild.textContent,
    sunAt: () => place(at_['.sun']),
    dotAt: () => place(at_['.dot']),
    words: { bottom: top, top: 0 }, sceneTop: top, headerBottom: 64, bar: at_['meta[name="theme-color"]'],
  };
}

// ---------- The land ----------
test('the land: a line for a Tuesday, the oldest at the horizon, 1 September 2026 in front in orange', () => {
  const { rows, day } = days(story);
  assert.equal(day[0], '2026-09-01');
  assert.ok(rows.every(([date]) => new Date(`${date}T00:00:00Z`).getUTCDay() === 2), 'every line is a Tuesday');
  assert.equal(rows[0][0].slice(0, 4), '2021');
  assert.deepEqual(prices, day[1]);
  assert.match(picture.svg, /^<svg class="land" viewBox="0 0 960 320" preserveAspectRatio="none" aria-hidden="true" focusable="false">/);
  assert.equal(picture.svg.split('class="mine"').length - 1, 1, 'one orange line');
  assert.ok(picture.svg.indexOf('class="mine"') > picture.svg.lastIndexOf('class="sea"'), 'in front of all the others');
  assert.ok(picture.lines >= 120 && picture.lines <= 220, `${picture.lines} lines`);
  assert.equal((picture.svg.match(/class="(?:hill|sea)"/g) ?? []).length, picture.lines);
  assert.doesNotMatch(picture.svg, /NaN|undefined|Infinity|<text|<script/);
  assert.equal(land(story).svg, picture.svg, 'the same on every build');
  // The front line falls at noon and climbs at six, and where the price waits without the script is its height at noon.
  const { line } = picture.data;
  assert.equal(line.length, 145);
  assert.ok(line.every((y) => y >= 0 && y <= 1));
  assert.ok(line[Math.round((12.5 / 24) * 144)] > line[Math.round((18.5 / 24) * 144)] + 0.4, 'dinner stands well above lunch');
  assert.ok(picture.noon > 0 && picture.noon < 0.4);
  assert.throws(() => days({ ...story, days: { tuesday: { date: '1999-01-05' } } }), /has no row for its own day/);
});

/** The heights a line goes through, read back from its small steps. */
function heights(path) {
  const [, first, steps] = /^M-?[\d.]+ (-?[\d.]+)(?:h9)?l([^hVZ]+)/.exec(path);
  const numbers = [...steps.matchAll(/-?\d*\.?\d+/g)].map((m) => Number(m[0]));
  let y = Number(first);
  return [y, ...numbers.filter((_, i) => i % 2).map((step) => (y += step))];
}

test('a line in small steps lands where the same line in full would, whatever the size of a step', () => {
  for (const ys of [[100, 100.44, 97.06, 130, 0.3], [0, 10.4, 30.7, 20.2, 130.5, 30, 40.05, 0.6, 0, 10.9], Array.from({ length: 200 }, (_, i) => 150 + 140 * Math.sin(i * i))]) {
    const path = outline(ys, 10);
    assert.match(path, /^M-9 \d+h9l/);
    const back = heights(path);
    assert.equal(back.length, ys.length);
    back.forEach((v, i) => assert.ok(Math.abs(v - ys[i]) < 0.06, `${v} against ${ys[i]}`));
  }
});

test('the orange line stands at each hour’s price, where the dot walks, and every other line stays on the picture', () => {
  const orange = heights(/class="mine" d="([^"]+)"/.exec(picture.svg)[1]);
  assert.equal(orange.length, 289, 'a point every five minutes');
  picture.data.line.forEach((y, i) => assert.ok(Math.abs(orange[i * 2] - y * 320) < 0.1, `${((i / 144) * 24).toFixed(1)} h: ${orange[i * 2]} against ${y * 320}`));
  // Two hours that cost the same stand at the same height, however far apart: the start of the day and the end of it here.
  const [start, end] = [prices[0], prices[23]], tallest = Math.max(...orange) - Math.min(...orange);
  assert.ok(Math.abs((orange[0] - orange.at(-1)) - ((end - start) / (Math.max(...prices) - Math.min(...prices))) * tallest) < 1);
  for (const [, path] of picture.svg.matchAll(/class="hill" stroke-opacity="[^"]+" d="([^"]+)"/g)) {
    const ys = heights(path);
    assert.ok(ys.every((y) => y > 0 && y < 320), 'every line stays on the picture');
  }
});

test('a price in the words of a shower: ten minutes at 5,500 watts', () => {
  assert.equal(SHOWER_MWH.toFixed(6), '0.000917');
  assert.equal(money(prices[12]), '5 cents');
  assert.equal(money(prices[18]), 'R$1.48');
  assert.equal(money(1000 / 0.917), 'R$1.00');
  // The story behind the picture uses the same shower.
  assert.match(read('src/content/lab/brazil-power-lunch-and-dinner.md'), /5,500 watts/);
});

// ---------- What it says at every hour ----------
test('at every hour the picture, the sentence and a screen reader give the same price, the one build time would write', () => {
  const p = open();
  assert.ok(p.key('Home'));
  for (const h of HOURS) {
    const price = money(prices[h]), clock = `${String(h).padStart(2, '0')}:00`;
    assert.equal(p.price(), price, clock);
    assert.equal(p.when(), clock);
    assert.equal(p.sun.attributes['aria-valuenow'], String(h));
    assert.equal(p.sun.attributes['aria-valuetext'], `${clock}, ${price}`);
    assert.ok(p.says().startsWith(`At ${clock} on 1 September 2026, the power for a ten-minute hot shower in Brazil cost ${price}. `), p.says());
    // Then the hours worth comparing it with: dinner through the day, lunch at dinner, and both before nine and at night.
    const others = h < 9 || h > 18 ? [12, 18] : h === 18 ? [12] : [18];
    const rest = p.says().split('. ')[1];
    for (const other of [12, 18]) assert.equal(rest.includes(money(prices[other])), others.includes(other), `${clock}: ${p.says()}`);
    assert.equal(p.says().split('. ').length, 2);
    p.key('ArrowRight');
  }
});

test('until the reader takes the sun, it is their own hour, and it keeps the time', () => {
  const p = open({ at: 17.75 });
  assert.equal(p.when(), '17:45, now');
  assert.ok(p.says().startsWith('It’s 17:45. On 1 September 2026, at this hour, the power for a ten-minute hot shower in Brazil cost '), p.says());
  assert.equal(p.price(), money(prices[17]));
  assert.ok(p.hero.classes.has('ready'));
  assert.equal(p.sun.disabled, false);
  p.later(18.02);
  assert.equal(p.when(), '18:01, now');
  assert.equal(p.price(), 'R$1.48');
  p.key('ArrowLeft');
  assert.equal(p.when(), '17:00', 'the hour they chose');
  p.later(20);
  assert.equal(p.when(), '17:00', 'and it stays');
});

// ---------- Whether it can be read at every hour ----------
const colours = Object.fromEntries([...read('public/css/tokens.css').matchAll(/--color-([a-z-]+)\s*:\s*(#[0-9a-f]{6})\b/gi)].map((m) => [m[1], [1, 3, 5].map((i) => parseInt(m[2].slice(i, i + 2), 16))]));
const WHITE = [255, 255, 255];
const luminance = (c) => c.map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((n, v, i) => n + v * [0.2126, 0.7152, 0.0722][i], 0);
const contrast = (a, b) => { const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };
const over = (c, alpha, under) => c.map((v, i) => v * alpha + under[i] * (1 - alpha));

test('its words can be read at every minute of the day, on the sky and on the ground', () => {
  const front = read('public/css/front.css');
  // The colours the stylesheet gives the words, by day and by night.
  assert.match(front, /\.hero\{--lit:25 25 25;--one:var\(--color-follow\)/);
  assert.match(front, /\.night \.hero\{--lit:255 255 255;--one:var\(--color-lab-on-ink\)\}/);
  assert.match(front, /\.night \.hero \.how\{color:rgb\(255 255 255\/\.72\)\}/);
  assert.match(front, /\.night \.masthead\{color:var\(--color-paper\)\}/);
  assert.match(front, /\.tag b\{display:block;color:var\(--one\);font-size:26px/);
  assert.deepEqual(colours.ink, [25, 25, 25]);
  // Every minute as the clock has it, then every spot a finger could stop at around sunrise and sunset.
  const live = open({ at: 0 }), held = open();
  const moments = [
    ...Array.from({ length: 24 * 60 }, (_, m) => () => { live.later(m / 60); return [live, m / 60]; }),
    ...[6, 18].flatMap((h) => Array.from({ length: 401 }, (_, i) => () => { const t = h + (i - 200) / 10000; held.tap(t); return [held, t]; })),
  ];
  for (const moment of moments) {
    const [p, t] = moment();
    const { air, low, ground } = Object.fromEntries(Object.entries(p.light()).map(([k, v]) => [k, v.match(/\d+/g).map(Number)]));
    const night = p.night(), at = t.toFixed(4);
    const [text, one, tag] = night ? [WHITE, colours['lab-on-ink'], colours['lab-on-ink']] : [colours.ink, colours.follow, colours.mark];
    const second = night ? over(WHITE, 0.72, ground) : colours.muted;
    const pairs = { 'words on the sky': [text, air, 4.5], 'words where the sky meets the land': [text, low, 4.5], 'words on the ground': [text, ground, 4.5], 'the smaller words on the ground': [second, ground, 4.5], 'LAB in the header': [tag, air, 4.5], 'the price, in large bold': [one, ground, 3] };
    for (const [what, [a, b, minimum]] of Object.entries(pairs)) {
      const r = contrast(a, b);
      assert.ok(r >= minimum, `at ${at} ${what} is ${r.toFixed(2)}:1`);
    }
    assert.equal(p.bar.content, p.light().air, 'the browser’s own bar takes the sky’s colour');
  }
});

test('day and night meet at sunrise and at sunset, and by day the sun stands over its hour', () => {
  const p = open({ at: 0 });
  const nights = HOURS.filter((h) => { p.later(h + 0.5); return p.night(); });
  assert.deepEqual(nights, [0, 1, 2, 3, 4, 5, 18, 19, 20, 21, 22, 23]);
  for (const h of [8, 12, 16]) {
    p.later(h + 0.5);
    assert.equal(Math.round(p.sunAt()[0]), Math.round(((h + 0.5) / 24) * p.width));
    assert.equal(p.sunAt()[0], p.dotAt()[0], 'the dot is straight under it');
  }
  const heights = [6.6, 9, 12.5].map((h) => { p.later(h); return p.sunAt()[1]; });
  assert.ok(heights[0] > heights[1] && heights[1] > heights[2], 'it climbs until noon');
});

test('the sun and the moon never cover the words above them', () => {
  for (const wide of [false, true]) {
    const p = open({ at: 0, wide });
    for (let t = 0; t < 24; t += 0.25) {
      p.later(t);
      const [x, y] = p.sunAt();
      const top = p.sceneTop + y - 24;
      const beside = wide && x - 24 > 760;
      assert.ok(top >= (beside ? p.headerBottom : p.words.bottom), `${wide ? 'wide' : 'phone'} at ${t}: the sun’s top is at ${top.toFixed(0)}`);
      assert.ok(x - 24 >= 0 && x + 24 <= p.width, 'and it stays on the screen');
    }
  }
});

// ---------- How it answers ----------
test('by keyboard: an hour at a time, to either end of the day, and no further', () => {
  const p = open({ at: 12.3 });
  assert.match(read('src/pages/index.astro'), /<button class="sun" type="button" role="slider" aria-label="Hour of the day" aria-valuemin="0" aria-valuemax="23"/);
  for (const [key, when] of [['ArrowRight', '13:00'], ['ArrowUp', '14:00'], ['ArrowLeft', '13:00'], ['ArrowDown', '12:00'], ['Home', '00:00'], ['ArrowLeft', '00:00'], ['End', '23:00'], ['ArrowRight', '23:00']]) {
    assert.ok(p.key(key), `${key} belongs to the sun`);
    assert.equal(p.when(), when, key);
  }
  assert.equal(p.key('Tab'), false, 'Tab still moves on');
  assert.ok(p.hero.classes.has('used'), 'the arrows beside the sun go once it has been moved');
  // The ring around whatever has the focus is the colour of the words: at night the sun's, the moon's, is white too.
  const front = read('public/css/front.css');
  assert.match(front, /\.night :is\(\.hero,\.masthead\) :focus-visible\{outline-color:currentColor\}/);
  assert.match(front, /\.sun\{[^}]*;color:inherit;/);
});

test('by finger or mouse: a sideways move takes the sun, a move down scrolls the page, and a tap sends it there', () => {
  const p = open({ at: 12 }), finger = { pointerId: 1, button: 0 };
  p.scene.on.pointerdown({ ...finger, clientX: 200, clientY: 100 });
  p.page.on.pointermove({ ...finger, clientX: 205, clientY: 180 });
  p.paint();
  assert.equal(p.when(), '12:00, now', 'down is a scroll');
  p.page.on.pointermove({ ...finger, pointerId: 2, clientX: 300, clientY: 100 });
  p.paint();
  assert.equal(p.when(), '12:00, now', 'another finger is nobody’s');
  p.page.on.pointermove({ ...finger, clientX: 390 * (18.5 / 24), clientY: 110 });
  p.paint();
  assert.equal(p.when(), '18:00');
  assert.equal(p.price(), 'R$1.48');
  p.page.on.pointerup({ ...finger });
  p.page.on.pointermove({ ...finger, clientX: 10, clientY: 110 });
  p.paint();
  assert.equal(p.when(), '18:00', 'let go');
  p.scene.on.pointerdown({ ...finger, clientX: 390 * (3.5 / 24), clientY: 100 });
  p.page.on.pointerup({ ...finger });
  p.scene.on.click({ detail: 1, clientX: 390 * (3.5 / 24), clientY: 100 });
  p.paint();
  assert.equal(p.when(), '03:00');
  assert.match(read('public/css/front.css'), /\.scene\{[^}]*touch-action:pan-y/, 'the browser keeps the scroll');
});

test('it opens with the sun travelling to the reader’s hour, and holds still for a reader who asks for less motion', () => {
  const p = open({ at: 14, still: false });
  assert.equal(p.page.frames.length, 1);
  p.paint(0);
  assert.equal(p.when(), '11:00, now');
  p.paint(700);
  const half = p.sunAt()[0];
  assert.ok(half > (11 / 24) * 390 && half < (14 / 24) * 390);
  p.paint(900);
  assert.equal(p.when(), '14:00, now');
  p.paint(100);
  assert.equal(p.page.frames.length, 0, 'and then it stops');
  const calm = open({ at: 14 });
  assert.equal(calm.page.frames.length, 0);
  assert.equal(calm.when(), '14:00, now');
  // The colours change at once too.
  const front = read('public/css/front.css');
  assert.ok(front.indexOf('.hero.ready{transition:') > front.indexOf('@media (prefers-reduced-motion:no-preference){'));
});

test('without JavaScript it is noon: the picture, the price and the sentence are in the page', () => {
  const home = read('src/pages/index.astro'), front = read('public/css/front.css');
  assert.match(home, /<span class="tag"><b>\{lunch\}<\/b><span>12:00<\/span><\/span>/);
  assert.match(home, /aria-valuenow="12" aria-valuetext=\{`12:00, \$\{lunch\}`\} disabled>/, 'a slider that cannot move yet is off');
  assert.match(home, /style=\{`--noon:\$\{picture\.noon\.toFixed\(3\)\}`\}/);
  assert.match(front, /\.hero:not\(\.ready\) :is\(\.sun,\.dot,\.tag\)\{left:52\.1%/, '12:30 of 24 hours, the middle of the hour from noon');
  assert.ok(Math.abs(12.5 / 24 - 0.521) < 0.001);
  for (const name of ['--air', '--low', '--ground']) assert.match(front, new RegExp(`@property ${name}\\{syntax:"<color>";inherits:true;initial-value:#FBFAF7\\}`), `${name} is the paper by day`);
  assert.equal(read('public/css/tokens.css').match(/--color-paper:\s*(#\w+)/)[1].toUpperCase(), '#FBFAF7');
});

test('it loads nothing from the network and uses no library', () => {
  const source = read('src/lib/home/hero.js').replace(/^\s*\/\/.*$/gm, '');
  assert.doesNotMatch(source, /fetch\(|import|XMLHttpRequest|https?:|localStorage|cookie|innerHTML/);
});
