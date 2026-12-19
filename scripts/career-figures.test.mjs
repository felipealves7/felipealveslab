// Career figures read the same everywhere they appear: the case studies, the records behind the cards on
// the home page and /work (src/data/records.ts), and the timeline that Work and About show
// (src/data/profile.ts). They read the sources; they do not build the site.
// Run: node --test scripts/career-figures.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { RECORDS } from '../src/data/records.ts';
import { TIMELINE } from '../src/data/profile.ts';

const text = (p) => readFileSync(new URL(`../src/pages/${p}`, import.meta.url), 'utf8')
  .replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ');
const home = text('index.astro');
const about = text('about.astro');
const aviation = text('work/aviation-platform.astro');
const discovery = text('work/baggage-discovery.astro');
const risk = text('work/risk-analysis.astro');
// Hidden for now (the underscore keeps Astro from building it); its figures must still agree.
const einvoicing = text('case-studies/_einvoicing.astro');
const record = (slug) => RECORDS.find((r) => r.slug === slug);
// Every word a record puts on a card.
const words = (r) => JSON.stringify(r);
const milestone = (years) => TIMELINE.find((m) => m.years === years);

test('BRS: a five-year roadmap and two Scrum teams wherever they appear, and the case counts no features', () => {
  const card = words(record('aviation-platform'));
  const said = `${milestone('2023–26').title} ${milestone('2023–26').detail}`;
  for (const [name, source] of [['aviation case study', aviation], ['its record', card], ['the 2023–26 milestone', said]]) {
    assert.match(source, /5-year roadmap|five-year roadmap/, `${name}: five-year roadmap`);
  }
  assert.match(aviation, /2 Scrum teams|two Scrum teams/i, 'the case study counts two Scrum teams');
  for (const [name, source] of [['aviation case study', aviation], ['its record', card], ['the timeline', words(TIMELINE)], ['home', home], ['about', about]]) {
    for (const [, count] of source.matchAll(/(\w+) Scrum teams/gi)) assert.match(count, /^(2|two)$/i, `${name}: two Scrum teams, never another count`);
  }
  // The case and its parts state the first release and the roadmap; they give no count of features.
  for (const source of [aviation, discovery, card, words(record('baggage-discovery'))]) {
    assert.doesNotMatch(source, /\b\d+\s+(?:product\s+)?features\b/);
  }
  // The scale is the airport's own count for the year the first release went live, not an older one.
  assert.match(aviation, /86\.75M bags through DXB in 2025/);
  assert.match(card, /DXB: 86\.75M bags in 2025/);
  for (const source of [aviation, card]) assert.doesNotMatch(source, /82M\+|in 2022/);
});

test('eInvoicing: 40+ applications in the hidden case, and no page or card that is built shows it', () => {
  assert.match(einvoicing, /40\+ (applications|apps)\b/);
  assert.doesNotMatch(einvoicing, /\b(30|35|45|50)\+ applications/, 'one figure only');
  for (const [name, source] of [['home', home], ['about', about], ['the timeline', words(TIMELINE)], ['the records', words(RECORDS)]]) {
    assert.doesNotMatch(source, /eInvoicing|e-invoicing|\/case-studies\/einvoicing/i, `${name}: no eInvoicing card, metric or milestone`);
  }
});

test('Integrated Risk Analysis: a 32% fall in leverage, and Felipe led its delivery', () => {
  const card = record('risk-analysis');
  assert.equal(card.result.value, '−32%');
  assert.match(card.result.label, /^trading-agent leverage/);
  assert.match(risk, /32% lower leverage|fell 32%/);
  assert.match(risk, /I led its delivery end to end/);
  assert.match(milestone('2021–22').title, /^Led delivery of an integrated market-risk framework/, 'the milestone says what the case study and CV say');
});
