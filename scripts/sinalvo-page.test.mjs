// The sinalvo case study quotes data/sinalvo/figures.json: the figures agree with each other, the page
// text and its card on the Lab bench quote them as recorded, and each chart draws every recorded value.
// They read the sources; they do not build the site.
// Run: node --test scripts/sinalvo-page.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  checkFigures, derived, openTenders, int, pct, brlFull, span,
  sectorChartData, funnelChartData, paymentChartData,
} from '../src/lib/case-studies/sinalvo.mjs';
import { sectorFigure, zoomFigure, zoomRows, paymentFigure } from '../src/lib/charts/sinalvo.mjs';
import { notices, week } from '../src/lib/pictures/notices.mjs';
import { SITE_PAGES } from '../src/lib/site-pages.mjs';
import { RECORDS } from '../src/data/records.ts';
import { openingProblems } from './check-content.mjs';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const figures = JSON.parse(read('data/sinalvo/figures.json'));
const source = read('src/pages/case-studies/sinalvo.astro');
const page = source.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ');
// The record behind sinalvo's card on the Lab bench.
const card = RECORDS.find((r) => r.slug === 'sinalvo');
const copy = () => JSON.parse(JSON.stringify(figures));
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const longDate = (iso) => { const [, m, d] = iso.split('-').map(Number); return `${d} ${MONTHS[m - 1]}`; };
// 2026-11-01, 2026-11-07 -> "1 to 7 November"
const dayRange = (from, to) => (from.slice(5, 7) === to.slice(5, 7)
  ? `${Number(from.slice(8))} to ${longDate(to)}` : `${longDate(from)} to ${longDate(to)}`);
const WORDS = ['none', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];

test('the recorded figures agree with each other', () => {
  assert.equal(checkFigures(figures), true);
  assert.equal(openTenders(figures), 87);
  const broken = copy();
  broken.probe.energyByModality[0].notices += 1;
  assert.throws(() => checkFigures(broken), /procurement types/);
  const towns = copy();
  towns.paymentRisk.tceSp.byGrade[0].towns += 1;
  assert.throws(() => checkFigures(towns), /towns by grade/);
  const labels = copy();
  labels.labels.discard -= 1;
  assert.throws(() => checkFigures(labels), /label classes/);
  const fake = copy();
  fake.synthetic = true;
  assert.throws(() => checkFigures(fake), /recorded results/);
});

test('the page text quotes the figures as recorded', () => {
  const f = figures;
  const d = derived(f);
  const p = f.probe;
  const l = f.labels;
  const dm = f.demand;
  const n = f.nextIdea;
  const k = f.killCriteria;
  const expected = [
    `${d.notices90} public notices`,
    `came to ${d.notices90}`,
    `about ${Math.round(d.energyNoticeShare90 * 100)}% of notices`,
    `a median of ${d.energyMedian90}`,
    `${f.models.scored} models scored`,
    'Seventeen business models',
    `fewer than ${k.signUps} free sign-ups`,
    `fewer than ${k.wouldPay} people saying they would pay, by week ${k.byWeek}`,
    `Gate 1 was set for ${longDate(k.gate1)}`,
    `${int(p.apiCalls)} API calls`,
    `${d.fileLists} calls timing out`,
    `a median of ${d.fileListSeconds} seconds`,
    `from ${dayRange(p.from, p.to)} 2026: ${d.weekNotices}`,
    `${d.weekEnergy} matched the energy terms (${d.weekEnergyShare})`,
    `${d.weekOpen} of those were open tenders`,
    `median estimated value of ${d.weekMedianTender}`,
    `Lighting and LED made up ${d.lightingShare} of the energy notices`,
    `${p.packagesRead} tender packages`,
    `a median of ${d.pages} pages, or about ${d.tokensThousands},000 tokens`,
    `${d.scanned} of pages scanned`,
    `about 1 in ${d.falseMatchOneIn} matches`,
    `${f.paymentRisk.buyers} public buyers`,
    `covered ${d.capagCoverage} of the energy tenders`,
    `${d.capagChanged} graded municipalities (${d.capagChangedShare}) changed letter`,
    `Among the ${d.siconfiFull} of buyers`,
    `had paid ${d.siconfiA} of the 2025 bills`,
    `for grade C it was ${d.siconfiC}`,
    `between ${d.gradeCLow} and ${d.gradeCHigh} of invoices within 30 days`,
    `one grade-A town paid ${d.oneGradeATown}`,
    `${l.rows}-row sample`,
    `a ${brlFull(l.ledBulbPurchase)} purchase of LED bulbs`,
    `about ${d.monthlyTenders} open energy tenders`,
    `roughly ${l.monthlyDirectEstimate} are direct energy work and about ${l.monthlyWithAdjacentEstimate}`,
    `from R$${f.competition.contrataxFromBrlPerMonth} a month`,
    `${dm.testCompaniesMin} to ${dm.testCompaniesMax} past winners`,
    `fewer than ${dm.stopIfFewerThan} in ${dm.outOf} showed interest`,
    `about US$${f.runningCostEstimateUsdPerMonth} a month`,
    `about ${n.newAppsPerMonthBefore} (August 2024 to July 2025) to about ${n.newAppsPerMonthAfter} (August to October 2026)`,
    `needed at least ${WORDS[n.cleanGapsRequired]} clean gaps`,
    `the typical new app had ${WORDS[n.medianInstallsNewApp]} install`,
    `About ${f.effort.hours} hours in one week`,
    `For ${f.paymentRisk.tceSp.towns} São Paulo towns, the probe measured payment timing`,
  ];
  for (const text of expected) assert.ok(page.includes(text), `page says "${text}"`);
  assert.equal(n.cleanGapsFound, 0);
  assert.match(page, /It had none\./);
  assert.equal(f.effort.moneySpent, 0);
  assert.match(page, /no money spent/);
  assert.equal(d.freeMarket, 0);
  assert.match(page, /The free electricity market, where my own experience sits, produced none\./);
  assert.equal(dm.buyerConversations, 0);
  assert.match(page, /No buyer was asked at any point\./);
});

test('eight checks ran and one did not, as the heading and the Lab card say', () => {
  const checks = source.match(/<li class="cs-check[ "]/g) ?? [];
  const gaps = source.match(/<li class="cs-check cs-check--gap"/g) ?? [];
  assert.equal(checks.length, 9);
  assert.equal(gaps.length, 1);
  const ran = checks.length - gaps.length;
  assert.match(page, new RegExp(`${WORDS[ran][0].toUpperCase()}${WORDS[ran].slice(1)} checks ran\\.`));
  assert.match(card.artifact.label, new RegExp(`\\b${ran} checks\\b`));
  const numbers = [...source.matchAll(/<span class="cs-check-n">(\d+)<\/span>/g)].map((m) => Number(m[1]));
  assert.deepEqual(numbers, [1, 2, 3, 4, 5, 6, 7, 8, 9]);
});

test('the day it died counts its own findings', () => {
  const start = source.indexOf('<Fold title="The day it died" id="decision">');
  assert.ok(start > 0);
  const fold = source.slice(start, source.indexOf('</Fold>', start));
  const found = (fold.match(/class="decision-card"/g) ?? []).length;
  const word = `${WORDS[found][0].toUpperCase()}${WORDS[found].slice(1)}`;
  assert.ok(fold.includes(`<p>${word} findings in one day, then an investor’s question.</p>`));
  assert.match(source, new RegExp(`<span>${word} findings, an investor-style review, build paused</span>`));
});

test('date spans read naturally within and across months', () => {
  assert.equal(span('2026-11-01', '2026-11-07'), '1 to 7 Nov');
  assert.equal(span('2026-11-01', '2026-11-07', '–'), '1–7 Nov');
  assert.equal(span('2026-08-05', '2026-11-02'), '5 Aug to 2 Nov');
});

test('the Lab card, the picture and the words give the same two numbers, as the probe recorded them', () => {
  const { all, open } = week(figures);
  assert.deepEqual([all, open], [figures.probe.notices, openTenders(figures)]);
  assert.equal(card.result.value, `${open} of ${int(all)}`);
  const words = source.slice(source.indexOf('<Fragment slot="words">'), source.indexOf('</Fragment>')).replace(/<[^>]+>/g, ' ');
  assert.ok(words.includes(`One week of that website is ${int(all)} notices. Of those, ${open} were energy tenders a supplier could bid on.`));
  assert.ok(notices(figures).description.startsWith(`${int(all)} small dots`));
  // "Most of the energy notices were for street lights and LED bulbs, and the part of the market I know best had none."
  assert.ok(derived(figures).lightingShare.replace('%', '') > 50);
  assert.equal(derived(figures).freeMarket, 0);
});

test('the page opens on its words, in plain sentences and with its own title', () => {
  const words = source.slice(source.indexOf('<Fragment slot="words">'), source.indexOf('</Fragment>')).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  assert.deepEqual(openingProblems(words), []);
  assert.ok(source.includes(`title={'${card.title} — Felipe Alves Lab'}`), 'the tab shows the card’s title');
  assert.match(source, /<ShortPage\s+title=\{card\.title\}\s+subject="Product test"/);
  const ids = [...source.matchAll(/<Fold title="[^"]+" id="([^"]+)">/g)].map((m) => m[1]);
  assert.deepEqual(ids, ['idea', 'approach', 'evidence', 'week', 'who-pays', 'decision', 'what-changed', 'ownership', 'public-context']);
});

test('the sector chart draws every sector, longest bar first, energy in the mark colour', async () => {
  const rows = sectorChartData(figures);
  const html = await sectorFigure(figures);
  assert.equal(rows.length, figures.pncp90.sectors.length);
  assert.equal(rows[0].share, 1);
  for (let i = 1; i < rows.length; i++) assert.ok(rows[i].formalTenders <= rows[i - 1].formalTenders);
  for (const s of figures.pncp90.sectors) {
    assert.ok(html.includes(`>${s.label.replace(/&/g, '&amp;')}</text>`), `${s.label} labelled`);
    assert.ok(html.includes(`>${int(s.formalTenders)} · median `), `${s.label} count`);
  }
  // Every bar is ink and only the energy bar is in the mark colour, in each of the two drawings.
  const bars = [...html.matchAll(/<g class="mark-rect role-mark bars_marks"[^>]*>(.*?)<\/g>/g)].map((m) => [...m[1].matchAll(/fill="(#[0-9a-f]{6})"/g)].map((f) => f[1]));
  assert.equal(bars.length, 2);
  for (const fills of bars) assert.deepEqual(fills, rows.map((r) => (r.focus ? '#a62c16' : '#191919')));
  assert.match(html, /Energy &amp; lighting, in red: 1,618 formal tenders, third-highest median of 9 sectors\./);
});

test('the zoom chart shows the week, the energy slice and what it was made of', async () => {
  const d = funnelChartData(figures);
  const rows = zoomRows(figures);
  // The two bars are whole: the slices of each step run from 0 to 1 with no gap.
  for (const step of [1, 2]) {
    const segs = rows.filter((r) => r.step === step);
    assert.equal(segs[0].start, 0);
    assert.ok(Math.abs(segs[segs.length - 1].end - 1) < 1e-12);
    for (let i = 1; i < segs.length; i++) assert.equal(segs[i].start, segs[i - 1].end);
  }
  const slice = rows.find((r) => r.key === 'energy');
  assert.ok(Math.abs(slice.end - slice.start - d.energyShare) < 1e-12);
  assert.equal(slice.zoomFrom, 1 - d.energyShare);
  const html = await zoomFigure(figures);
  for (const v of [d.notices, d.energy, d.open, d.other, ...d.work.map((w) => w.notices)]) {
    assert.ok(html.includes(int(v)), `${v} shown`);
  }
  assert.match(html, />173 energy \(0\.7%\)</);
  // Kinds of work are their own bars, zero included, filling to the 173.
  assert.match(html, />Free electricity market<\/text>/);
  assert.match(html, />0 · 0%<\/text>/);
});

test('the payment chart gives every grade its towns, and the range for grade C', async () => {
  const rows = paymentChartData(figures);
  const html = await paymentFigure(figures);
  for (const g of rows) {
    assert.ok(html.includes(`>${g.ungraded ? 'No grade' : `Grade ${g.grade}`} · ${g.towns} town${g.towns === 1 ? '' : 's'}</text>`), `grade ${g.grade} towns`);
    assert.ok(html.includes(`>${pct(g.paidWithin30Days)}`), `grade ${g.grade} value`);
  }
  assert.match(html, />86% \(towns 49%–100%\)<\/text>/);
  assert.match(html, /Grade D is a single town/);
});

test('every chart is drawn at build time, with a table view and its source', async () => {
  for (const html of [await sectorFigure(figures), await zoomFigure(figures), await paymentFigure(figures)]) {
    assert.match(html, /<svg [^>]*class="altair-svg" role="img" aria-label="[^"]{80,}"/);
    assert.match(html, /<details class="altair-table"><summary>Show the numbers<\/summary><table>/);
    assert.match(html, /<code>data\/sinalvo\/figures\.json<\/code>/);
    assert.match(html, /class="altair-figure cs-figure"/);
  }
  assert.match(source, /import figures from '\.\.\/\.\.\/\.\.\/data\/sinalvo\/figures\.json'/);
  assert.match(source, /css=\{\['lab', 'case-charts'\]\}/);
  assert.match(source, /<AltairCharts \/>/);
});

test('the case study is in the sitemap list and on the Lab bench, which lists every Lab record', () => {
  assert.ok(SITE_PAGES.includes('/case-studies/sinalvo'));
  assert.equal(card.world, 'lab');
  assert.equal(card.kind, 'Venture');
  assert.equal(card.href, '/case-studies/sinalvo');
});
