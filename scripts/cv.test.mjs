// The CV at /cv/felipe-alves-cv.pdf, printed from cv/felipe-alves-cv.html by scripts/cv-pdf.mjs.
// It states the site's facts in the site's words, leads with none of the figures the site retired, reads in
// one column, uses the site's colours, fits two A4 pages, and the PDF is printed from the current source.
// Run: node --test scripts/cv.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { RECORDS } from '../src/data/records.ts';
import { figureText } from '../src/lib/records.mjs';
import { SOURCE, PDF, SUMS, sumsText } from './cv-pdf.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = (p) => readFileSync(join(root, p), 'utf8');
const cv = read(SOURCE);
const text = cv
  .replace(/<style>[^]*?<\/style>/, '')
  .replace(/<!--[^]*?-->/g, '')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&amp;/g, '&')
  .replace(/\s+/g, ' ');
const record = (slug) => RECORDS.find((r) => r.slug === slug);

test('the PDF is printed from the current source, on two A4 pages at most', () => {
  assert.ok(existsSync(join(root, PDF)) && existsSync(join(root, SUMS)));
  assert.equal(read(SUMS), sumsText(), 'run node scripts/cv-pdf.mjs after changing the CV');
  const pdf = readFileSync(join(root, PDF)).toString('latin1');
  const pages = /<<(?:(?!>>)[^])*?\/Type \/Pages(?:(?!>>)[^])*?>>/.exec(pdf)?.[0] ?? '';
  assert.ok(['1', '2'].includes(/\/Count (\d+)/.exec(pages)?.[1]), 'two pages at most');
  const boxes = [...pdf.matchAll(/\/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/g)].map((m) => [Number(m[1]), Number(m[2])]);
  assert.ok(boxes.length >= 1 && boxes.every(([w, h]) => Math.abs(w - 595) < 1 && Math.abs(h - 842) < 1), 'A4');
  // The margins sit on the page, so a second page keeps them; a role never breaks across the two, and an
  // employer with several roles breaks only between them.
  assert.match(cv, /@page\{size:A4;margin:[\d.]+mm [\d.]+mm [\d.]+mm\}/);
  assert.match(cv, /\.job\{[^}]*break-inside:avoid/);
  assert.match(cv, /\.role\{[^}]*break-inside:avoid/);
});

test('it reads in one column, with the site’s contact details and no phone number', () => {
  // One column keeps text extraction in reading order, as application systems read it.
  assert.doesNotMatch(cv, /grid-template-columns|columns:/);
  assert.match(cv, /<h1 class="name">Felipe Alves<\/h1>/);
  const footer = read('src/components/SiteFooter.astro');
  for (const href of ['mailto:hello@felipealveslab.com', 'https://www.linkedin.com/in/felipealves7']) {
    assert.ok(footer.includes(`href="${href}"`) && cv.includes(`href="${href}"`), `${href}, as in the footer`);
  }
  assert.ok(cv.includes('href="https://felipealveslab.com"') && cv.includes('href="https://felipealveslab.com/lab"'));
  // This copy is public: the phone number goes only on CVs sent to an employer.
  assert.doesNotMatch(text, /\+\s?\d{2,3}[\s\d]{7,}/, 'no phone number on the public CV');
});

test('its facts are the Work cases’ and the Lab’s, in the site’s words', () => {
  const baggage = record('aviation-platform');
  const risk = record('risk-analysis');
  assert.equal(figureText(baggage.result), 'First release live · core reconciliation');
  assert.ok(text.includes('core reconciliation that went live first') && text.includes('five-year roadmap'));
  assert.ok(text.includes('that went live first and now covers every bag at DXB'), 'what the first release covers today');
  // The scale is the airport's count for the year the first release went live, worded as the airport's.
  assert.ok(read('src/pages/work/aviation-platform.astro').includes('86.75M bags through DXB in 2025') && text.includes('DXB, which handled 86.75M bags in 2025'));
  // The airline's on-time rate describes its whole operation, not this release, so neither states it.
  for (const source of [text, JSON.stringify(baggage)]) assert.doesNotMatch(source, /99\.9%/);
  // The parts of the case read the same on the CV: the research, and the industry's word for a container.
  const discovery = record('baggage-discovery');
  assert.match(discovery.result.value, /^116 people$/);
  assert.ok(text.includes('116 people interviewed'), 'the discovery case’s 116 people');
  assert.ok(text.includes('ULD (unit load device)'), 'ULD, spelled out once');
  // The bank's rule for the risk result: what I led and how leverage moved are separate claims.
  const comparison = 'against the previous 12-month average';
  assert.ok(risk.result.label.endsWith(comparison) && text.includes(comparison));
  const sentences = text.split(/(?<=[.;])\s+/);
  // The market's size when the framework went live (Abraceel, September 2022) is the market's, never the count monitored.
  assert.ok(sentences.some((s) => /in a market of more than 480 power traders\.$/.test(s)), 'the market at launch');
  for (const s of sentences.filter((s) => /480 power traders/.test(s))) assert.doesNotMatch(s, /32%|monitored/, s);
  // Measured once, in the framework's first month of operation, and the CV says so.
  assert.ok(sentences.some((s) => /^In its first month of operation, leverage across the monitored traders fell 32%/.test(s)), 'the fall and its month');
  for (const s of sentences.filter((s) => /32%/.test(s))) assert.doesNotMatch(s, /\bLed\b|reduc/i, s);
  assert.equal((text.match(/40\+ applications/g) ?? []).length, 1, 'the e-invoicing bullet');
  // The lineage I traced is the receipts side of the forecast, not the whole product.
  assert.match(text, /receipts forecast’s lineage/);
  assert.doesNotMatch(text, /the forecast’s end-to-end lineage/);
  // The Lab's figures are the Lab pages' own.
  const flights = read('src/content/lab/aviation-reliability.md');
  for (const figure of ['11,730,351', '92 data tests', '9.33 minutes', '1.57%', '2.20%']) {
    assert.ok(text.includes(figure) && flights.includes(figure), figure);
  }
  const ledger = read('src/content/lab/ask-the-ledger.md');
  assert.ok(ledger.includes('answered 116 of 120') && ledger.includes('With the open web it got 35'));
  assert.ok(text.includes('116 of 120 right; from the open web, 35'));
});

test('neither the CV nor the Work cases lead with a figure the site retired, and the payroll rule is one of four gaps', () => {
  assert.doesNotMatch(text, /75 features/i);
  // A small rule change, stated as it was: one of the four gaps, never a bullet or a result of its own.
  assert.equal((text.match(/payroll/gi) ?? []).length, 1);
  assert.match(text, /Closed four gaps between forecast and actual at their source, from the payroll rule \(the most frequent pay date, not the earliest\)/);
  const finance = record('finance-forecasting');
  assert.doesNotMatch(`${finance.title} ${finance.result.value}`, /payroll|adopted/i, 'the payroll rule is one of the four gaps, not the headline');
  assert.match(figureText(finance.result), /^4 gaps closed between forecast and actual: /);
  assert.ok(text.includes('Closed four gaps between forecast and actual'), 'the CV and the case count the same gaps');
  assert.doesNotMatch(cv, /signature/i);
});

test('it is set in one typeface from public/fonts, in the site’s ink, grey and mark red, with one orange rule', () => {
  for (const m of cv.matchAll(/url\("([^"]+)"\)/g)) {
    assert.match(m[1], /^\.\.\/public\/fonts\/inter-[a-z-]+\.woff2$/, 'Inter, from the repository’s own files');
    assert.ok(existsSync(join(root, 'cv', m[1])), m[1]);
  }
  const tokens = read('public/css/tokens.css').toUpperCase();
  // The orange rule and the light grey ones are the CV's own; every other colour is one of the site's.
  for (const [hex] of cv.replace(/--(?:rule|orange):#[0-9A-F]{6}/g, '').matchAll(/#[0-9A-Fa-f]{6}\b/g)) assert.ok(tokens.includes(hex.toUpperCase()), `${hex} is a token`);
  assert.match(cv, /--orange:#E64D2E/);
  assert.match(cv, /\.head\{[^}]*border-bottom:[^;}]*var\(--orange\)/, 'the orange rule under the name');
  assert.equal((cv.match(/var\(--orange\)/g) ?? []).length, 1, 'orange nowhere else, and never on text');
  assert.doesNotMatch(cv, /font-family:[^;}]*(?:mono|(?<!sans-)serif)/i, 'Inter only: no mono, no serif');
});
