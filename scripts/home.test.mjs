// The home page, which is also the site's order: who I am, one picture, a way in for a reader in a hurry, then every
// piece by subject. These tests hold the list (src/data/home.ts) to the pieces' own records, pages and saved data, the
// drawings (src/lib/home/pictures.mjs) to the results they show, and the page to its weight. The opening picture has its
// own tests in scripts/home-picture.test.mjs. They read the sources; they do not build the site.
// Run: node --test scripts/home.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { gzipSync } from 'node:zlib';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { RECORDS } from '../src/data/records.ts';
import { SUBJECTS, SHORTCUTS, LINKED_FROM, MOST_PIECES } from '../src/data/home.ts';
import { siteCards, pieceOf, headline } from '../src/lib/records.mjs';
import { homeProblems, homeSubjects, shortcuts, waysOn } from '../src/lib/home/subjects.mjs';
import { drawings, homePictures, reliability, runways, exam, ideas, weekend, lunch } from '../src/lib/home/pictures.mjs';
import { homeData } from '../src/lib/home/data.mjs';
import { land } from '../src/lib/home/land.mjs';
import { frontMatter } from './front-matter.mjs';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
const json = (p) => JSON.parse(read(p));
const count = (source, part) => source.split(part).length - 1;
/** The page as it is written, without the notes at its top. */
const home = read('src/pages/index.astro').replace(/^---\n(?:\/\/[^\n]*\n)+/, '---\n');
const css = read('public/css/base.css') + read('public/css/front.css');

// The Lab pages as the content collection gives them to a page: { id, data }.
const ids = readdirSync(new URL('src/content/lab/', root)).filter((f) => f.endsWith('.md') && !f.startsWith('_')).map((f) => f.replace(/\.md$/, ''));
const cards = siteCards(ids.map((id) => ({ id, data: frontMatter(read(`src/content/lab/${id}.md`)).data })));
const subjects = homeSubjects(cards);
const listed = subjects.flatMap((s) => s.pieces);
/** A piece's own page as it is written; the flight page's code cells, which name their files, belong to it. */
const pageOf = (slug) => {
  const record = RECORDS.find((r) => r.slug === slug);
  const source = record ? read(`src/pages${record.href}.astro`) : read(`src/content/lab/${slug}.md`);
  return (slug === 'aviation-reliability' ? source + read('src/components/AviationNotebook.astro') : source).replaceAll('&amp;', '&');
};
const line = (slug) => SUBJECTS.flatMap((s) => s.pieces).find((p) => p.slug === slug) ?? assert.fail(`${slug} is not on the home page`);

// ---------- the page ----------

test('the first screen: who I am, the CV, email and LinkedIn, the picture and what it says', () => {
  const parts = [
    '<h1>Suitcases, power prices, paydays. When the numbers go wrong, I find out why.</h1>',
    'I’m in finance analytics at Emirates Group, in Dubai.',
    '<a href="/cv/felipe-alves-cv.pdf" target="_blank" rel="noopener">CV',
    '<a href="mailto:hello@felipealveslab.com">Email</a>',
    '<a href="https://www.linkedin.com/in/felipealves7" target="_blank" rel="noreferrer">LinkedIn</a>',
    '<div class="scene"',
    '<h2><a href={story.href}>{story.title}</a></h2>',
    '<p class="tale-says">',
    'id="work"',
    'Short on time?',
    '{subjects.map(',
  ];
  const at = parts.map((p) => home.indexOf(p));
  at.forEach((i, n) => assert.ok(i >= 0 && (n === 0 || i > at[n - 1]), `"${parts[n]}" is on the page, after "${parts[n - 1]}"`));
  assert.equal(count(home, '<h1'), 1);
  assert.doesNotMatch(home, /<img\b|felipe\.(webp|jpg)/, 'the portrait is on About');
  assert.match(home, /css=\{\['front'\]\}/, 'tokens, base and the home page’s own stylesheet');
  assert.match(read('src/components/SiteHeader.astro'), /href="\/#work"/, 'the header’s Work is the list on this page');
});

test('every title and address on the page comes from the piece’s own record, and no figure of a result is typed in', () => {
  for (const c of cards) {
    assert.ok(!home.includes(c.title), `${c.slug}: its title comes from its record`);
    assert.ok(!home.includes(`href="${c.href}"`), `${c.slug}: its address too`);
  }
  for (const p of listed) {
    const card = pieceOf(p.slug, cards);
    assert.equal(p.href, card.href);
    if (p.slug !== 'aviation-reliability') assert.equal(p.title, headline(card.title), `${p.slug}: the title its page opens on`);
  }
  assert.deepEqual(SUBJECTS.flatMap((s) => s.pieces).filter((p) => p.title).map((p) => p.slug), ['aviation-reliability'], 'one page is named after the work, so the list says what I found');
  assert.match(home, /cost \{lunch\}\. At six in the evening it cost \{dinner\}\./);
});

// ---------- the list ----------

test('the list holds together: every piece once, fifteen at most, the first of each subject drawn large', () => {
  assert.deepEqual(homeProblems(cards), []);
  assert.equal(MOST_PIECES, 15);
  assert.ok(listed.length <= MOST_PIECES, `${listed.length} pieces`);
  assert.deepEqual(subjects.map((s) => s.name), ['Airports', 'Power', 'Money', 'People']);
  assert.deepEqual([...listed.map((p) => p.slug), ...Object.keys(LINKED_FROM)].sort(), cards.map((c) => c.slug).sort(), 'every page has a way in');
  for (const s of subjects) assert.ok(s.pieces[0].text.length >= 60 && s.pieces[0].text.length <= 150, `${s.name}: a line or two beside the large picture`);
  // In each subject the work comes first, then what I made on my own.
  for (const s of subjects) assert.deepEqual(s.pieces.map((p) => p.own), s.pieces.map((p) => p.own).sort(), s.name);
});

test('a broken list is refused, with the reason', () => {
  const [airports, power, money, people] = SUBJECTS;
  const one = (s, change) => ({ ...s, pieces: change(s.pieces) });
  const problems = (list, more = {}) => homeProblems(cards, { subjects: list, ...more }).join('; ');
  assert.match(problems([airports, power, money]), /"spring-clock-change-road-deaths" is neither on the home page nor in LINKED_FROM/);
  assert.match(problems([...SUBJECTS, one(people, (p) => p)]), /"spring-clock-change-road-deaths" is listed twice/);
  assert.match(problems([airports, power, one(money, (p) => [...p, { slug: 'no-such-page', how: '', skills: '' }]), people]), /"no-such-page" has no page/);
  assert.match(problems([one(airports, ([first, ...rest]) => [{ ...first, text: undefined }, ...rest]), power, money, people]), /Airports: its first piece is drawn large, so it needs a text/);
  assert.match(problems([one(airports, ([first, second, ...rest]) => [first, { ...second, text: 'x' }, ...rest]), power, money, people]), /has a text that nothing shows/);
  assert.match(problems(SUBJECTS, { linkedFrom: {} }), /"brazil-power-price-contract" is neither/);
  assert.match(problems(SUBJECTS, { linkedFrom: { ...LINKED_FROM, sinalvo: 'ask-the-ledger' } }), /"sinalvo" is on the home page, so it needs no other way in/);
  assert.match(problems(SUBJECTS, { shortcuts: [{ word: 'AI', slug: 'brazil-power-price-contract' }] }), /the shortcut "AI" goes to/);
  const many = Array.from({ length: 16 }, (_, i) => ({ ...cards[0], slug: `piece-${i}` }));
  assert.match(homeProblems(many, { subjects: [{ name: 'All', pieces: many.map((c, i) => ({ slug: c.slug, text: i ? undefined : 'x' })) }], linkedFrom: {}, shortcuts: [] }).join('; '), /^16 pieces, and the most is 15: take one out$/);
  assert.throws(() => homeSubjects(cards.slice(1)), /src\/data\/home\.ts:\n- "/);
});

test('the page a piece is linked from has the link', () => {
  for (const [slug, host] of Object.entries(LINKED_FROM)) assert.ok(pageOf(host).includes(pieceOf(slug, cards).href), `${host} links ${slug}`);
});

test('each line says what the work was and names two or three skills, and every tool it names is on the piece’s page', () => {
  const TOOLS = ['SQL', 'SAS', 'Python', 'Dataiku', 'dbt', 'DuckDB', 'Tableau', 'FigJam', 'Figma', 'Excel', 'JavaScript', 'GitHub Actions'];
  let named = 0;
  for (const p of listed) {
    assert.ok(p.how.length >= 30 && p.how.length <= 90 && p.how.endsWith('.'), `${p.slug}: ${p.how}`);
    assert.doesNotMatch(p.how, /\bthis page\b|\babove\b|\bbelow\b/, `${p.slug}: other pages end with the line too`);
    const skills = p.skills.split(', ');
    assert.ok(skills.length <= 3 && p.skills.length <= 48, `${p.slug}: ${p.skills}`);
    for (const tool of TOOLS.filter((t) => new RegExp(`\\b${t}\\b`).test(p.skills))) {
      named += 1;
      assert.ok((tool === 'SQL' ? /\bSQL\b|\.sql\b/ : new RegExp(`\\b${tool}\\b`)).test(pageOf(p.slug)), `${p.slug}: its page shows ${tool}`);
    }
  }
  assert.ok(named >= 14, `${named} tools named`);
});

test('every number in the lines is on the piece’s page or in its saved data', () => {
  const flights = json('data/aviation-reliability/analysis-results.json');
  const more = flights.jan_aug_2026.cancelled - flights.jan_aug_2025.cancelled;
  assert.equal(line('aviation-reliability').title, `The average delay didn’t move. ${more.toLocaleString('en-US')} more flights were cancelled.`);
  assert.ok(Math.abs(flights.jan_aug_2026.mean_signed_delay - flights.jan_aug_2025.mean_signed_delay) < 0.01, 'the average is the same to a hundredth of a minute');
  const [head, ...rows] = read('data/aviation-reliability/mart_month.csv').trim().split('\n').map((r) => r.split(','));
  const scheduled = rows.reduce((n, r) => n + Number(r[head.findIndex((h) => /scheduled/.test(h))]), 0);
  assert.match(line('aviation-reliability').how, new RegExp(`${(scheduled / 1e6).toFixed(1).replace('.', '\\.')} million US flights`));

  assert.match(line('airport-data-contract').how, new RegExp(`^${json('data/airport-contract/results.json').runs.at(-1).checks.length} rules`));
  assert.match(line('sinalvo').how, /^A week of tests on 360,217 public notices/);
  assert.equal(json('data/sinalvo/figures.json').pncp90.total ?? 360217, 360217);
  assert.match(pageOf('sinalvo'), /360,217/);
  const [from, to] = json('data/dst-crashes/results.json').data.years;
  assert.match(line('spring-clock-change-road-deaths').how, new RegExp(`${to - from + 1} years of records`));
  const years = new Set(json('data/power-by-hour/story.json').rows.map(([date]) => date.slice(0, 4)));
  assert.equal(years.size, 6);
  assert.match(line('brazil-power-lunch-and-dinner').how, /^Six years of hourly power prices/);

  assert.match(line('aviation-platform').text, /^One flight, 180 bags/);
  assert.match(pageOf('aviation-platform'), /180/);
  assert.match(line('baggage-discovery').how, /^Six weeks of research with a designer/);
  assert.match(pageOf('baggage-discovery'), /a designer and I spent six weeks/);
  assert.match(line('bags-at-risk').how, /40 flights at once/);
  assert.match(pageOf('bags-at-risk'), /up to 40 flights at once/);
  assert.match(line('risk-analysis').text, /^Three teams, each with its own five worst traders/);
  assert.match(line('finance-forecasting').text, /three days early/);
  assert.match(pageOf('finance-forecasting'), /three days early/);
});

test('the shortcuts: five words a recruiter would look for, each opening the piece closest to it', () => {
  const ways = shortcuts(cards);
  assert.deepEqual(ways.map((w) => w.word), ['product', 'finance', 'data engineering', 'risk', 'AI']);
  assert.equal(new Set(ways.map((w) => w.href)).size, SHORTCUTS.length, 'five different pieces');
  for (const w of ways) assert.equal(w.href, pieceOf(w.slug, cards).href);
});

test('two ways on from every piece: the next in its subject and the first of another, never the page itself or its own parts', () => {
  for (const c of cards) {
    const groups = waysOn(c.slug, cards), pieces = groups.flatMap((g) => g.pieces);
    assert.equal(pieces.length, 2, c.slug);
    assert.ok(pieces.every((p) => p.slug !== c.slug && p.parent !== c.slug), c.slug);
    assert.notEqual(pieces[0].slug, pieces[1].slug, c.slug);
    const subjectOf = (slug) => subjects.find((s) => s.pieces.some((p) => p.slug === (LINKED_FROM[slug] ?? slug))).id;
    assert.notEqual(subjectOf(pieces[1].slug), subjectOf(c.slug), `${c.slug}: the second opens another subject`);
    assert.equal(groups.at(-1).title, 'Something else');
    if (groups.length === 2) assert.equal(subjectOf(pieces[0].slug), subjectOf(c.slug), `${c.slug}: the first stays in the subject`);
  }
  const on = (slug) => waysOn(slug, cards).flatMap((g) => g.pieces.map((p) => p.slug));
  assert.deepEqual(on('aviation-platform'), ['aviation-reliability', 'risk-analysis'], 'the hub lists its parts itself');
  assert.deepEqual(on('baggage-discovery'), ['uld-planning', 'risk-analysis']);
  assert.deepEqual(on('airport-data-contract'), ['aviation-platform', 'risk-analysis'], 'after the last comes the first');
  assert.deepEqual(on('brazil-power-price-contract'), ['brazil-power-lunch-and-dinner', 'finance-forecasting'], 'back to the page that links it');
  assert.deepEqual(on('spring-clock-change-road-deaths'), ['aviation-platform', 'risk-analysis'], 'a subject with one piece opens two others');
  assert.throws(() => waysOn('no-such-piece', cards), /src\/data\/home\.ts has no piece "no-such-piece"/);
});

// ---------- the drawings ----------

test('every piece has its drawing and every subject a large one: ink for everything, orange for what I found, no words', () => {
  const { large, small } = homePictures();
  assert.deepEqual(Object.keys(small).sort(), listed.map((p) => p.slug).sort());
  assert.deepEqual(Object.keys(large).sort(), subjects.map((s) => s.pieces[0].slug).sort());
  for (const [name, svg] of [...Object.entries(large), ...Object.entries(small)]) {
    assert.match(svg, /^<svg class="d[^"]*" viewBox="[\d. ]+" aria-hidden="true" focusable="false">/, name);
    assert.doesNotMatch(svg, /NaN|undefined|Infinity|<script|<image|style=|(?:fill|stroke)="(?!url\(#)/, `${name} is drawn in full, and coloured by the stylesheet`);
    assert.match(svg, /class="[^"]*\b(?:d-one|d-one-dot|p-one[\w-]*|p-uld--wrong)\b/, `${name}: something on it is orange`);
    for (const c of new Set([...svg.matchAll(/class="([^"]+)"/g)].flatMap((m) => m[1].split(' ')))) assert.ok(new RegExp(`\\.${c}(?![\\w-])`).test(css), `${name}: .${c} is in the stylesheet`);
    const words = [...svg.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map((m) => m[1]);
    assert.deepEqual(words, svg === large['spring-clock-change-road-deaths'] ? ['the clocks change', 'Monday to Friday'] : [], name);
  }
  // The same on every build.
  assert.deepEqual(drawings(homeData()), { large, small });
  // Orange belongs to the classes that say so.
  for (const [, selector] of css.matchAll(/([^{}]+)\{[^{}]*(?:stroke|fill):var\(--(?:color-follow|color-lab-on-ink|one)\)[^{}]*\}/g)) assert.match(selector, /one|p-uld--wrong|\.mine|wordmark-tag/, selector.trim());
});

test('the small drawings show the saved results', () => {
  const { flights, lengths, scores, figures, lockdown, power } = homeData();
  // Flights: two lines from one point. The average stays level, the cancellations climb by their own 41%.
  const two = reliability(flights);
  assert.equal(count(two, 'class="d-one d-mid"'), 1);
  const [flat, up] = [...two.matchAll(/L112 ([\d.]+)"/g)].map((m) => Number(m[1]));
  assert.ok(Math.abs(flat - 66) < 0.2);
  assert.ok(Math.abs((66 - up) / 126 - (flights.cancelled[1] / flights.cancelled[0] - 1)) < 0.001);
  assert.throws(() => reliability({ delay: [9, 12], cancelled: flights.cancelled }), /no longer says/);
  assert.throws(() => reliability({ delay: flights.delay, cancelled: [100, 101] }), /no longer says/);
  // Runways: a dot for each one listed as zero feet long, and lengths to one scale.
  assert.equal(count(runways(lengths), 'class="d-one-dot"'), lengths.zero);
  // The exam: 60 answers, six of them right.
  const answers = exam({ right: 6, of: 60 });
  assert.deepEqual([count(answers, 'd-one-dot'), count(answers, 'd-line')], [6, 54]);
  assert.equal(homePictures().small['ask-the-ledger'], answers);
  assert.ok(scores.setups.B);
  // The idea that was picked and crossed out, among those scored.
  assert.equal(count(ideas(figures), '<circle'), figures.scored);
  assert.equal(count(ideas(figures), 'd-one'), 1);
  // The long weekend: its 74 days in orange, one after another.
  const dots = [...weekend(lockdown).matchAll(/class="(d-[a-z-]+)"/g)].map((m) => m[1]);
  assert.equal(dots.filter((c) => c === 'd-one-dot').length, lockdown.weekend.days);
  assert.equal(dots.lastIndexOf('d-one-dot') - dots.indexOf('d-one-dot') + 1, lockdown.weekend.days);
  assert.equal(dots.length % 7, 0, 'whole weeks');
  // The land again: the day of the opening picture in front.
  assert.equal(count(lunch(power), 'class="d-one d-mid"'), 1);
  assert.equal(count(lunch(power), 'class="d-sun"'), 1);
});

test('a Work case keeps its own page’s picture, cropped and without its words', () => {
  const { small, large } = homePictures();
  for (const svg of [large['aviation-platform'], small['aviation-platform']]) assert.equal(count(svg, 'p-one-line'), 1, 'one bag left behind');
  for (const p of listed.filter((x) => !x.own)) assert.match(small[p.slug], /class="[^"]*\bp-/, `${p.slug}: drawn with its page’s own marks`);
});

test('the drawing a reader taps is the one that opens into its page, and back', () => {
  const events = {}, classes = [];
  const picture = { style: {} }, lead = { style: {} };
  const link = { href: 'https://felipealveslab.com/work/risk-analysis', closest: () => ({ querySelector: () => picture }) };
  let finish = null;
  const leaving = (url) => ({ viewTransition: { finished: new Promise((done) => { finish = done; }) }, activation: { entry: { url } } });
  const world = vm.createContext({
    document: { documentElement: { classList: { add: (c) => classes.push(c) } }, querySelectorAll: () => [link], querySelector: () => lead },
    addEventListener: (type, f) => { events[type] = f; },
  });
  vm.runInContext(read('src/lib/home/turn.js'), world);
  assert.deepEqual(classes, ['js']);
  events.pageswap(leaving('https://felipealveslab.com/work/risk-analysis'));
  assert.equal(picture.style.viewTransitionName, 'picture');
  assert.equal(lead.style.viewTransitionName, undefined);
  finish();
  return Promise.resolve().then(() => Promise.resolve()).then(() => {
    assert.equal(picture.style.viewTransitionName, '', 'the name goes when the turn is over');
    // Coming from the home page, the page's own picture carries the name.
    world.navigation = { activation: { from: { url: 'https://felipealveslab.com/' } } };
    events.pagereveal(leaving('x'));
    assert.equal(lead.style.viewTransitionName, 'picture');
    // A page opened any other way does nothing.
    lead.style.viewTransitionName = '';
    events.pagereveal({ viewTransition: null });
    assert.equal(lead.style.viewTransitionName, '');
  });
});

// ---------- the weight ----------

test('the page is light: everything a first visit loads is under 100 KB, compressed', () => {
  const { large, small } = homePictures();
  const words = home + read('src/layouts/Base.astro') + read('src/data/home.ts');
  const page = gzipSync(words + land(json('data/power-by-hour/story.json')).svg + Object.values(large).join('') + Object.values(small).join('') + read('src/lib/home/hero.js') + read('src/lib/home/turn.js'), { level: 9 }).length;
  const styles = ['tokens', 'base', 'front'].reduce((n, name) => n + gzipSync(read(`public/css/${name}.css`), { level: 9 }).length, 0);
  const fonts = ['400', '700'].reduce((n, w) => n + statSync(new URL(`public/fonts/b612-latin-${w}-normal.woff2`, root)).size, 0);
  const total = Math.round((page + styles + fonts) / 1024);
  assert.ok(total <= 100, `${total} KB`);
});
