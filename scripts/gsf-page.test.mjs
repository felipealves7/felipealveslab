// The page on Brazil's GSF (/lab/brazil-gsf): every figure in its words against the saved results, the results against
// the files they come from, and the picture against both. Run: node --test scripts/gsf-page.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { describe, still, wetYears } from '../src/lib/stories/gsf.mjs';
import { monthHtml, monthName } from '../src/lib/lab/gsf-month.mjs';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const json = (p) => JSON.parse(read(p));
/** Rows of a file whose fields may be quoted. */
const csv = (p) => {
  const [head, ...rows] = read(p).trim().split(/\r?\n/).map((l) => [...l.matchAll(/(?:^|,)(?:"([^"]*)"|([^,]*))/g)].map((m) => m[1] ?? m[2]));
  return rows.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i]])));
};
const page = read('src/content/lab/brazil-gsf.md');
const R = json('data/brazil-gsf/results.json');
const S = json('data/brazil-gsf/story.json');
const says = (text) => assert.ok(page.includes(text), `the page says "${text}"`);
const f1 = (v) => v.toFixed(1).replace('-', '−');
const n0 = (v) => Math.round(v).toLocaleString('en');
/** What each year brings in, in R$ million, when the dam sells `sold` of its 100 MW ahead. */
const brings = (sold) => S.dam.value.map((v, i) => v + sold * S.dam.swing[i]);
const edge = (sold) => {
  const p = brings(sold), low = Math.min(...p), high = Math.max(...p);
  return { low: Math.round(low), high: Math.round(high), bad: S.dam.years[p.indexOf(low)], good: S.dam.years[p.indexOf(high)] };
};
const mean = (a) => a.reduce((n, v) => n + v, 0) / a.length;

const front = (key) => new RegExp(`^${key}: "(.*)"$`, 'm').exec(page)[1];
const guarantees = Object.fromEntries(csv('data/brazil-gsf/dam_guarantee.csv').map((r) => [r.dam, Number(r.guarantee_mw)]));
const component = read('src/components/StoryGsf.astro');

test('the page says GSF before anything else, and explains it from one dam up before any result', () => {
  assert.equal(front('subject'), 'GSF, the Generation Scaling Factor', 'on the line above the title');
  for (const key of ['question', 'finding', '  label']) assert.match(front(key), /\bGSF\b/, key);
  says('Black is the share they delivered, the GSF.');
  const lines = [...page.slice(page.indexOf('## The story'), page.indexOf('## So what is GSF')).matchAll(/^### (.+)$/gm)].map((m) => m[1]);
  assert.deepEqual(lines.slice(0, 5), ['Say you own a dam.', "You don't choose when it runs.", 'So all the dams share one pot.', 'You sold 100 MW. You got 73 MW.', 'The GSF has been under 100% every year since 2014.']);
  says('Every owner gets the same % of what they may sell. That % is the GSF, the Generation Scaling Factor.');
  says('On top, the power all the dams made. Underneath, all they may sell, called their guarantee');
  // Who does what, so that nobody takes one for another.
  says('The ministry sets each guarantee, ONS decides when the dams run, and ANEEL regulates.');
});

test('the long version by someone else is one page, in Portuguese and through a translation that says what it is', () => {
  const long = 'https://www.comerc.com.br/panorama/o-que-e-gsf';
  says(`The trader Comerc tells [the long version](${long}) well in Portuguese, or [in English through Google's automatic translation](https://translate.google.com/translate?sl=pt&tl=en&u=${long}), odd words included.`);
});

test('100 MW in homes', () => {
  const each = (176519 * 1e6) / 82.9e6, homes = (100 * 8760 * 1000) / each; // EPE: 176,519 GWh in 82.9 million homes, 2024.
  says(`Brazil's 82.9 million homes [used ${n0(each)} kilowatt-hours each]`);
  says(`enough for about ${(Math.round(homes / 1e4) * 1e4).toLocaleString('en')} of them`);
  assert.equal(Math.round(homes / 1e5) * 1e5, 400000);
  says('The government lets it sell 100 MW, enough for 400,000 homes.');
});

test('the river: sixteen dams at the heights the operator records, each one pouring into the next', () => {
  const file = csv('data/brazil-gsf/ons_river_2021.csv');
  assert.deepEqual(S.river, file.map((r) => ({ dam: r.dam, level: Number(r.level_m), foot: Number(r.foot_m) })));
  assert.ok(file.every((r) => r.days === '365' && ['GRANDE', 'PARANÁ'].includes(r.river)));
  assert.equal(file.length, 16);
  says(`The same water passes through ${file.length} dams, one below the other.`);
  says('### Sixteen dams on the same water');
  S.river.forEach((d, i) => {
    assert.ok(d.level > d.foot, d.dam);
    assert.ok(!i || d.level <= S.river[i - 1].foot + 0.2, `${d.dam} starts where ${S.river[i - 1]?.dam} ends`);
  });
  const [first, last] = [S.river[0], S.river.at(-1)];
  says(`From Camargos, ${Math.round(first.level)} metres above the sea, down the Grande and then the Paraná to Itaipu, ${Math.round(last.level)} metres.`);
  assert.deepEqual([first.dam, S.river[3].dam, last.dam], ['CAMARGOS', 'FURNAS', 'ITAIPU']);
  says('Furnas, the fourth, holds its water back to show the idea');
  for (const name of ['Camargos, {Math.round(river[0].level)} m above the sea', 'Itaipu, {Math.round(river.at(-1)!.level)} m']) assert.ok(component.includes(name), name);
});

test('the pot: eight of the 32 dams, evenly spread, and the one share they were all credited', () => {
  const own = csv('data/brazil-gsf/ons_dam_2021.csv').map((r) => ({ dam: r.dam, own: (100 * Number(r.generated_mw)) / guarantees[r.dam] })).sort((a, b) => b.own - a.own);
  const eight = [0, 4, 9, 13, 18, 22, 27, 31].map((i) => own[i]).sort((a, b) => (a.dam < b.dam ? -1 : 1));
  assert.deepEqual(S.pool.dams.map((d) => d.dam), eight.map((d) => d.dam));
  S.pool.dams.forEach((d, i) => assert.ok(Math.abs(d.own - eight[i].own) < 0.06, d.dam));
  assert.equal(S.pool.credited, R.dams_2021.credited);
  says('The picture shows eight of them, evenly spread from the most to the least and side by side in alphabetical order.');
});

test('every figure in the story and the answers says what it measures', () => {
  // A number over 12 has a unit, a currency or a date's shape right beside it; small counts are written out or plain.
  const told = page.slice(page.indexOf('## The story'), page.indexOf('## If you want to check my work')).replace(/\]\([^)]*\)/g, ']').replace(/<div.*<\/div>/g, '');
  const bare = [...told.matchAll(/(.{0,24})(?<![\d.,$])(\d[\d,.]*\d|\d)(%?)(.{0,26})/g)].filter(([, before, n, pct, after]) => {
    const v = Number(n.replace(/,/g, '').replace(/\.$/, ''));
    if (pct || /R?\$$|C\$$/.test(before) || (/^\d{4}$/.test(n) && v > 1900 && v < 2100) || v <= 12) return false;
    return !/^ (MW|years|billion|million|lawsuits|homes|dams|[a-z]+ billion)/.test(after) && !/(MW of every|of every|kept the|the other) $/.test(before);
  }).map((m) => m[0]);
  assert.deepEqual(bare, []);
});

test('the year table is the saved one, in %, and each year’s account closes', () => {
  for (const [year, y] of Object.entries(R.years)) {
    const row = [y.delivered, y.kept, y.let_go, y.brought].map((v) => `${f1(v)}%`).join(' | ');
    says(`| ${year}${y.months < 12 ? ', to November' : ''} | ${row} |`);
    assert.ok(Math.abs(y.delivered + y.kept + y.let_go - y.brought) < 0.02, year);
    assert.ok(Math.abs(y.delivered + y.missing - 100) < 0.011, year);
    assert.ok(Math.abs(y.delivered - (100 * y.delivered_mw) / y.guarantee_mw) < 0.01, `${year}: the GSF is the delivered power over the guarantee`);
  }
});

test('the story: 73% in 2021, 90% in 2023 with 10% let go, and no year at 100% since 2014', () => {
  says('### You sold 100 MW. You got 73 MW.');
  says('That was 2021, with a GSF of 73%. You had to buy the other 27 MW in a drought');
  assert.equal(Math.round(R.years[2021].delivered), 73);
  says('In 2023 the rivers brought enough for 100%. The GSF was 90%. The other 10% went over the top.');
  assert.ok(R.years[2023].brought >= 100 && Math.round(R.years[2023].delivered) === 90 && Math.round(R.years[2023].let_go) === 10);
  says(`The dams were ${n0(R.years[2023].guarantee_mw - R.years[2023].delivered_mw)} MW short of the guarantee, on average over the year, and let ${n0(R.years[2023].let_go_mw)} MW go.`);
  const every = Object.entries(R.gsf_since_2014);
  says(`That's ${every.length} years in a row`);
  assert.ok(every.every(([, v]) => v < 100));
  assert.equal(every[0][0], '2014');
  const early = every.slice(0, 5).map(([, v]) => `${f1(v)}%`);
  says(`${early.slice(0, 4).join(', ')} and ${early[4]}`);
  assert.deepEqual(wetYears(S), [2022, 2023, 2026]);
  says('### It happened in 2022 and 2026 too.');
});

test('the guarantee: how much power it is, and how much of what Brazil uses', () => {
  const last = [2023, 2024, 2025, 2026].map((y) => R.years[y].guarantee_mw);
  says('called their guarantee: 53,000 MW, two thirds of what Brazil uses.');
  assert.ok(last.every((v) => Math.round(v / 1000) === 53), last.join());
  assert.ok([2024, 2025, 2026].every((y) => Math.abs(R.guarantee_share_of_use[y] - 66.7) < 2.5));
  assert.equal(Math.round(100 * (1 - R.years[2023].guarantee_mw / R.years[2022].guarantee_mw)), 4);
  says('it was cut about 4% in 2023, and the GSF still ended at 90%');
});

test('one GSF, many dams: what each one made of its own guarantee in the drought, and what the pool credited', () => {
  const made = csv('data/brazil-gsf/ons_dam_2021.csv').map((r) => ({ dam: r.dam, mw: Number(r.generated_mw), hours: Number(r.hours) }));
  const own = made.map((r) => (100 * r.mw) / guarantees[r.dam]);
  assert.equal(made.length, R.dams_2021.count);
  assert.ok(made.every((r) => r.hours === 8760), 'every hour of the year');
  says(`I checked the ${made.length} dams with more than 250 MW in that review`);
  assert.ok(Object.values(guarantees).every((v) => v > 250));
  says(`None of the ${made.length} made its whole guarantee in 2021: they run from ${Math.round(Math.min(...own))}% to ${Math.round(Math.max(...own))}%.`);
  assert.ok(own.every((v) => v < 100));
  for (const dam of ['Tucuruí', 'Nova Ponte']) {
    const mw = made.find((r) => r.dam === dam).mw, share = Math.round((100 * mw) / guarantees[dam]);
    says(`| ${dam} | ${n0(guarantees[dam])} MW | ${n0(mw)} MW | ${share}% | ${Math.round(R.dams_2021.credited)}% |`);
  }
});

test('the month by hand: the division, the megawatts and the money all add up', () => {
  const m = R.month, whole = R.years[2021];
  const million = (mw, price) => (mw * m.hours * price) / 1e6;
  assert.equal(f1((100 * m.delivered_mw) / m.guarantee_mw), f1(m.gsf_pct));
  assert.equal(f1(m.credited_mw + m.bought_mw), '100.0');
  assert.equal(million(m.sold_mw, m.fixed_price_brl).toFixed(2), m.sold_million.toFixed(2));
  assert.ok(Math.abs(million(m.bought_mw, m.price_brl) - m.bought_million) < 0.03);
  assert.equal((m.sold_million - m.bought_million).toFixed(2), m.net_million.toFixed(2));
  says(`August 2021 was the worst month of eight years: a GSF of ${Math.round(m.gsf_pct)}%. Having sold 100 MW, a dam lost R$${Math.round(-m.net_million)} million:`);
  says(`The pool generated ${n0(m.delivered_mw)} MW against a guarantee of ${n0(m.guarantee_mw)} MW, which is ${f1(m.gsf_pct)}%. The price averaged R$${m.price_brl}`);
  says(`100 MW × ${m.hours} hours × R$${m.fixed_price_brl} = R$${m.sold_million} million`);
  says(`${f1(m.bought_mw)} MW × ${m.hours} hours × R$${m.price_brl} = R$${m.bought_million} million`);
  says(`R$${-m.net_million} million down`);
  says(`owners had put ${Math.round(100 * (m.guarantee_mw / whole.guarantee_mw - 1))}% more of it into August than into an average month of 2021`);
  const html = monthHtml(m);
  assert.equal(monthName(m.month), 'August 2021');
  for (const text of ['30,979 MW delivered', '64,090 MW guaranteed', '<b>48.3%</b>', '+14.35', '−22.44', '−8.09', '74,400 megawatt-hours']) assert.ok(html.includes(text), text);
  // The month's guarantee is above the year's average, and the caption says why: more than most months got.
  const year = csv('data/brazil-gsf/pool_month.csv').filter((x) => x.month.startsWith('2021-')).map((x) => Number(x.guarantee_mw));
  assert.equal(year.length, 12);
  assert.ok(year.filter((mw) => mw < m.guarantee_mw).length > 6);
  assert.ok(html.includes('Owners spread the year’s guarantee over its months, and August got more than most.'));
});

test('two thirds of the gap is dry rivers', () => {
  const sum = (k) => Object.values(R.years).reduce((n, y) => n + y[k], 0), missing = sum('missing'), came = sum('came_and_missed');
  says(`the eight years fall ${Math.round(missing)} percentage points short`);
  says(`In ${Math.round(came)} of them the water had come; the other ${Math.round(missing - came)} are dry rivers`);
  assert.ok(Math.abs((missing - came) / missing - 2 / 3) < 0.04);
});

test('the hour: four in the morning until 2019, noon since 2023, and a quarter of Brazil’s homes', () => {
  const { before, after, share } = S.day, top = (d) => d.indexOf(Math.max(...d));
  assert.equal(top(before), 4);
  assert.equal(top(after), 12);
  says(`peaked at 4 am, ${n0(Math.max(...before))} MW on average`);
  says(`The peak is ${share.before}% of 2019's guarantee`);
  says(`water worth ${Math.round(share.before)}% of what the dams may sell`);
  says(`The river doesn't: ${Math.round(share.after)}% of what they may sell goes over, enough for a quarter of Brazil's homes.`);
  says(`it peaks at noon, ${n0(Math.max(...after))} MW, which is ${share.after}% of the guarantee`);
  assert.equal(f1((100 * Math.max(...before)) / R.years[2019].guarantee_mw), f1(share.before));
  assert.equal(csv('data/brazil-gsf/ons_spill_hour.csv')[0].month.slice(0, 4), '2015');
  says('from 2015, where the data starts');
  says('stayed between 1,300 and 1,500 MW from 10 am to 10 pm');
  assert.ok(before.slice(10, 23).every((v) => v > 1300 && v < 1500));
  const homes = 176519e3 / (366 * 24); // GWh in 2024, a leap year, as MW on average.
  says(`which is ${n0(homes)} MW on average`);
  assert.equal(Math.round(homes), R.day.homes_2024_mw);
  says(`The noon peak is ${Math.round((100 * Math.max(...after)) / homes)}% of that.`);
});

test('how much to sell: the shares, the worst and best years in R$ million, and the years held out', () => {
  for (const sold of [100, 73, 0]) {
    const e = edge(sold);
    says(`| ${sold} MW | R$${e.low} million (${e.bad}) | R$${e.high} million (${e.good}) |`);
  }
  const [all, some] = [edge(100), edge(73)];
  says(`Sell all 100 MW, and the 12 years since 2015 run from R$${all.low} million to R$${all.high} million. Sell 73 MW, and it's R$${some.low} million to R$${some.high} million.`);
  says(`### Back to your dam. ${all.bad} brings in R$${all.low} million.`);
  assert.equal(all.bad, 2021);
  assert.equal(S.dam.best, 73);
  assert.equal(Math.round(R.sell.steadiest), 73);
  for (const sold of [0, 40, 73, 100]) assert.ok(Math.abs(mean(brings(sold)) - S.dam.average) < 0.05, `selling ${sold} MW leaves the average year where it is`);
  says(`an average year, R$${Math.round(S.dam.average)} million`);
  assert.ok(Math.abs((R.sell.average_year_brl * 100 * 8760) / 1e6 - S.dam.average) < 0.05, 'a megawatt-hour of guarantee, over a year');
  says(`R$${R.sell.average_year_brl} for each megawatt-hour of guarantee, or R$${Math.round(S.dam.average)} million over a year's 876,000`);
  says(`puts it between ${Math.round(R.sell.interval_95[0])} and ${Math.round(R.sell.interval_95[1])} MW (95%)`);
  const without = Object.values(R.sell.without_each_year);
  says(`keeps it between ${Math.round(Math.min(...without))} and ${Math.round(Math.max(...without))} MW`);
  const { chosen, million } = R.sell.held_out;
  says(`the share is ${Math.round(chosen)} MW`);
  says('Chosen using only 2015 to 2020, it nearly halved the swings of the next six years.');
  assert.ok(million.chosen.spread / million.all.spread > 0.5 && million.chosen.spread / million.all.spread < 0.55);
  says("That it's also 2021's GSF is a coincidence.");
  assert.equal(Math.round(R.years[2021].delivered), S.dam.best);
  says(`its worst year brings in R$${Math.round(million.chosen.worst)} million, against R$${Math.round(million.all.worst)} million when everything is sold`);
  says(`a spread of R$${Math.round(million.chosen.spread)} million against R$${Math.round(million.all.spread)} million`);
});

test('the price: what power costs in the months the dams fall short', () => {
  says(`R$${R.price.average_brl} a megawatt-hour`);
  says(`it averaged R$${R.price.when_short_brl}, ${Math.round(R.price.extra_pct)}% more`);
  says(`in the months the dams fell short, it cost ${Math.round(R.price.extra_pct)}% more`);
});

test('the still draws a glass for every year, in ink and one orange, with its percentage', () => {
  const svg = still(S);
  for (const y of S.years) assert.ok(svg.includes(`>${Math.round(y.delivered)}%</text>`), `${y.year}`);
  assert.ok(svg.includes('>100%: all they may sell</text>'));
  assert.ok(component.includes('<span>100%: all they may sell</span>'), 'the line has one name');
  assert.equal(svg.split('fill="#D23E20"').length - 1, S.years.filter((y) => y.orange >= 0.5).length);
  assert.match(describe(S), /is the GSF, .*73% in 2021.*In 2022, 2023 and 2026 orange fills the rest/);
});

test('the page counts the models and the data tests the folder holds', () => {
  const schema = read('pipelines/brazil-gsf/dbt/models/schema.yml');
  const models = [...schema.matchAll(/^ {2}- name: \w+$/gm)].length;
  const own = readdirSync(new URL('../pipelines/brazil-gsf/dbt/tests/', import.meta.url)).filter((f) => f.endsWith('.sql')).length;
  const tests = [...schema.matchAll(/\b(?:unique|not_null|accepted_values)\b/g)].length + own;
  assert.deepEqual([models, tests], [11, 33]);
  says(`Eleven models take the public records of four institutions to one table a month, and ${tests} tests stand between them and this page.`);
  says(`SQL and dbt on DuckDB with ${tests} data tests`);
  assert.ok(read('pipelines/brazil-gsf/README.md').includes(`with ${tests} data tests`));
});
