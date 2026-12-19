// The CV at /cv/felipe-alves-cv.pdf, printed from cv/felipe-alves-cv.html by scripts/cv-pdf.mjs.
// It states the site's facts in the site's words, leads with none of the figures the site retired, uses
// the site's fonts and colours, fits two A4 pages, and the PDF is printed from the current source.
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
const plain = (html) => html.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();

test('the PDF is printed from the current source, on two A4 pages at most', () => {
  assert.ok(existsSync(join(root, PDF)) && existsSync(join(root, SUMS)));
  assert.equal(read(SUMS), sumsText(), 'run node scripts/cv-pdf.mjs after changing the CV');
  const pdf = readFileSync(join(root, PDF)).toString('latin1');
  const pages = /<<(?:(?!>>)[^])*?\/Type \/Pages(?:(?!>>)[^])*?>>/.exec(pdf)?.[0] ?? '';
  assert.ok(['1', '2'].includes(/\/Count (\d+)/.exec(pages)?.[1]), 'two pages at most');
  const boxes = [...pdf.matchAll(/\/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/g)].map((m) => [Number(m[1]), Number(m[2])]);
  assert.ok(boxes.length >= 1 && boxes.every(([w, h]) => Math.abs(w - 595) < 1 && Math.abs(h - 842) < 1), 'A4');
  // The margins sit on the page, so a second page keeps them, and no role breaks across the two.
  assert.match(cv, /@page\{size:A4;margin:[\d.]+mm [\d.]+mm [\d.]+mm\}/);
  assert.match(cv, /\.job\{[^}]*break-inside:avoid/);
});

test('it says who I am as the site does', () => {
  const home = read('src/pages/index.astro');
  const role = plain(/<p class="home-role">([^]*?)<\/p>/.exec(home)[1]);
  const line = plain(/<h1 id="home-title">([^]*?)<\/h1>/.exec(home)[1]);
  assert.equal(plain(/<p class="role">([^]*?)<\/p>/.exec(cv)[1]), role);
  assert.equal(plain(/<p class="line">([^]*?)<\/p>/.exec(cv)[1]), line);
  const footer = read('src/components/SiteFooter.astro');
  for (const href of ['mailto:hello@felipealveslab.com', 'https://www.linkedin.com/in/felipealves7']) {
    assert.ok(footer.includes(`href="${href}"`) && cv.includes(`href="${href}"`), `${href}, as in the footer`);
  }
  assert.ok(cv.includes('href="https://felipealveslab.com/work"'), 'the case studies');
});

test('its results are the Work cases’ results, in the site’s words', () => {
  const baggage = record('aviation-platform');
  const risk = record('risk-analysis');
  assert.equal(figureText(baggage.result), 'First release live · core reconciliation');
  assert.ok(text.includes('First release live') && text.includes('core reconciliation') && text.includes('five-year roadmap'));
  // The operation's scale is the airport's count for the year the first release went live.
  assert.ok(baggage.context.includes('86.75M bags in 2025') && text.includes('86.75M bags (DXB, 2025)'));
  // The airline's on-time rate describes its whole operation, not this release, so neither states it.
  for (const source of [text, JSON.stringify(baggage)]) assert.doesNotMatch(source, /99\.9%/);
  // The parts of the case read the same on the CV: the research, and the industry's word for a container.
  const discovery = record('baggage-discovery');
  assert.match(discovery.result.value, /^116 people$/);
  assert.ok(text.includes('116 people interviewed'), 'the discovery case’s 116 people');
  assert.ok(text.includes('ULD (unit load device)'), 'ULD, spelled out once');
  assert.ok(text.includes(risk.result.value), 'the risk case’s −32%');
  assert.ok(text.includes(risk.result.label), 'against the previous 12-month average');
  assert.equal((text.match(/40\+ applications/g) ?? []).length, 2, 'the same 40+ in the band and in its bullet');
  // The bank's rule for the risk result: what I led and how leverage moved are separate claims.
  const sentences = text.split(/(?<=[.;])\s+/);
  assert.ok(sentences.some((s) => /fell 32%/.test(s)), 'the bullet states the fall');
  for (const s of sentences.filter((s) => /32%/.test(s))) assert.doesNotMatch(s, /\bLed\b|reduc/i, s);
});

test('neither the CV nor the Work cards lead with a figure the site retired, or with the payroll rule', () => {
  assert.doesNotMatch(text, /75 features/i);
  assert.doesNotMatch(text, /payroll/i, 'the payroll rule is an example on its case page, not a highlight');
  const finance = record('finance-forecasting');
  assert.doesNotMatch(`${finance.title} ${finance.result.value}`, /payroll|adopted/i, 'the payroll rule is one of the four gaps, not the headline');
  assert.match(figureText(finance.result), /^4 gaps closed between forecast and actual: /);
  assert.doesNotMatch(cv, /signature/i);
});

test('it uses the site’s own fonts and colours, with ink only on the orange', () => {
  for (const m of cv.matchAll(/url\("([^"]+)"\)/g)) {
    assert.match(m[1], /^\.\.\/public\/fonts\/inter-[a-z-]+\.woff2$/, 'Inter from the site’s own files');
    assert.ok(existsSync(join(root, 'cv', m[1])), m[1]);
  }
  const tokens = read('public/css/tokens.css').toUpperCase();
  for (const [hex] of cv.matchAll(/#[0-9A-Fa-f]{6}\b/g)) assert.ok(tokens.includes(hex.toUpperCase()), `${hex} is a token`);
  assert.match(cv, /--orange:#E64D2E/);
  assert.match(cv, /\.results\{[^}]*background:var\(--orange\)/);
  for (const cls of ['result', 'result-value', 'result-label', 'result-where']) {
    assert.doesNotMatch(cv, new RegExp(`\\.${cls}\\{[^}]*color:`), `.${cls} keeps the ink it inherits`);
  }
  assert.doesNotMatch(cv, /font-family:[^;}]*(?:mono|(?<!sans-)serif)/i, 'Inter only: no mono, no serif');
});
