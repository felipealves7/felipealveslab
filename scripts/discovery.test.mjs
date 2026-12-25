// The discovery part of the baggage case, /work/baggage-discovery: the FigJam board (its record, links and
// stills), the "same title, different work" explainer (its synthetic people, the counts it states, its markup
// and its script) and the page that holds them. They read the files and run the explainer's script against a
// small stand-in for the page; they do not build the site or call Figma.
// Run: node --test scripts/discovery.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import vm from 'node:vm';
import { boardLinks, checkBoard } from '../src/lib/case-studies/discovery-board.mjs';
import { PEOPLE, TITLES, WORK, checkPeople, groupPeople, personas } from '../src/lib/case-studies/same-title.mjs';
import { RECORDS } from '../src/data/records.ts';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
const board = JSON.parse(read('data/aviation-platform/discovery-board.json'));
const copy = (x) => JSON.parse(JSON.stringify(x));
const page = read('src/pages/work/baggage-discovery.astro');
const boardComponent = read('src/components/DiscoveryBoard.astro');
const sorter = read('src/components/SameTitleSorter.astro');
const script = read('public/js/same-title.js');
const css = read('public/css/case-discovery.css');
const words = (source) => source.replace(/^---[\s\S]*?---/, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

/** Width and height of a WebP file: lossy (VP8), lossless (VP8L) or extended (VP8X). */
function webpSize(buf) {
  assert.equal(buf.toString('ascii', 0, 4), 'RIFF');
  assert.equal(buf.toString('ascii', 8, 12), 'WEBP');
  const kind = buf.toString('ascii', 12, 16);
  if (kind === 'VP8 ') return { w: buf.readUInt16LE(26) & 0x3fff, h: buf.readUInt16LE(28) & 0x3fff };
  if (kind === 'VP8L') {
    const bits = buf.readUInt32LE(21);
    return { w: (bits & 0x3fff) + 1, h: ((bits >>> 14) & 0x3fff) + 1 };
  }
  if (kind === 'VP8X') return { w: buf.readUIntLE(24, 3) + 1, h: buf.readUIntLE(27, 3) + 1 };
  throw new Error(`unknown WebP chunk ${kind}`);
}

// ---------- the board ----------

test('the board record passes its own checks, and breaking a rule the page relies on fails them', () => {
  assert.equal(checkBoard(board), true);
  const breakers = {
    'redrawn and simplified': (d) => { d.label = 'The project’s map.'; },
    'embed.figma.com': (d) => { d.figma.embedUrl = d.figma.embedUrl.replace('embed.figma.com', 'example.com'); },
    'embed-host': (d) => { d.figma.embedUrl = d.figma.embedUrl.replace(/&embed-host=[^&]+/, ''); },
    'open on node': (d) => { d.figma.boardUrl = d.figma.boardUrl.replace('node-id=4-120', 'node-id=4-233'); },
    'boardUrl must open': (d) => { d.figma.boardUrl = d.figma.boardUrl.replace('/board/', '/design/'); },
    'not a Figma file key': (d) => { d.figma.fileKey = 'short'; },
    'frameOrigins': (d) => { d.figma.frameOrigins = ['https://www.figma.com']; },
    'unexpected image path': (d) => { d.stills[0].src = '/assets/board.png'; },
    'width and height': (d) => { delete d.stills[1].height; },
    'full alt text': (d) => { d.stills[0].alt = 'A board.'; },
    'its own id': (d) => { d.stills[1].id = d.stills[0].id; },
    'a section that has a still': (d) => { d.stills[0].node = '9-9'; },
  };
  for (const [message, breakIt] of Object.entries(breakers)) {
    const d = copy(board);
    breakIt(d);
    assert.throws(() => checkBoard(d), new RegExp(message), message);
  }
});

test('the board opens on its first section, on Figma’s own hosts, with the host the embed needs', () => {
  const links = boardLinks(board);
  const embed = new URL(links.embed);
  assert.equal(embed.origin, 'https://embed.figma.com');
  assert.equal(embed.searchParams.get('embed-host'), 'felipealveslab');
  assert.equal(embed.searchParams.get('node-id'), board.figma.startNode);
  assert.equal(new URL(links.board).origin, 'https://www.figma.com');
  // public/_headers lets the page frame both of the origins the embed loads from.
  const headers = read('public/_headers');
  for (const origin of board.figma.frameOrigins) assert.match(headers, new RegExp(`frame-src[^;]*${origin.replace(/\./g, '\\.')}`));
  assert.match(board.figma.docs, /^https:\/\/developers\.figma\.com\/docs\/embeds\//);
});

test('each still is a WebP file of the size the page reserves for it, with a title and alt text', () => {
  assert.equal(board.stills.length, 2);
  for (const s of board.stills) {
    const file = new URL(`public${s.src}`, root);
    assert.ok(existsSync(file), `${s.src} exists`);
    assert.deepEqual(webpSize(readFileSync(file)), { w: s.width, h: s.height }, `${s.src} is ${s.width} by ${s.height}`);
  }
  assert.match(boardComponent, /width=\{s\.width\} height=\{s\.height\}/, 'images reserve their space before they load');
  assert.match(boardComponent, /alt=\{s\.alt\}/);
  // The alt text names the industry's terms the board uses.
  assert.match(board.stills[0].alt, /ULD/);
  assert.match(board.stills[0].alt, /baggage handling system \(BHS\)/);
  assert.match(board.stills[0].alt, /authorised to load/);
  assert.match(board.stills[0].alt, /minimum connection time \(MCT\)/);
});

test('the board loads live as the visitor reaches it on wider screens; phones get the stills and the link', () => {
  const frames = boardComponent.match(/<iframe[^>]*>/g) ?? [];
  assert.equal(frames.length, 1, 'one embed, in the HTML: no click needed');
  assert.match(frames[0], /src=\{links\.embed\}/);
  assert.match(frames[0], /loading="lazy"/, 'it loads as the visitor reaches it');
  assert.match(frames[0], /title="[^"]+"/);
  assert.doesNotMatch(boardComponent, /<script/, 'no script');
  assert.match(boardComponent, /The board loads from Figma as you reach it, and Figma sets its own cookies\./, 'the line names the service');
  assert.match(boardComponent, /<a href=\{links\.board\} target="_blank" rel="noreferrer">Open the board in Figma ↗<\/a>/);
  assert.ok(boardComponent.indexOf('<iframe') < boardComponent.indexOf('class="db-stills"'), 'the live board comes before the stills');
  // A display:none iframe with loading="lazy" is never fetched, so phones do not load Figma at all.
  assert.match(css, /@media\(max-width:680px\)\{\.db-live,\.db-note-live\{display:none\}/);
  assert.match(css, /\.db-live iframe\{display:block;width:100%;height:640px;border:0\}/);
});

// ---------- the explainer's people ----------

test('six synthetic people: each job title once in each kind of work, and breaking that fails the check', () => {
  assert.equal(checkPeople(PEOPLE), true);
  assert.equal(PEOPLE.length, TITLES.length * WORK.length);
  const breakers = {
    'their own id': (p) => { p[1].id = p[0].id; },
    'unknown job title': (p) => { p[0].title = 'manager'; },
    'unknown kind of work': (p) => { p[0].work = 'cargo'; },
    'one sentence': (p) => { p[0].shift = ''; },
    'appears once in each kind of work': (p) => { p[1].work = 'arrivals'; },
  };
  for (const [message, breakIt] of Object.entries(breakers)) {
    const p = copy(PEOPLE);
    breakIt(p);
    assert.throws(() => checkPeople(p), new RegExp(message), message);
  }
});

test('grouped by job title they make 2 personas with three needs each; by the work they make 3 with one each', () => {
  const byTitle = groupPeople(PEOPLE, 'title');
  const byWork = groupPeople(PEOPLE, 'work');
  assert.deepEqual(byTitle.map((g) => [g.name, g.members.length, g.needs.length]), [['Coordinators', 3, 3], ['Team leaders', 3, 3]]);
  assert.deepEqual(byWork.map((g) => [g.name, g.members.length, g.needs.length]), [['Departures', 2, 1], ['Arrivals', 2, 1], ['Transfers', 2, 1]]);
  assert.throws(() => groupPeople(PEOPLE, 'shift'), /title or work/);
  const title = personas(PEOPLE, 'title');
  const work = personas(PEOPLE, 'work');
  assert.deepEqual([title.personas, title.needsEach], [2, 3]);
  assert.deepEqual([work.personas, work.needsEach], [3, 1]);
  assert.equal(title.line, 'By job title: 2 personas, and each needs three different things first.');
  assert.equal(work.line, 'By the work they do: 3 personas, and each has one thing to see first.');
  // The page and the Work row state the same counts in their own words.
  const text = words(page);
  assert.match(text, new RegExp(`these six people make ${title.personas} personas`));
  assert.match(text, new RegExp(`they make ${work.personas}, and each needs one`));
  const record = RECORDS.find((r) => r.slug === 'baggage-discovery');
  assert.deepEqual(record.artifact.panel.rows.map((r) => r.value), [`${title.personas} personas`, `${work.personas} personas`]);
  assert.match(record.artifact.label, /\bsynthetic\b/);
});

// ---------- the explainer's markup ----------

test('without a script the cards sit grouped by work, the switch stays hidden, and a line gives the other grouping', () => {
  assert.match(sorter, /<div class="work-frame st-frame" data-st>/);
  assert.match(sorter, /<strong>Six synthetic people, grouped two ways\.<\/strong>/, 'the label says the people are synthetic');
  assert.match(sorter, /<div class="st-switch" role="group" aria-label="Group the people by" data-st-switch hidden>/);
  assert.match(sorter, /<button type="button" data-st-by="work" aria-pressed="true">The work they do<\/button>/);
  assert.match(sorter, /<button type="button" data-st-by="title" aria-pressed="false">Job title<\/button>/);
  assert.match(sorter, /aria-live="polite" data-st-summary data-st-work=\{work\.line\} data-st-title=\{title\.line\}>\{work\.line\}<\/p>/);
  assert.match(sorter, /\{byWork\.map\(\(g\) => \(\s*<section class="st-group" data-st-group=\{`work:\$\{g\.id\}`\} aria-label=\{g\.name\}>/);
  assert.match(sorter, /\{byTitle\.map\(\(g\) => \(\s*<section class="st-group" data-st-group=\{`title:\$\{g\.id\}`\} aria-label=\{g\.name\} hidden>/);
  assert.match(sorter, /<li class="st-person" data-st-person data-title=\{p\.title\} data-work=\{p\.work\}>/);
  assert.equal((sorter.match(/data-st-person\b/g) ?? []).length, 1, 'the cards are drawn once, in the groups by work');
  assert.match(sorter, /<ul class="st-people" data-st-people><\/ul>/, 'the groups by title start empty');
  assert.match(sorter, /<p class="st-other" data-st-other>\{title\.line\}<\/p>/);
  assert.doesNotMatch(sorter, /<script/, 'the script comes once, from the page');
  // Elements with a hidden attribute stay hidden even where the stylesheet sets display.
  assert.match(css, /\.st-switch\[hidden\],\.st-group\[hidden\],\.st-other\[hidden\]\{display:none\}/);
  assert.match(css, /@media \(prefers-reduced-motion:reduce\)\{\.st-person\{transition:none\}\}/);
});

// ---------- the explainer's script ----------

/** A small stand-in for the page: elements with attributes, children, a hidden flag, styles and clicks. */
class El {
  constructor(attrs = {}, children = []) {
    this.hidden = 'hidden' in attrs;
    this.attrs = Object.fromEntries(Object.entries(attrs).filter(([k]) => k !== 'hidden'));
    this.children = [];
    this.parent = null;
    this.listeners = {};
    this.textContent = attrs.text ?? '';
    this.styleLog = [];
    const log = this.styleLog;
    this.style = new Proxy({}, { set(target, key, value) { log.push([key, value]); target[key] = value; return true; } });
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
  click() { for (const fn of this.listeners.click ?? []) fn({ currentTarget: this }); }
  // A card's place: its group's column among the groups shown, and its row in that group.
  getBoundingClientRect() {
    if (!('data-st-person' in this.attrs)) return { left: 0, top: 0 };
    const group = this.parent.parent;
    const shown = group.parent.children.filter((g) => !g.hidden);
    return { left: shown.indexOf(group) * 300, top: this.parent.children.indexOf(this) * 100 };
  }
}

/** The explainer as SameTitleSorter.astro draws it. */
function standIn() {
  const work = personas(PEOPLE, 'work');
  const title = personas(PEOPLE, 'title');
  const card = (p) => new El({ 'data-st-person': '', 'data-title': p.title, 'data-work': p.work });
  const groups = new El({}, [
    ...groupPeople(PEOPLE, 'work').map((g) => new El({ 'data-st-group': `work:${g.id}` }, [new El({ 'data-st-people': '' }, g.members.map(card))])),
    ...groupPeople(PEOPLE, 'title').map((g) => new El({ 'data-st-group': `title:${g.id}`, hidden: '' }, [new El({ 'data-st-people': '' })])),
  ]);
  return new El({ 'data-st': '' }, [
    new El({ 'data-st-switch': '', hidden: '' }, [
      new El({ 'data-st-by': 'work', 'aria-pressed': 'true' }),
      new El({ 'data-st-by': 'title', 'aria-pressed': 'false' }),
    ]),
    new El({ 'data-st-summary': '', 'data-st-work': work.line, 'data-st-title': title.line, text: work.line }),
    groups,
    new El({ 'data-st-other': '' }),
  ]);
}

function run({ calm }) {
  const page = standIn();
  const document = { querySelector: (s) => (s === '[data-st]' ? page : null) };
  const window = { matchMedia: (q) => ({ matches: calm && /prefers-reduced-motion: reduce/.test(q) }) };
  vm.runInNewContext(script, { document, window });
  const q = (s) => page.querySelector(s);
  const groupOf = (card) => card.parent.parent.getAttribute('data-st-group');
  const cards = page.querySelectorAll('[data-st-person]');
  const button = (by) => page.querySelectorAll('[data-st-by]').find((b) => b.getAttribute('data-st-by') === by);
  return { page, q, groupOf, cards, button };
}

test('the script shows the switch, then moves the same six cards between the two groupings and back', () => {
  const { page, q, groupOf, cards, button } = run({ calm: true });
  assert.equal(q('[data-st-switch]').hidden, false, 'the switch shows once the script runs');
  assert.equal(q('[data-st-other]').hidden, true, 'the line the switch replaces hides');
  assert.deepEqual(cards.map(groupOf), cards.map((c) => `work:${c.getAttribute('data-work')}`), 'it starts grouped by work');

  button('title').click();
  assert.deepEqual(cards.map(groupOf), cards.map((c) => `title:${c.getAttribute('data-title')}`), 'each card joins its job title');
  const shown = page.querySelectorAll('[data-st-group]').filter((g) => !g.hidden).map((g) => g.getAttribute('data-st-group'));
  assert.deepEqual(shown, ['title:coordinator', 'title:team-leader']);
  assert.equal(button('title').getAttribute('aria-pressed'), 'true');
  assert.equal(button('work').getAttribute('aria-pressed'), 'false');
  assert.equal(q('[data-st-summary]').textContent, personas(PEOPLE, 'title').line);
  // Within each title the cards keep the order of the work: departures, arrivals, transfers.
  const coordinators = page.querySelectorAll('[data-st-group]').find((g) => g.getAttribute('data-st-group') === 'title:coordinator');
  assert.deepEqual(coordinators.children[0].children.map((c) => c.getAttribute('data-work')), WORK.map((w) => w.id));

  button('work').click();
  assert.deepEqual(cards.map(groupOf), cards.map((c) => `work:${c.getAttribute('data-work')}`), 'and back');
  assert.equal(q('[data-st-summary]').textContent, personas(PEOPLE, 'work').line);
  assert.ok(cards.every((c) => c.styleLog.length === 0), 'with reduced motion preferred, nothing slides');
});

test('with motion allowed each card that moves starts where it was and slides to its new place', () => {
  const { cards, button } = run({ calm: false });
  button('title').click();
  const moved = cards.filter((c) => c.styleLog.length > 0);
  assert.ok(moved.length >= 4, 'most cards change place');
  for (const c of moved) {
    const [first, second, third, fourth] = c.styleLog;
    assert.deepEqual(first, ['transition', 'none']);
    assert.equal(second[0], 'transform');
    assert.match(second[1], /^translate\(-?\d+px,-?\d+px\)$/);
    assert.deepEqual([third, fourth], [['transition', ''], ['transform', '']], 'then the transform clears, so the stylesheet animates it');
  }
  // A click on the grouping already shown does nothing.
  const before = cards.map((c) => c.styleLog.length);
  button('title').click();
  assert.deepEqual(cards.map((c) => c.styleLog.length), before);
});

test('the script loads nothing, uses no library and stays in the site’s plain ES5 style', () => {
  assert.doesNotMatch(script, /\bfetch\b|XMLHttpRequest|import\s*\(|\bimport\s|createElement|\.src\s*=|innerHTML|eval\(/);
  assert.doesNotMatch(script, /=>|\blet\b|\bconst\b|`|\bclass\b/);
  assert.match(script, /^\/\/ "Same title, different work" on \/work\/baggage-discovery\./);
  assert.match(script, /\(function \(\) \{[\s\S]*\}\)\(\);\s*$/);
  assert.match(script, /prefers-reduced-motion: reduce/);
});

// ---------- the page ----------

test('the page: a part of the baggage case, built on the case layout, with one board and one explainer', () => {
  assert.match(page, /<CaseLayout\s+slug="baggage-discovery"/);
  assert.match(page, /css=\{\['case-discovery'\]\}/);
  assert.match(page, /script="same-title"/);
  assert.match(read('src/layouts/CaseLayout.astro'), /script=\{script\}/, 'the layout hands the script to the page frame');
  assert.equal((page.match(/<DiscoveryBoard \/>/g) ?? []).length, 1);
  assert.equal((page.match(/<SameTitleSorter \/>/g) ?? []).length, 1, 'one explainer; a Work page may carry two at most');
  const at = (s) => page.indexOf(s);
  // The board is the live artifact, in sight on the page; the rest is folded, and the explainer sits in its own fold.
  for (const [a, b] of [['id="map"', '<DiscoveryBoard />'], ['<DiscoveryBoard />', '<Fragment slot="folds">'], ['<Fragment slot="folds">', 'id="ownership"'], ['id="ownership"', 'id="work"'], ['id="work"', 'id="people"'], ['id="people"', '<SameTitleSorter />'], ['<SameTitleSorter />', 'id="scope"'], ['id="scope"', 'id="outcome"']]) {
    assert.ok(at(a) > -1 && at(a) < at(b), `${a} comes before ${b}`);
  }
  const record = RECORDS.find((r) => r.slug === 'baggage-discovery');
  assert.equal(record.parent, 'aviation-platform');
  // The industry's words, each explained where a reader first meets it.
  const text = words(page);
  assert.match(text, /ULDs \(unit load devices, the containers bags fly in\)/);
  assert.match(text, /baggage handling system \(BHS\)/);
  assert.match(text, /The baggage reconciliation system \(BRS\)/);
  assert.match(text, /the minimum connection time \(MCT\) is the shortest time an airport allows/);
  // Tail-to-tail moves a whole ULD between aircraft under agreements between airports and airlines: a product
  // of its own, not the path of a transfer bag, so neither the page nor its board and explainer use it.
  for (const source of [text, JSON.stringify(board), JSON.stringify(PEOPLE)]) assert.doesNotMatch(source, /tail-to-tail/i);
  // The research counts as the records state them, and the issues are sorted without a count.
  for (const n of ['116 people', '16 processes', '38+ personas', '110+ flows']) assert.ok(text.includes(n), n);
  assert.doesNotMatch(text, /\b\d+\+?\s+(?:pain points|issues)\b/);
});

test('the case-discovery stylesheet takes its colours from the tokens', () => {
  assert.deepEqual(css.replace(/\/\*[^]*?\*\//g, '').match(/#[0-9a-f]{3,6}\b/gi) ?? [], []);
});
