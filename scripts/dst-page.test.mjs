// Pins the figures on /lab/spring-clock-change-road-deaths to data/dst-crashes/results.json and
// story.json, so a rerun that changes a number fails here until the page is updated. The chart is drawn
// from the same results when the site is built (charts/dst_days.py, src/lib/charts/dst.mjs; tested in
// scripts/altair-charts.test.mjs), and the picture is tested in scripts/story-pages.test.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { formatOf, seriesOf, storyProblems } from './check-content.mjs';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const r = JSON.parse(read('data/dst-crashes/results.json'));
const s = JSON.parse(read('data/dst-crashes/story.json'));
const page = read('src/content/lab/spring-clock-change-road-deaths.md');
const int = (n) => n.toLocaleString('en-US');
const n3 = (x) => x.toFixed(3);
const iv = (e) => `${n3(e.interval95[0])} to ${n3(e.interval95[1])}`;
const has = (s) => assert.ok(page.includes(s), `page should include: ${s}`);

test('the page is a story in The Human Variable, in the story’s own shape', () => {
  assert.equal(seriesOf(page), 'human-variable');
  assert.equal(formatOf(page), 'story');
  assert.deepEqual(storyProblems(page), []);
});

const { change, none } = s.facts;
const pct = (e) => Math.round((e.ratio - 1) * 100);
const step = (line) => new RegExp(`^### ${line.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\n\\n(.+)$`, 'm').exec(page)?.[1] ?? assert.fail(`no step: ${line}`);

test('the title, the finding and the answer quote the saved figures', () => {
  const front = (key) => new RegExp(`^${key}: "(.*)"$`, 'm').exec(page)[1];
  const lives = Math.round(r.main.excessDeathsPerYear);
  assert.equal(front('title'), `Every March, the US loses an hour. And about ${lives} lives.`);
  assert.ok(front('finding').includes(`road deaths run ${pct(change)}% above normal: about ${lives} extra deaths a year`));
  assert.equal(front('  value'), `+${pct(change)}%`);
  assert.ok(Math.abs(change.extraPerSpring - lives) < 3, 'the two ways of counting give about the same number of lives');
});

test('every number in the story is the saved one', () => {
  assert.match(step('This is Virginia, in March 2007.'), /Neither did Virginia\./);
  assert.equal(s.springs.change[0], 2007);
  assert.equal(step('2007'), `${Math.round(s.extra.change[0])} more people died than in a normal week.`);
  assert.equal(step('The ups and downs cancelled out. Five days didn\'t.'), `From Monday to Friday, ${Math.round(change.week)} people die instead of ${Math.round(change.ordinaryWeek)}. By Saturday, it's over.`);
  assert.match(step('Maybe March is just like that?'), /^Until 2006, the clocks changed in April\. .* eleven springs of it, .* Nothing\.$/);
  assert.equal(none.springs, 11);
  assert.ok(none.interval95[0] < 1 && none.interval95[1] > 1, 'with the hour left alone, the week is an ordinary one');
  assert.match(step('Nobody sees it happen.'), /less than one extra death/);
  assert.ok(change.extraPerState < 1);
  const caption = page.slice(page.indexOf('## The story'), page.indexOf('###'));
  assert.ok(caption.includes(`over ${change.springs} springs`));
  // By Saturday, it's over: the front line is back to an ordinary day.
  const front = s.lines.change.at(-1), day = (o) => front[o + 14];
  assert.ok([1, 2, 3, 4, 5].every((o) => day(o) > 0.05) && Math.abs(day(6)) < 0.02);
});

test('every number in the answers is the saved one', () => {
  has(`The first week of April runs ${Math.round((r.placebos[1].rateRatio - 1) * 100)} to ${Math.round((r.eras[0].rateRatio - 1) * 100)}% high whether the clocks change or not`);
  const [day, dark] = r.sun;
  assert.ok(day.excessPerYear > 4 * dark.excessPerYear, 'most of the extra crashes happened with the sun up');
  assert.ok(r.standard.interval95[1] > 1, 'Arizona and Hawaii: a hint and not proof');
});

test('the checks quote the picture’s figures', () => {
  has(`the front one holds ${change.states - 1} states and Washington DC over ${change.springs} springs: ${change.years[0]} to ${change.years[1]}, without 2020`);
  has(`${int(change.deaths)} deaths on ${change.days} days against ${int(change.ordinaryDeaths)} on ${change.ordinaryDays}`);
  has(`The ratio is ${n3(change.ratio)} (95% interval ${iv(change)}), or ${Math.round(change.extraPerSpring)} more deaths a spring (${change.extraInterval95.join(' to ')}). Shared between ${change.states} places, it's ${change.extraPerState} each.`);
  has(`${int(none.deaths)} deaths on ${none.days} days against ${int(none.ordinaryDeaths)} on ${none.ordinaryDays}. The ratio is ${n3(none.ratio)} (${iv(none)}).`);
  has(`in ${s.extra.change.filter((x) => x < 0).length} of the ${change.springs} springs in the picture fewer people died than in a normal week`);
});

test('the two essays keep their figures', () => {
  assert.doesNotMatch(page, /Felipe writes this section\./);
  const m = r.main;
  const below = r.perYear.filter((y) => y.rateRatio < 1);
  has(`about ${Math.round((m.rateRatio - 1) * 100)}% higher`);
  has(`roughly ${Math.round(m.excessDeathsPerYear)} deaths a year`);
  has(`about ${Math.round(m.excessDeathsPerYear)} lives to a country`);
  has(`${below.length} of ${r.perYear.length} years show no rise`);
});

test('the chart sits once in How I know, after the result it shows', () => {
  const marker = '<div data-lab-chart="dst"></div>';
  const at = page.indexOf(marker);
  assert.equal(page.split(marker).length, 2);
  assert.ok(at > page.indexOf('### All 28 springs') && at < page.indexOf('### The three comparisons'));
  assert.ok(at > page.indexOf('<summary>How I know</summary>') && at < page.indexOf('<summary>What could make this wrong</summary>'));
});

test('headline figures', () => {
  const m = r.main;
  has(`rate ratio ${n3(m.rateRatio)}, 95% interval ${iv(m)}`);
  has(`${int(m.treat)} crashes on ${m.treatDays} work-week days against ${int(m.control)} on ${m.controlDays} comparison days`);
  has(`about ${Math.round(m.excessPerYear)} extra fatal crashes a year (interval ${Math.round(m.excessInterval95[0])} to ${Math.round(m.excessInterval95[1])})`);
  has(`${Math.round(m.excessDeathsPerYear)} extra deaths a year (interval ${Math.round(m.excessDeathsInterval95[0])} to ${Math.round(m.excessDeathsInterval95[1])})`);
  has(`${((m.rateRatio - 1) * 100).toFixed(1)}% higher`);
});

test('comparison table rows', () => {
  for (const e of [...r.eras.slice(0, 2), r.standard, ...r.placebos]) {
    has(`| ${int(e.treat)} on ${e.treatDays} days | ${int(e.control)} on ${e.controlDays} days | ${n3(e.rateRatio)} (${iv(e)}) |`);
  }
  has(`${n3(r.did.ratio)} (${iv(r.did)})`);
  has(`2007–2015: ${n3(r.eras[2].rateRatio)} (${iv(r.eras[2])})`);
  has(`2016–2024 without 2020: ${n3(r.eras[3].rateRatio)} (${iv(r.eras[3])})`);
});

test('level of detail, sun join and replication figures', () => {
  const [am, pm] = r.timeOfDay;
  has(`${n3(am.rateRatio)} (${iv(am)}), ${int(am.treat)} against ${int(am.control)}`);
  has(`${n3(pm.rateRatio)} (${iv(pm)}), ${int(pm.treat)} against ${int(pm.control)}`);
  const [day, dark] = r.sun;
  has(`sun up rose ${n3(day.rateRatio)} (${iv(day)})`);
  has(`${n3(dark.rateRatio)} (${iv(dark)})`);
  const below = r.perYear.filter((y) => y.rateRatio < 1);
  has(`${below.length} of ${r.perYear.length} years are below 1.0`);
  const lo = r.perYear.reduce((a, b) => (b.rateRatio < a.rateRatio ? b : a));
  const hi = r.perYear.reduce((a, b) => (b.rateRatio > a.rateRatio ? b : a));
  has(`ranges from ${n3(lo.rateRatio)} (${lo.year}) to ${n3(hi.rateRatio)} (${hi.year})`);
  const post = r.chart.post.filter((d) => d.offset >= 1 && d.offset <= 5).map((d) => d.index);
  has(`${n3(Math.min(...post))} to ${n3(Math.max(...post))} each day since 2007`);
  const [fritz, smith] = r.replication;
  has(`${n3(fritz.rateRatio)} (${iv(fritz)}); ${Math.round(fritz.excessDeathsPerYear)} deaths a year`);
  has(`${n3(smith.rateRatio)} (${iv(smith)}); ${Math.round(smith.excessDeathsPerYear)} deaths a year`);
  has(`With 2020 the main ratio is ${n3(r.with2020.rateRatio)} (${iv(r.with2020)})`);
  const y = r.symmetric;
  has(`main ratio becomes ${n3(y.main.rateRatio)} (${iv(y.main)}), the April placebo ${n3(y.placeboPost.rateRatio)} (${iv(y.placeboPost)}), the March change ${n3(y.post.rateRatio)} (${iv(y.post)}) and the April change ${n3(y.pre.rateRatio)} (${iv(y.pre)})`);
});

test('data counts and checks', () => {
  const d = r.data;
  has(`${int(d.rows)} crash records, ${int(d.deaths)} deaths`);
  has(`${d.droppedUnknownDate} records with an unknown month or day`);
  has(`${int(d.sunJoined)} of ${int(d.crashWindowPairs)} crash-window records`);
  has(`${int(d.sunAgreement.agree)} of ${int(d.sunAgreement.both)} agree`);
  has(`(${((d.sunAgreement.agree / d.sunAgreement.both) * 100).toFixed(1)}%)`);
  has(`The ${int(d.sunAgreement.both - d.sunAgreement.agree)} misses`);
  has(`every one of the ${int(d.crashes)} kept records`);
  const cols = d.layouts.map((l) => l.columns);
  has(`${Math.min(...cols)} to ${Math.max(...cols)} columns`);
  has(`about ${Math.round(r.standard.control / r.standard.nYears)} fatal crashes on the 15 comparison days`);
});
