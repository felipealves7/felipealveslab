// The home page and About. The home page leads with who I am, then shows Work and the Lab side by side,
// both built from the records and the Lab's helpers; About shows the whole timeline, the skills with the
// work that shows each one, and the short lines from Behind the Scenes; /milestones moves to /about.
// They read the sources; they do not build the site.
// Run: node --test scripts/home-about.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { RECORDS } from '../src/data/records.ts';
import { TIMELINE } from '../src/data/profile.ts';
import { siteCards, workCards, labCards, homeCases, HOME_CASES, kindCounts, labCountLine, KIND_NOUNS, LAB_KINDS } from '../src/lib/records.mjs';
import { homePieces, HOME_PIECES, LEAD, benchOrder } from '../src/lib/lab/bench.mjs';
import { SITE_PAGES } from '../src/lib/site-pages.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = (p) => readFileSync(join(root, p), 'utf8');
const css = (p) => read(p).replace(/\/\*[^]*?\*\//g, '');
const home = read('src/pages/index.astro');
const about = read('src/pages/about.astro');
const text = (source) => source.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ');

// The Lab pages as the content collection gives them to a page: { id, data }, with the fields the cards
// read. Dates become UTC dates, as the schema's z.coerce.date() makes them.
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
const ids = readdirSync(join(root, 'src/content/lab')).filter((f) => f.endsWith('.md') && !f.startsWith('_')).map((f) => f.replace(/\.md$/, ''));
const entries = ids.map((id) => ({ id, data: frontMatter(read(`src/content/lab/${id}.md`)) }));
const cards = siteCards(entries);
const lab = labCards(cards);
const order = (source, parts) => {
  const at = parts.map((p) => source.indexOf(p));
  at.forEach((i, n) => assert.ok(i >= 0, `"${parts[n]}" is on the page`));
  for (let i = 1; i < at.length; i += 1) assert.ok(at[i - 1] < at[i], `"${parts[i - 1]}" comes before "${parts[i]}"`);
};

test('the home page leads with who I am: title, the one line, what came before, then CV, email and LinkedIn', () => {
  order(home, [
    'Finance Data Analytics Specialist · Emirates Group Finance · Dubai',
    '<h1 id="home-title">I take the rules a business runs on and turn them into data people can check and act on.</h1>',
    'Before: Technical Product Owner at Emirates / dnata from 2022, and data, analytics and risk at CCEE in Brazil’s power market, 2016–22.',
    '<a class="btn btn--ink" href="/cv/felipe-alves-cv.pdf" download>CV (PDF)</a>',
    '<a class="btn" href="mailto:hello@felipealveslab.com">Email</a>',
    '<a class="btn" href="https://www.linkedin.com/in/felipealves7" target="_blank" rel="noreferrer">LinkedIn',
    '<section class="home-work" id="work"',
    '<h2 id="lab-title">',
    '<h2 id="now-title">',
  ]);
  assert.doesNotMatch(home, /<img\b|felipe\.(webp|jpg)/, 'no portrait on the home page');
  assert.match(home, /css=\{\['front'\]\}/, 'tokens, base (with the chart frame) and the home page’s own stylesheet');
  assert.doesNotMatch(home, /\bscript="/, 'and no script');
});

test('Work on the home page: the newest cases from the records, in the Work page’s order, none typed by hand', () => {
  assert.match(home, /const cases: ComponentProps<typeof HomeCase>\['card'\]\[\] = homeCases\(cards\);/);
  assert.match(home, /\{cases\.map\(\(c\) => <HomeCase card=\{c\} \/>\)\}/);
  assert.equal(HOME_CASES, 3);
  // A case told in parts shows once, as its hub: the parts are read from the hub's page.
  const whole = workCards(cards).filter((c) => !c.parent);
  assert.deepEqual(homeCases(cards).map((c) => c.slug), whole.slice(0, HOME_CASES).map((c) => c.slug));
  assert.ok(homeCases(cards).every((c) => !c.parent), 'no part of a case on the home page');
  for (const r of RECORDS) assert.ok(!home.includes(r.title), `${r.slug}: its title comes from the record`);
  assert.match(home, /<a href="\/work">All work <span aria-hidden="true">→<\/span><\/a>/);
  // The case row shows the same facts as the Work page: meta, title, summary, result, then the small frame.
  const row = read('src/components/HomeCase.astro');
  order(row, ['{place.replaceAll(\' · \', dot)}{dot}<span class="home-nowrap">{years}</span>', '{card.title}', '{card.summary}', '{figureText(card.result).replaceAll(\' · \', dot)}', '<figure', '<figcaption>{thumb.label}</figcaption>']);
});

test('the Earlier line covers the years before the oldest case the home page shows', () => {
  const oldest = homeCases(cards).at(-1);
  const start = Number(oldest.years.slice(0, 4));
  const first = TIMELINE.at(-1).years.slice(0, 4);
  const line = text(home).match(/Earlier: [^.]+, (\d{4})–(\d{2})\./);
  assert.ok(line, 'the Earlier line is on the page');
  assert.equal(line[1], first, 'it starts where the timeline starts');
  assert.equal(Number(`20${line[2]}`), start - 1, `it ends the year before ${oldest.slug} begins`);
  assert.match(home, /<a href="\/about">The full timeline is on About<\/a>/);
});

test('the Lab on the home page: the bench’s lead on the orange, then live pieces from fields not yet shown', () => {
  assert.match(home, /const \[lead, \.\.\.pieces\]: ComponentProps<typeof HomePiece>\['card'\]\[\] = homePieces\(labCards\(cards\)\);/);
  assert.equal((home.match(/<HomePiece card=\{lead\} lead\b/g) ?? []).length, 1, 'one lead');
  assert.match(home, /\{pieces\.map\(\(c\) => <HomePiece card=\{c\} \/>\)\}/);
  // The chart is the lead's, from the lead's saved results, as on /lab.
  assert.equal(LEAD, 'spring-clock-change-road-deaths');
  assert.match(home, /import dst from '\.\.\/\.\.\/data\/dst-crashes\/results\.json';/);
  assert.match(home, /const chart = await dstLeadFigure\(dst\);/);
  const [first, ...pieces] = homePieces(lab);
  assert.equal(first.slug, LEAD);
  assert.ok(pieces.length > 0 && pieces.length <= HOME_PIECES);
  const fields = [first.field, ...pieces.map((p) => p.field)];
  assert.equal(new Set(fields).size, fields.length, 'one piece per field');
  for (const p of pieces) assert.equal(p.status, 'Live', `${p.slug} is live`);
  const bench = benchOrder(lab).map((c) => c.slug);
  const at = pieces.map((p) => bench.indexOf(p.slug));
  assert.deepEqual(at, [...at].sort((a, b) => a - b), 'in the bench’s order');
  // No skipped piece could have taken a place: each one before the last pick is not live, or its field is shown.
  const last = at.at(-1);
  for (const c of benchOrder(lab).slice(1, last)) {
    if (pieces.includes(c)) continue;
    const shown = fields.slice(0, 1 + pieces.filter((p) => bench.indexOf(p.slug) < bench.indexOf(c.slug)).length);
    assert.ok(c.status !== 'Live' || shown.includes(c.field), `${c.slug} was passed over for no reason`);
  }
  assert.match(home, /<a href="\/lab">All labs <span aria-hidden="true">→<\/span><\/a>/);
  assert.match(home, /<p class="home-more">\{count\}\. <a href="\/lab\/how-its-built">How the Lab is built<\/a>\.<\/p>/);
  assert.match(home, /const count = labCountLine\(kindCounts\(cards\)\);/);
});

test('the home page’s choice of Lab pieces follows its rule on any bench', () => {
  const piece = (slug, field, status, published) => ({ slug, field, status, published: new Date(`${published}T00:00:00Z`), kind: 'Research' });
  const bench = [
    piece('lead', 'Roads', 'Live', '2026-01-01'),
    piece('building', 'Energy', 'Building', '2026-06-01'),
    piece('energy', 'Energy', 'Live', '2026-05-01'),
    piece('energy-2', 'Energy', 'Live', '2026-04-01'),
    piece('roads-2', 'Roads', 'Live', '2026-03-30'),
    piece('aviation', 'Aviation', 'Live', '2026-03-01'),
    piece('retired', 'Finance', 'Retired', '2026-02-20'),
    piece('finance', 'Finance', 'Live', '2026-02-01'),
    piece('tenders', 'Tenders', 'Live', '2026-01-15'),
  ];
  assert.deepEqual(homePieces(bench, { lead: 'lead' }).map((c) => c.slug), ['lead', 'energy', 'aviation', 'finance']);
  assert.deepEqual(homePieces(bench, { lead: 'lead', count: 1 }).map((c) => c.slug), ['lead', 'energy']);
  assert.deepEqual(homePieces(bench.slice(0, 3), { lead: 'lead' }).map((c) => c.slug), ['lead', 'energy'], 'fewer pieces when the bench has fewer');
});

test('the Lab’s count in words', () => {
  assert.equal(labCountLine([{ kind: 'Research', count: 3 }, { kind: 'Build', count: 2 }, { kind: 'Experiment', count: 1 }, { kind: 'Venture', count: 1 }]),
    '7 pieces: 3 research studies, 2 builds, 1 experiment, 1 venture');
  assert.equal(labCountLine([{ kind: 'Build', count: 1 }]), '1 piece: 1 build');
  assert.throws(() => labCountLine([{ kind: 'Essay', count: 1 }]), /not a Lab kind/);
  for (const kind of LAB_KINDS) assert.ok(KIND_NOUNS[kind], `${kind} has its nouns`);
  const counted = kindCounts(cards).reduce((n, k) => n + k.count, 0);
  assert.equal(counted, lab.length, 'every Lab piece is counted');
});

test('a Lab piece on the home page shows its facts, question and answer, and only the lead is orange', () => {
  const piece = read('src/components/HomePiece.astro');
  assert.match(piece, /metaParts\(card, \{ lead \}\)\.filter\(\(p: Part\) => p\.key !== 'series'\)/);
  assert.match(piece, /splitTitle\(card\.title\)/);
  assert.match(piece, /<article class=\{lead \? 'home-lead' : 'home-piece'\}/);
  // One orange surface: the lead, with ink on it.
  const front = css('public/css/front.css');
  const orange = [...front.matchAll(/([^{}]+)\{[^{}]*background:var\(--color-lab-orange\)[^{}]*\}/g)].map((m) => m[1].trim());
  assert.deepEqual(orange, ['.home-lead']);
  assert.match(front, /\.home-lead\{[^}]*color:var\(--color-ink\)/);
  for (const sheet of ['public/css/front.css', 'public/css/about.css']) {
    assert.doesNotMatch(css(sheet), /color:var\(--color-lab-orange\)/, `${sheet}: the orange is never a text colour`);
  }
});

test('the grey band says where I am now and how to reach me', () => {
  order(home, [
    '<h2 id="now-title">At Emirates Group Finance, and open to the next hard problem.</h2>',
    '<p>Data products, analytics leadership or technical product work, where the business is complex and the technical detail matters.</p>',
    '<a class="btn btn--ink" href="mailto:hello@felipealveslab.com">Email</a>',
  ]);
  assert.match(css('public/css/front.css'), /\.home-now\{[^}]*background:var\(--color-work-grey\)/);
});

test('About: who I am beside a small portrait, the timeline, the skills with their evidence, and outside the CV', () => {
  assert.match(about, /world="about"/);
  assert.match(about, /css=\{\['about'\]\}/);
  assert.doesNotMatch(about, /\bscript="/);
  order(about, [
    '<h1 id="about-title">Felipe Alves</h1>',
    'Finance Data Analytics Specialist · Emirates Group Finance · Dubai',
    'I take the rules a business runs on and turn them into data people can check and act on.',
    '10 years: SQL and systems first, then products, now finance data.',
    'href="/cv/felipe-alves-cv.pdf" download>CV (PDF)</a>',
    'href="mailto:hello@felipealveslab.com">hello@felipealveslab.com</a>',
    'linkedin.com/in/felipealves7',
    '<img class="about-portrait" src="/assets/felipe.webp"',
    '<h2 id="timeline-title">Timeline</h2>',
    '<h2 id="skills-title">Skills, with the evidence</h2>',
    '<h2 id="help-title">Where I help most</h2>',
    '<h2 id="outside-title">Outside the CV</h2>',
  ]);
  assert.ok(existsSync(join(root, 'public/assets/felipe.webp')), 'the portrait is in public/assets');
  assert.match(about, /<img class="about-portrait"[^>]*alt="Portrait of Felipe Alves"/);
  // The one line reads the same on both pages.
  const line = 'I take the rules a business runs on and turn them into data people can check and act on.';
  assert.ok(home.includes(line) && about.includes(line));
});

test('About’s timeline is the whole of profile.ts, and every case it links has a record and a link of its own', () => {
  assert.match(about, /\{TIMELINE\.map\(\(m\) => \(/);
  assert.match(about, /<a href=\{caseHref\(m\.case\)\}>\{m\.caseLink\}<\/a>/);
  const works = RECORDS.filter((r) => r.world === 'work');
  for (const m of TIMELINE) {
    assert.equal(Boolean(m.case), Boolean(m.caseLink), `${m.years}: a case and the words of its link go together`);
    if (m.case) {
      assert.ok(works.some((r) => r.slug === m.case), `${m.years}: ${m.case} is a Work record`);
      assert.match(m.caseLink, /^The .+ case$/, `${m.years}: the link names the case`);
    }
  }
  assert.equal(new Set(TIMELINE.filter((m) => m.caseLink).map((m) => m.caseLink)).size, TIMELINE.filter((m) => m.caseLink).length, 'each case link reads differently');
});

test('About’s skills: each one with the work that shows it, linked where that work is on the site or on Tableau Public', () => {
  const rows = [...about.matchAll(/\{ skill: '([^']+)'/g)].map((m) => m[1]);
  assert.deepEqual(rows, ['Advanced SQL', 'Tableau', 'Dataiku', 'Python', 'Oracle', 'Power BI', 'SAFe POPM · PSPO I', 'MBA']);
  const page = (slug) => text(read(`src/pages/work/${slug}.astro`));
  const risk = page('risk-analysis');
  const finance = page('finance-forecasting');
  assert.match(risk, /\bSQL\b/);
  assert.match(risk, /\bSAS\b/);
  assert.match(risk, /proofs of concept in Python, Power BI and Tableau/, 'Power BI: the risk case’s proofs of concept');
  assert.match(finance, /Dataiku/);
  assert.ok(TIMELINE.some((m) => /Oracle/.test(m.detail)), 'Oracle: the timeline’s first years at CCEE');
  assert.ok(readdirSync(join(root, 'charts')).some((f) => f.endsWith('.py') && /import altair/.test(read(`charts/${f}`))), 'Python: the Lab’s charts are written in Altair');
  // The Tableau link is the dashboard the Lab embeds.
  assert.match(about, /import ext from '\.\.\/\.\.\/data\/aviation-reliability\/external\.json';/);
  assert.match(about, /link: \{ href: ext\.tableau\.url, text: 'Flight reliability dashboard', external: true \}/);
  assert.match(JSON.parse(read('data/aviation-reliability/external.json')).tableau.url, /^https:\/\/public\.tableau\.com\//);
  for (const [, slug] of about.matchAll(/caseHref\('([^']+)'\)/g)) {
    const r = RECORDS.find((x) => x.slug === slug);
    assert.ok(r && SITE_PAGES.includes(r.href), `${slug} is a built page`);
  }
});

test('About keeps Where I help most and the short lines from Behind the Scenes, and links the longer version', () => {
  const words = text(about);
  assert.match(words, /When a problem is messy, ownership is split and “done” means three different things to three teams\. I write the rule down so everyone can check it, then build something that changes a real decision\./);
  assert.match(words, /Piano: Chopin, Bach and Satie\. Old stories: Homer, the Eddas, mythology and history\. Objects and places: cities, airports, infrastructure, furniture, design\./);
  const bts = text(read('src/pages/behind-the-scenes.astro'));
  for (const said of ['Chopin, Bach and Satie', 'Homer, the Eddas, mythology and history', 'Cities, airports, infrastructure, furniture, design']) {
    assert.ok(bts.includes(said), `Behind the Scenes says "${said}"`);
  }
  assert.match(about, /<a href="\/behind-the-scenes">The longer version: Behind the Scenes <span aria-hidden="true">→<\/span><\/a>/);
  assert.doesNotMatch(read('src/components/SiteFooter.astro'), /behind-the-scenes/, 'the footer leaves it to About');
});

test('/milestones moves permanently to /about, and nothing links to the old address', () => {
  const redirects = read('public/_redirects').split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#')).map((l) => l.split(/\s+/));
  assert.deepEqual(redirects.find((x) => x[0] === '/milestones'), ['/milestones', '/about', '301']);
  assert.ok(!existsSync(join(root, 'src/pages/milestones.astro')), 'no page is built at /milestones, so the redirect applies');
  assert.ok(SITE_PAGES.includes('/about'));
  assert.ok(!SITE_PAGES.includes('/milestones'));
  assert.match(read('src/components/SiteHeader.astro'), /<a href="\/about" aria-current=\{current\('about', '\/about'\)\}>About<\/a>/);
  const astro = (dir) => readdirSync(join(root, dir), { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? astro(`${dir}/${d.name}`) : d.name.endsWith('.astro') ? [`${dir}/${d.name}`] : []));
  for (const file of [...astro('src/pages'), ...astro('src/components'), ...astro('src/layouts')]) {
    assert.doesNotMatch(read(file), /href="\/milestones"/, `${file} links /about`);
  }
});

test('the home page’s and About’s stylesheets keep to the tokens, and only the Lab’s parts use the mono', () => {
  for (const sheet of ['public/css/front.css', 'public/css/about.css']) {
    const s = css(sheet);
    assert.doesNotMatch(s, /var\(--(?:olive2?|paper2|cream|soft|line|serif|sans|mono|ink)\)/, `${sheet}: no retired variables`);
    const hexes = [...new Set((s.match(/#[0-9a-f]{3,6}\b/gi) ?? []).map((h) => h.toLowerCase()))];
    assert.deepEqual(hexes, sheet.endsWith('front.css') ? ['#c9ccca'] : [], `${sheet}: colours come from tokens.css`);
    assert.doesNotMatch(s, /font-size:\s*\d/, `${sheet}: sizes come from the type scale`);
  }
  const mono = [...css('public/css/front.css').matchAll(/([^{}]+)\{[^{}]*font-family:var\(--font-mono\)[^{}]*\}/g)].map((m) => m[1].trim());
  assert.deepEqual(mono, ['.home-lab-tag', '.home-meta', '.home-lead-chart figcaption']);
  assert.doesNotMatch(css('public/css/about.css'), /--font-mono/, 'About never uses the mono');
  // Buttons are at least 44 px tall.
  assert.match(css('public/css/base.css'), /\.btn\{[^}]*min-height:44px/);
});
