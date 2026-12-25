// About: who I am beside a small portrait, the whole timeline with a link to the case behind a milestone, the skills
// with the work that shows each one, how this site is made, and the short lines from Behind the Scenes. /milestones
// moves to /about. They read the sources; they do not build the site.
// Run: node --test scripts/about.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { RECORDS } from '../src/data/records.ts';
import { TIMELINE } from '../src/data/profile.ts';
import { SITE_PAGES } from '../src/lib/site-pages.mjs';
import { openingProblems } from './check-content.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = (p) => readFileSync(join(root, p), 'utf8');
const about = read('src/pages/about.astro');
const text = (source) => source.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ');

test('About: who I am beside a small portrait, the timeline, the skills with their evidence, how the site is made, and outside the CV', () => {
  assert.match(about, /world="about"/);
  assert.match(about, /css=\{\['about'\]\}/);
  assert.doesNotMatch(about, /\bscript="/);
  const parts = [
    '<h1 id="about-title">Felipe Alves</h1>',
    'Finance Data Analytics Specialist · Emirates Group Finance · Dubai',
    '<p class="about-line">',
    'href="/cv/felipe-alves-cv.pdf" target="_blank" rel="noopener">CV (PDF)</a>',
    'href="mailto:hello@felipealveslab.com">hello@felipealveslab.com</a>',
    'linkedin.com/in/felipealves7',
    '<img class="about-portrait" src="/assets/felipe.webp"',
    '<h2 id="timeline-title">Timeline</h2>',
    '<h2 id="skills-title">Skills, with the evidence</h2>',
    '<h2 id="help-title">Where I help most</h2>',
    '<h2 id="made-title">How this site is made</h2>',
    '<h2 id="outside-title">Outside the CV</h2>',
  ];
  parts.forEach((part, i) => assert.ok(about.indexOf(part) > (i ? about.indexOf(parts[i - 1]) : 0), `"${part}" is on the page, in this order`));
  assert.ok(existsSync(join(root, 'public/assets/felipe.webp')), 'the portrait is in public/assets');
  assert.match(about, /<img class="about-portrait"[^>]*alt="Portrait of Felipe Alves"/);
});

test('its opening reads as plain words, and its years are the timeline’s', () => {
  const line = /<p class="about-line">([^<]+)<\/p>/.exec(about)[1];
  assert.deepEqual(openingProblems(line), []);
  const year = (m) => Number(m.years.slice(0, 4));
  const [first, now] = [TIMELINE.at(-1), TIMELINE[0]];
  assert.ok(line.includes(`I started in ${year(first)}, writing the SQL behind Brazil’s power market.`) && /SQL/.test(first.detail));
  assert.ok(line.includes('In 2022 I changed industry, country and job in one go.') && TIMELINE.some((m) => m.years === '2022' && /^Changed industry, country and kind of job/.test(m.title)));
  assert.equal(year(now) - year(first), 10, '"in ten years"');
  assert.match(line, /The question hasn’t changed in ten years/);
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

test('About is where the site says who builds it: the agents, my part, and the way to the rules', () => {
  const words = text(about);
  assert.match(words, /AI agents build it, and I decide what ships\./);
  assert.match(words, /Nothing goes live until I merge it\./);
  assert.match(about, /<a href="\/lab\/how-its-built">/);
  // The home page and the pieces leave it to About.
  for (const file of ['src/pages/index.astro', 'src/data/home.ts', 'src/layouts/CaseLayout.astro', 'src/components/SiteHeader.astro']) assert.doesNotMatch(read(file), /\bagents?\b/i, file);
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
  assert.match(read('src/components/SiteHeader.astro'), /<a href="\/about" aria-current=\{[^}]+\}>About<\/a>/);
  const astro = (dir) => readdirSync(join(root, dir), { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? astro(`${dir}/${d.name}`) : d.name.endsWith('.astro') ? [`${dir}/${d.name}`] : []));
  for (const file of [...astro('src/pages'), ...astro('src/components'), ...astro('src/layouts')]) {
    assert.doesNotMatch(read(file), /href="\/milestones"/, `${file} links /about`);
  }
});

test('About’s stylesheet keeps to the tokens', () => {
  const css = read('public/css/about.css').replace(/\/\*[^]*?\*\//g, '');
  assert.doesNotMatch(css, /#[0-9a-f]{3,6}\b/i, 'colours come from tokens.css');
  // Buttons are at least 44 px tall.
  assert.match(read('public/css/base.css'), /\.btn\{[^}]*min-height:44px/);
});
