// Tests for the figures, charts and code cells on /lab/aviation-reliability, pinned to the saved files in
// data/aviation-reliability/, data/aviation-minutes/ and data/aviation-shutdown/. The picture itself is tested in
// scripts/story-pages.test.mjs, the November 2025 fold in scripts/aviation-shutdown-page.test.mjs.
// Run: node --test scripts/aviation-page.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import {
  parseMonths, sum, value, overview, matched, checkAgainstSaved, reconcile, changeBars,
  parseHistogram, binLabel, fmtRelative, fmtValue, METRIC_ORDER,
} from '../src/lib/aviation/metrics.mjs';
import { STAGES, excerpt, sourceSummary } from '../src/lib/aviation/notebook.mjs';
import { flightPanels } from '../src/lib/aviation/panels.mjs';
import { fillLabCharts } from '../src/lib/lab/charts.mjs';
import { monthRows, delayRows } from '../src/lib/charts/aviation.mjs';
import { readDaily } from '../pipelines/aviation-shutdown/analyse.mjs';

const dir = fileURLToPath(new URL('../data/aviation-reliability/', import.meta.url));
const read = (f) => readFileSync(dir + f, 'utf8');
const json = (f) => JSON.parse(read(f));
const rows = parseMonths(read('mart_month.csv'));

test('the monthly totals cover 20 months and 11,730,351 scheduled flights', () => {
  const o = overview(rows);
  assert.equal(o.months, 20);
  assert.equal(o.flights, 11730351);
  assert.equal(o.from, '2025-01');
  assert.equal(o.to, '2026-08');
});

test('January to August of both years matches the saved analysis, count by count', () => {
  const m = matched(rows);
  assert.deepEqual(m.years, [2025, 2026]);
  assert.deepEqual(m.months, [1, 2, 3, 4, 5, 6, 7, 8]);
  assert.equal(checkAgainstSaved(m, json('cached-results.json')), true);
  assert.equal(m.before.scheduled, 4680482);
  assert.equal(m.after.scheduled, 4728732);
});

test('a single changed count stops the build', () => {
  const saved = json('cached-results.json');
  saved.jan_aug_2026.cancelled += 1;
  assert.throws(() => checkAgainstSaved(matched(rows), saved), /cancelled, 2026/);
});

test('rates are sums divided by sums, and an empty denominator gives null', () => {
  const t = sum(rows.filter((r) => r.year === 2026));
  assert.equal(value(t, 'cancellation_rate'), t.cancelled / t.scheduled);
  assert.equal(value({ ...t, scheduled: 0 }, 'cancellation_rate'), null);
  assert.equal(fmtValue('arrival_otp', null), 'n/a');
});

test('180 of 180 monthly totals match the counts taken straight from the BTS files', () => {
  const r = reconcile(rows, json('independent-raw-totals.json'));
  assert.equal(r.comparisons, 180);
  assert.equal(r.matched, 180);
  assert.deepEqual(r.mismatches, []);
  const tampered = json('independent-raw-totals.json');
  tampered[3].on_time += 1;
  const bad = reconcile(rows, tampered);
  assert.equal(bad.matched, 179);
  assert.deepEqual(bad.mismatches, ['2025-04: on_time']);
});

test('malformed monthly totals are refused', () => {
  const text = read('mart_month.csv');
  assert.throws(() => parseMonths(text.replace('2025-01,2025,1,539747', '2025-01,2025,1,539748')), /do not add up/);
  assert.throws(() => parseMonths(text.replace('source_period', 'period')), /lack the column/);
  const lines = text.trim().split('\n');
  assert.throws(() => parseMonths([...lines, lines[1]].join('\n')), /appears twice/);
});

test('a change is written with its sign, and nothing when it rounds to nothing', () => {
  assert.equal(fmtRelative(2, 3), '+50.0%');
  assert.equal(fmtRelative(9.3319, 9.3261), '−0.1%');
  assert.equal(fmtRelative(9.331, 9.329), '0%');
});

test('the change bars show each measure against the year before, scaled to the largest', () => {
  const bars = changeBars(matched(rows));
  assert.deepEqual(bars.map((b) => b.key), METRIC_ORDER);
  const canc = bars.find((b) => b.key === 'cancellation_rate');
  assert.equal(canc.percent, 100);
  assert.equal(canc.text, '+39.8%');
  assert.ok(bars.every((b) => Math.abs(b.percent) <= 100));
  assert.ok(Math.abs(bars.find((b) => b.key === 'mean_signed_delay').change) < 0.1);
});

test('the delay histogram holds every observed arrival, in contiguous 15-minute bins', () => {
  const bins = parseHistogram(read('delay_histogram.csv'));
  assert.equal(bins.length, 16);
  assert.equal(bins.reduce((n, b) => n + b.flights, 0), overview(rows).observed);
  assert.equal(binLabel(-60), 'More than 30 min early');
  assert.equal(binLabel(-15), '1–15 min early');
  assert.equal(binLabel(0), 'On time to 14 min late');
  assert.equal(binLabel(15), '15–29 min late');
  assert.equal(binLabel(180), '180 min or more late');
  assert.equal(bins.filter((b) => b.late).length, 12);
  assert.throws(() => parseHistogram('bin_start,flights\n0,1\n15,2'), /expected 15-minute bins/);
});

test('the charts take every month of each measure, and every band', () => {
  const { rows: data, years } = monthRows(rows);
  assert.deepEqual(years, [2025, 2026]);
  for (const key of METRIC_ORDER) {
    const m = data.filter((r) => r.measure === key);
    assert.equal(m.length, 12, key);
    assert.equal(m.filter((r) => r.before !== null).length, 12, `${key} 2025`);
    assert.equal(m.filter((r) => r.after !== null).length, 8, `${key} 2026`);
    // The snapshot ends in August 2026: later months say so rather than look pending.
    assert.deepEqual(m[11].readout, ['Dec', [m[11].readout[1][0], '2025'], ['not in snapshot', '2026']]);
  }
  const bands = delayRows(parseHistogram(read('delay_histogram.csv')));
  assert.deepEqual(bands.map((b) => b.tick), ['< \u221230', '\u221230', '\u221215', '0', '15', '30', '45', '60', '75', '90', '105', '120', '135', '150', '165', '180+']);
  assert.equal(bands.filter((b) => b.late).length, 12);
});

test('every code cell shows lines from a byte-identical copy of the code that ran', () => {
  const sums = json('source-code-checksums.json');
  const list = Array.isArray(sums) ? sums : sums.files ?? Object.entries(sums).map(([path, v]) => ({ path, sha256: typeof v === 'string' ? v : v.sha256 }));
  const byName = new Map(list.map((e) => [String(e.path ?? e.file).split('/').pop(), e.sha256]));
  for (const f of readdirSync(dir + 'code')) {
    const h = createHash('sha256').update(readFileSync(dir + 'code/' + f)).digest('hex');
    assert.equal(h, byName.get(f), `${f} differs from the package`);
  }
  for (const stage of STAGES) {
    for (const cell of stage.cells) {
      const e = excerpt(read('code/' + cell.file), cell);
      assert.ok(e.code.includes(cell.anchor));
    }
  }
  assert.throws(() => excerpt('a\nb', { file: 'x', from: 1, to: 2, anchor: 'zzz' }), /no longer contain/);
});

test('the download record lists 20 verified archives', () => {
  const s = sourceSummary(json('source-manifest.json'));
  assert.equal(s.archives, 20);
  assert.equal(s.first, '2025-01');
  assert.equal(s.last, '2026-08');
});

test('the saved validation summary reports the passing build', () => {
  const v = json('validation-summary.json');
  assert.equal(v.passed, true);
  assert.equal(v.dbt_data_tests, 92);
  assert.equal(v.dbt_models, 9);
  assert.equal(v.python_tests, 8);
  assert.equal(v.independent_monthly_kpi_checks, 180);
});

// The page text (src/content/lab/aviation-reliability.md) repeats figures by hand. Pin each one to the
// saved files, so a change in the data or a typo fails the build instead of reaching the page.
const md = readFileSync(fileURLToPath(new URL('../src/content/lab/aviation-reliability.md', import.meta.url)), 'utf8');
const pts = (pp) => `${Math.abs(pp).toFixed(2)} points`;
const pctWhole = (r) => `${Math.floor(r * 100)}%`;

test('the results table on the page matches the recomputed figures', () => {
  const m = matched(rows);
  assert.ok(md.includes(`| Scheduled flights | ${m.before.scheduled.toLocaleString('en-GB')} | ${m.after.scheduled.toLocaleString('en-GB')} |`));
  for (const x of m.metrics) {
    const line = `| ${x.label} | ${fmtValue(x.key, x.before)} | ${fmtValue(x.key, x.after)} |`;
    assert.ok(md.includes(line), `missing or wrong row: ${line}`);
  }
});

test('the mix, uncertainty and pipeline sentences match the saved analysis', () => {
  const a = json('analysis-results.json');
  const v = json('validation-summary.json');
  const fm = a.fixed_mix;
  assert.ok(md.includes(`The network-wide fall is ${pts(a.raw_otp_change_pp)}`));
  assert.ok(md.includes(`${fm.strata.toLocaleString('en-GB')} groups`));
  assert.ok(md.includes(`with at least ${fm.minimum_observed_each_year} arrivals each`));
  assert.ok(md.includes(`it is ${pts(fm.common_unadjusted_difference_pp)} as measured and ${pts(fm.difference_pp)} with the mix held fixed`));
  assert.ok(md.includes(`cover ${pctWhole(Math.min(fm.coverage_2025, fm.coverage_2026))} of each year's arrivals`));
  const s5 = a.fixed_mix_sensitivity['5'];
  const s50 = a.fixed_mix_sensitivity['50'];
  assert.ok(md.includes(`fixed-mix fall is ${pts(s5.difference_pp)}, on ${pctWhole(Math.min(s5.coverage_2025, s5.coverage_2026))} of arrivals`));
  assert.ok(md.includes(`with 50 it is ${pts(s50.difference_pp)}, on ${pctWhole(Math.min(s50.coverage_2025, s50.coverage_2026))}`));
  const b = a.block_bootstrap;
  assert.ok(md.includes(`${b.repetitions.toLocaleString('en-GB')} repetitions`));
  assert.ok(md.includes(`at −${Math.abs(b.low_pp).toFixed(2)} to +${b.high_pp.toFixed(2)} points`));
  assert.ok(b.low_pp < 0 && b.high_pp > 0, 'the page says the range includes zero');
  assert.ok(md.includes(`${v.dbt_models} models, ${v.dbt_data_tests} data tests passed, and ${v.python_tests} Python tests passed`));
  const r = reconcile(rows, json('independent-raw-totals.json'));
  assert.ok(md.includes(`in all ${r.comparisons} comparisons, 9 measures for each of ${rows.length} months`));
  assert.ok(md.includes(`In total ${overview(rows).flights.toLocaleString('en-GB')} scheduled flights`));
});

// ---------- The story, its answers and the picture's counts ----------
const story = json('../aviation-minutes/story.json');
const has = (text) => assert.ok(md.includes(text), `the page should say: ${text}`);
const whole = (n) => n.toLocaleString('en-US');
const per100 = (y) => ((100 * y.onTime) / y.scheduled).toFixed(1);
const [y25, y26] = [story.years[2025], story.years[2026]];
const NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August'];
const each = NAMES.map((name, i) => {
  const [a, b] = [2025, 2026].map((year) => rows.find((r) => r.year === year && r.month === i + 1));
  return { name, more: b.cancelled - a.cancelled, later: value(b, 'mean_signed_delay') - value(a, 'mean_signed_delay') };
});

test('the flights counted by the minute are the flights of the monthly table', () => {
  const m = matched(rows);
  for (const [mine, theirs] of [[y25, m.before], [y26, m.after]]) {
    assert.deepEqual(
      [mine.scheduled, mine.cancelled, mine.diverted, mine.unclassified, mine.landed, mine.onTime, mine.delaySum],
      [theirs.scheduled, theirs.cancelled, theirs.diverted, theirs.unclassified, theirs.observed_arrivals, theirs.on_time, theirs.arrival_delay_sum],
    );
    assert.equal(mine.perMinute.length, 240);
    const minutes = mine.perMinute.reduce((t, n, i) => t + n * (mine.from + i), mine.before.sum + mine.after.sum);
    assert.equal(minutes, mine.delaySum, 'and so are their minutes');
    assert.equal(mine.perMinute.slice(0, 60).reduce((a, b) => a + b, mine.before.flights), mine.early);
  }
  assert.equal(story.standin, undefined, 'counted from the records');
});

test('the title, the finding and the story quote the recomputed figures', () => {
  const m = matched(rows), get = (k) => m.metrics.find((x) => x.key === k);
  const [delay, was] = [fmtValue('mean_signed_delay', get('mean_signed_delay').after), fmtValue('mean_signed_delay', get('mean_signed_delay').before)];
  const finding = /^finding: "(.*)"$/m.exec(md)[1], canc = (v) => fmtValue('cancellation_rate', v);
  assert.equal(delay, was, 'the same average both years');
  assert.ok(finding.includes(delay.replace(' min', ' minutes')));
  assert.ok(finding.includes(`from ${canc(get('cancellation_rate').before)} to ${canc(get('cancellation_rate').after)}`));
  has(`that the ruler balances at ${delay.replace(' min', ' minutes')} late.`);
  has(`### A year later, the same ${parseFloat(delay)}.`);
  has(`${whole(y26.cancelled - y25.cancelled)} more flights were cancelled`);
  assert.ok(y25.early / y25.landed > 0.5, 'most still land early');
});

test('the day in Seattle is the one the records of November hold', () => {
  const { day } = story, [head, ...lines] = readFileSync(fileURLToPath(new URL('../data/aviation-shutdown/daily-airport.csv', import.meta.url)), 'utf8').trim().split('\n').map((l) => l.split(','));
  const saved = Object.fromEntries(lines.find((l) => l[0] === day.date && l[1] === day.airport).map((v, i) => [head[i], Number(v)]));
  assert.deepEqual([day.scheduled, day.cancelled, day.diverted, day.landed, day.onTime, day.delaySum],
    [saved.scheduled, saved.cancelled, saved.diverted, saved.observed_arrivals, saved.on_time, saved.arrival_delay_sum]);
  assert.equal(day.flights.length, day.scheduled);
  assert.equal(day.flights.filter((f) => f[2] !== null).reduce((a, f) => a + f[2], 0), day.delaySum);
  assert.equal(new Date(`${day.date}T00:00:00Z`).toLocaleDateString('en-GB', { weekday: 'long', timeZone: 'UTC' }), 'Tuesday');
  has(`11 November 2025, ${day.scheduled} flights on the board.`);
  has(`${day.early} of the ${day.landed} that landed beat the timetable.`);
  has(`### On average, ${Math.abs(Math.round(day.delaySum / day.landed))} minutes early.`);
  has(`### ${day.cancelled} flights aren't on the ruler.`);
  has(`Of the ${day.cancelled} cancelled, ${saved.cancelled_nas} were cancelled for the air traffic system.`);
  has(`for the ${day.scheduled} flights scheduled to leave Seattle-Tacoma.`);
});

test('the answers quote the recomputed figures: the months that met in the middle, and what got worse', () => {
  const [later, earlier] = [each.filter((x) => x.later > 0), each.filter((x) => x.later < 0)];
  assert.deepEqual([later.map((x) => x.name), earlier.length], [['January', 'March', 'August'], 5]);
  has('January, March and August of 2026 ran later than the year before, the other five months ran earlier');
  has(`January, March and August ran later in 2026, by ${later.map((x) => x.later.toFixed(2)).join(', ').replace(/, (\S+)$/, ' and $1')} minutes.`);
  const sizes = earlier.map((x) => -x.later);
  has(`The other five months ran earlier, by ${Math.min(...sizes).toFixed(2)} to ${Math.max(...sizes).toFixed(2)}.`);
  has(`${per100(y25)} landed on time in 2025 and ${per100(y26)} in 2026`);
  has(`Cancellations went from ${whole(y25.cancelled)} to ${whole(y26.cancelled)}, and four in five of the extra ones came in January, February and March.`);
  const extra = y26.cancelled - y25.cancelled, winter = each.slice(0, 3).reduce((a, x) => a + x.more, 0);
  assert.equal((winter / extra).toFixed(1), '0.8');
  has(`Of the ${whole(extra)} extra cancellations, ${whole(winter)} came in January, February and March.`);
  has(`Cancel every late flight in the country and it stays at ${per100(y26)}%.`);
  const t = matched(rows), late = (x) => x.positive_delay_sum / x.observed_arrivals, early = (x) => (x.positive_delay_sum - x.arrival_delay_sum) / x.observed_arrivals;
  has(`Minutes late went from ${late(t.before).toFixed(2)} to ${late(t.after).toFixed(2)} for each flight that landed. Minutes early, which count as minus, went from ${early(t.before).toFixed(2)} to ${early(t.after).toFixed(2)}.`);
  assert.ok(Math.abs(t.after.cancelled / t.after.scheduled / (t.before.cancelled / t.before.scheduled) - 1.4) < 0.01, 'up by two fifths');
});

test('the answer on November 2025, and the days the average was not blind, come from the daily file', () => {
  const daily = readDaily(readFileSync(fileURLToPath(new URL('../data/aviation-shutdown/daily-exposure.csv', import.meta.url)), 'utf8'));
  const total = (from, to) => daily.filter((d) => d.date >= from && d.date <= to).reduce((t, d) => ({ scheduled: t.scheduled + d.scheduled, cancelled: t.cancelled + d.cancelled, landed: t.landed + d.observed_arrivals, sum: t.sum + d.arrival_delay_sum }), { scheduled: 0, cancelled: 0, landed: 0, sum: 0 });
  const [before, order] = [total('2025-10-01', '2025-11-06'), total('2025-11-07', '2025-11-16')];
  assert.deepEqual([before, order].map((t) => Number((t.scheduled / t.cancelled).toPrecision(1))), [200, 20]);
  assert.equal(Math.round(order.sum / order.landed - before.sum / before.landed), 2);
  has('For ten days, 1 flight in 20 was cancelled instead of 1 in 200, and the average delay moved by about two minutes.');
  assert.ok(story.day.date >= '2025-11-07' && story.day.date <= '2025-11-16', 'that Tuesday was one of those days');
  const [worst, tuesday] = [total('2025-11-09', '2025-11-09'), total(story.day.date, story.day.date)];
  has(`On 9 November 2025, ${((100 * worst.cancelled) / worst.scheduled).toFixed(2)}% of flights were cancelled and the rest landed ${(worst.sum / worst.landed).toFixed(2)} minutes late on average.`);
  has(`Across the country that Tuesday, ${whole(tuesday.cancelled)} of ${whole(tuesday.scheduled)} flights were cancelled and the average was ${(tuesday.sum / tuesday.landed).toFixed(2)} minutes late.`);
});

test('the fold on the picture and the one on the months quote the saved counts', () => {
  has(`together they are ${whole(Math.round(y25.landed / 1000))} dots for 2025 and ${whole(Math.round(y26.landed / 1000))} for 2026`);
  has(`**Diverted flights aren't drawn:** ${whole(y25.diverted)} in 2025 and ${whole(y26.diverted)} in 2026, about 3 in every 1,000.`);
  for (const y of [y25, y26]) assert.equal(Math.round((1000 * y.diverted) / y.scheduled), 3);
  const d = json('analysis-results.json').delay_distribution, bands = parseHistogram(read('delay_histogram.csv'));
  has(`up to ${whole(Math.max(y25.latest, y26.latest))} minutes late.`);
  const total = bands.reduce((n, b) => n + b.flights, 0), early = bands.filter((b) => b.start < 0).reduce((n, b) => n + b.flights, 0);
  has(`### Where ${whole(total)} flights landed`);
  has(`${Math.round((100 * early) / total)}% of arrivals were early. The middle one was ${-d.median} minutes early. One in ten was ${d.p90} minutes late or more, and one in a hundred ${d.p99} minutes or more.`);
});

const panelFiles = () => ({
  months: read('mart_month.csv'), delays: read('delay_histogram.csv'),
  code: Object.fromEntries(readdirSync(dir + 'code').map((f) => [`../../data/aviation-reliability/code/${f}`, read(`code/${f}`)])),
  manifest: json('source-manifest.json'), independent: json('independent-raw-totals.json'), validation: json('validation-summary.json'), platforms: json('external.json'),
});

test('every fold with a panel is filled from the saved files, and a wrong file stops the build', async () => {
  const panels = await flightPanels(panelFiles()), markers = [...md.matchAll(/<div data-lab-chart="([^"]+)"><\/div>/g)].map((m) => m[1]);
  assert.deepEqual(markers.sort(), Object.keys(panels).sort());
  const html = fillLabCharts('<div data-lab-chart="flight-pipeline"></div>', panels);
  assert.equal(html.split('<li>').length - 1, STAGES.length);
  assert.match(html, /<p>20 monthly archives, 2025-01 to 2026-08, about 599 MB, become one tested monthly table in five steps\./);
  assert.match(html, /92 data tests passed on 9 dbt models, and 8 Python tests, in the project's own build\. 180 of 180 monthly totals match/);
  assert.doesNotMatch(html, /<details open|undefined|NaN/);
  assert.ok(html.includes('arrival_delay_minutes&lt;15'), 'code is escaped, not read as tags');
  await assert.rejects(flightPanels({ ...panelFiles(), delays: read('delay_histogram.csv').replace(/^(180\.0,)(\d+)/m, (_, a, n) => a + (Number(n) + 1)) }), /do not add up/);
  const wrong = panelFiles(); wrong.independent[0].cancelled += 1;
  await assert.rejects(flightPanels(wrong), /disagree with the independent counts/);
  const missing = panelFiles(); delete missing.code['../../data/aviation-reliability/code/ingest.py'];
  await assert.rejects(flightPanels(missing), /No copy of ingest\.py/);
});

// External platforms: data/aviation-reliability/external.json is a dated record of a signed-out check.
const ext = json('external.json');

test('the external record points only at the expected public hosts', () => {
  assert.match(ext.checked, /^\d{4}-\d{2}-\d{2}$/);
  assert.match(ext.tableau.url, /^https:\/\/public\.tableau\.com\/app\/profile\/felipealves7\/viz\/BTSFlightReliability\//);
  assert.match(ext.tableau.embed.script, /^https:\/\/public\.tableau\.com\/javascripts\/api\/viz_v1\.js$/);
  assert.match(ext.tableau.embed.staticImage, /^https:\/\/public\.tableau\.com\/static\/images\//);
  assert.equal(ext.tableau.view, 'BTSFlightReliability/Flightreliability');
  assert.match(ext.kaggle.notebook.url, /^https:\/\/www\.kaggle\.com\/code\/felipealves7\//);
  assert.match(ext.kaggle.dataset.url, /^https:\/\/www\.kaggle\.com\/datasets\/felipealves7\//);
  assert.ok(Date.parse(ext.tableau.lastPublished) > Date.parse(ext.tableau.firstPublished));
});

test('the dashboard figures recorded in the check match what this repository computes', () => {
  const shown = (t) => ({
    arrival_otp: `${(value(t, 'arrival_otp') * 100).toFixed(2)}%`,
    cancellation_rate: `${(value(t, 'cancellation_rate') * 100).toFixed(2)}%`,
    mean_positive_delay: value(t, 'mean_positive_delay').toFixed(2),
    mean_signed_delay: `${value(t, 'mean_signed_delay').toFixed(2)} min`,
    scheduled: t.scheduled.toLocaleString('en-GB'),
    scheduled_on_time_success: `${(value(t, 'scheduled_on_time_success') * 100).toFixed(2)}%`,
  });
  const byMonths = ext.tableau.checks.filter((c) => c.year && typeof c.shown === 'object' && !c.source);
  assert.equal(byMonths.length, 3);
  for (const c of byMonths) {
    const t = sum(rows.filter((r) => r.year === c.year && c.months.includes(r.month)));
    assert.deepEqual(c.shown, shown(t), c.state);
  }
  // The dashboard refreshes daily from the flight-runs branch, so it can show months after this page's snapshot.
  const later = ext.tableau.checks.find((c) => c.source === 'flight-runs');
  assert.ok(later && typeof later.shown === 'object', 'one check reads a month from the flight-runs file');
  assert.equal(rows.filter((r) => r.year === later.year && later.months.includes(r.month)).length, 0, 'that month is after the saved snapshot');
  assert.match(later.note, /flight-runs/);
  const newer = parseMonths(readFileSync(fileURLToPath(new URL('../data/aviation-reliability-refresh/mart_month-2026-09.csv', import.meta.url)), 'utf8'));
  assert.deepEqual(later.shown, shown(sum(newer.filter((r) => r.year === later.year && later.months.includes(r.month)))), later.state);
  assert.match(ext.tableau.checked, /^\d{4}-\d{2}-\d{2}$/);
  assert.ok(ext.tableau.checked >= ext.checked, 'the Tableau check is not older than the first check');
  assert.ok(Date.parse(ext.tableau.lastPublished) <= Date.parse(`${ext.tableau.checked}T23:59:59Z`), 'checked after it was republished');
});

test('the shutdown view recorded in the check shows the rates this repository computes', () => {
  const view = ext.tableau.shutdownView;
  assert.match(view.url, /^https:\/\/public\.tableau\.com\/app\/profile\/felipealves7\/viz\/BTSFlightReliability\/Shutdowncuts$/);
  assert.equal(view.view, 'BTSFlightReliability/Shutdowncuts');
  const results = JSON.parse(readFileSync(fileURLToPath(new URL('../data/aviation-shutdown/results.json', import.meta.url)), 'utf8'));
  assert.deepEqual(Object.keys(view.shown), results.periods.map((p) => p.key));
  for (const p of results.periods) {
    for (const g of ['both', 'one', 'none']) assert.equal(view.shown[p.key][g], `${(p[g].cancellation_rate * 100).toFixed(2)}%`, `${p.key} ${g}`);
  }
});

test('the page links the checked platforms, and the dashboard loads from the recorded address', async () => {
  for (const url of [ext.tableau.url, ext.tableau.shutdownView.url, ext.kaggle.notebook.url, ext.kaggle.dataset.url]) assert.ok(md.includes(url), url);
  const place = (await flightPanels(panelFiles()))['flight-dashboard']();
  assert.ok(place.includes(`data-name="${ext.tableau.view}"`) && place.includes(`data-script="${ext.tableau.embed.script}"`));
  // The script reads every value the place carries, and asks for nothing on a phone or before the fold is open.
  const script = readFileSync(fileURLToPath(new URL('../public/js/flight-dashboard.js', import.meta.url)), 'utf8');
  const names = [...place.matchAll(/data-([a-z-]+)=/g)].map((m) => m[1].replace(/-(.)/g, (_, c) => c.toUpperCase()));
  for (const name of names) assert.match(script, new RegExp(`\\bd\\.${name}\\b`), name);
  assert.match(script, /\(min-width: 1000px\)/);
  assert.match(script, /new IntersectionObserver/);
  assert.doesNotMatch(script, /https?:/, 'its address is in the record, not in the script');
  const route = readFileSync(fileURLToPath(new URL('../src/pages/lab/[slug].astro', import.meta.url)), 'utf8');
  assert.ok(route.includes("'aviation-reliability': ['flight-dashboard']"));
});
