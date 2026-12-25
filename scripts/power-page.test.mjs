// The lockdown and power-load page: every figure in its story comes from data/power-lockdown/story.json, and every
// other one from results.json. The picture and the story's shape are in scripts/story-pages.test.mjs.
// Run: node --test scripts/power-page.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { buildPanel } from '../pipelines/ask-the-lab/panel.mjs';
import { LAB_PATH, LAB_PER_VISITOR } from '../pipelines/ask-the-lab/route.mjs';
import { withoutModel } from '../pipelines/ask-the-lab/places.mjs';
import { LIMITS } from '../pipelines/ledger-api/worker.mjs';
import { askPanel, startPanel } from '../src/lib/lab/ask-panel.mjs';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const r = JSON.parse(read('data/power-lockdown/results.json'));
const page = read('src/content/lab/brazil-lockdown-power-load.md');
const pct = (v) => `${v < 0 ? '−' : '+'}${Math.abs(v).toFixed(2)}%`;
const int = (n) => new Intl.NumberFormat('en-GB').format(n);

// ---------- The story ----------
const s = JSON.parse(read('data/power-lockdown/story.json'));
const has = (text) => assert.ok(page.includes(text), `the page should say: ${text}`);
const front = (key) => new RegExp(`^${key}: "(.*)"$`, 'm').exec(page)[1];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July'];
const day = (iso) => `${Number(iso.slice(8))} ${MONTHS[Number(iso.slice(5, 7)) - 1]}`;

test('the title, the finding and the answer quote the saved weekend', () => {
  const { weekend: w } = s, about = (x) => Math.round(Math.abs(x));
  assert.equal(front('title'), `In 2020, Brazil had a weekend that lasted ${w.days} days.`);
  assert.equal(front('finding'), `From ${day(w.from)} to ${day(w.to)} 2020, the power Brazil used looked like a weekend every single day. It still fell less than the economy: about ${about(r.levels.BR.month.fall_pct)}% in April, against ${about(r.activity.months[1].fall_pct)}%.`);
  assert.equal(front('  value'), `${w.days} days`);
  assert.ok(front('  label').endsWith(`from ${day(w.from)} to ${day(w.to)} 2020`));
  has(`Overall, April ran about ${about(r.levels.BR.month.fall_pct)}% below normal on the grid and ${about(r.activity.months[1].fall_pct)}% in the economy.`);
});

test('every number in the story is the saved one', () => {
  const { weekend: w, ordinary, days, april } = s, first = days.findIndex(([d]) => d === w.from);
  has(`These are ${ordinary['03'].workday.length} of them, from March 2018 and 2019.`);
  // The blackout: one of those lines loses a fifth of its power between three and four in the afternoon.
  const cliff = ordinary['03'].workday.filter((v) => v[16] < v[15] * 0.85);
  assert.equal(cliff.length, 1);
  assert.ok(ordinary['03'].saturday.concat(ordinary['03'].sunday).every((v) => v.indexOf(Math.max(...v)) === 19), 'March weekends are busiest from seven, after dark');
  has(`From ${day(w.from)} to ${day(w.to)}, not one day looked like a workday. ${w.workdays} of those ${w.days} should have been.`);
  assert.ok(days.slice(first, first + w.days).every(([, looks]) => looks !== 'workday'));
  has(`Brazil used ${Math.round(100 + april.fallPct)}% of its normal power.`);
  assert.equal(Math.round(100 + r.levels.BR.month.fall_pct), Math.round(100 + april.fallPct), 'the whole month says the same');
});

test('the answers under the story: its hours, the trial on ordinary days and the strike', () => {
  const { byHoursAlone: h, test: { typical: t } } = s;
  has(`${h.asWeekend} of the ${h.workdays} workdays from ${day(h.from)} to ${day(h.to)} still pass for a weekend. After that, ${h.after.asWeekend} of ${h.after.workdays} do.`);
  const late = s.days.filter(([d, looks]) => d >= '2020-04-22' && d <= s.weekend.to && looks === 'saturday').length;
  assert.ok(late > 0.8 * h.after.workdays, 'most of those days had a Saturday’s power');
  // Back to normal: the first month at or above the same month of the two years before.
  has("It was August before power use was back to normal.");
  assert.match(overviews.starters.map((x) => x.text).join(' '), /In August 2020, when Brazil's power use was 0\.51% above normal/);
  has(`I took ${t.days} ordinary days of 2018 and 2019 and hid their names. It told a workday from a weekend ${t.workOrWeekend} times.`);
  const misses = t.workdaysAsWeekend, strike = misses.filter((d) => d >= '2018-05-21' && d <= '2018-05-30');
  assert.equal(t.days - t.workOrWeekend, misses.length, 'every miss is a workday taken for a weekend');
  assert.equal(strike.length * 2, misses.length);
  has(`Half of the ${misses.length} misses sit in ten days of May 2018`);
});

test('the checks quote the saved reading: the trial, the yardsticks, April and what would move it', () => {
  const { test: t, yardsticks, after, before, byHoursAlone: h, april: a, scaled } = s, sum = (o, ...hours) => hours.reduce((x, k) => x + (o[k] ?? 0), 0);
  for (const [name, key] of [['The amount and the hours (used here)', 'typical'], ['The amount alone', 'amount'], ['The hours alone, each day divided by its own average', 'hours']]) {
    has(`| ${name} | ${t[key].right} of ${t[key].days} | ${t[key].workOrWeekend} of ${t[key].days} | ${t[key].workdaysAsWeekend.length} of ${t[key].workdays} |`);
  }
  has(`none of the ${before.workdays} workdays from 2 to 20 March reads as a weekend`);
  assert.equal(before.asWeekend, 0);
  has(`${after.asWeekend.length} of the ${after.workdays} to the end of October do: 8, 15 to 19 and 30 June`);
  assert.deepEqual(after.asWeekend.map((d) => d.slice(5)), ['06-08', '06-15', '06-16', '06-17', '06-18', '06-19', '06-30']);
  assert.deepEqual(t.typical.workdaysAsWeekend.map((d) => d.slice(2)), ['18-04-16', '18-04-17', '18-04-18', ...[21, 22, 23, 24, 25, 28, 29, 30].map((x) => `18-05-${x}`), '18-09-05', '18-09-06', '19-03-22', '19-07-08', '19-07-09']);
  has('The others are 16 to 18 April and 5 and 6 September 2018, and 22 March and 8 and 9 July 2019.');
  const [y18, y19] = [t.typical.longest['2018'], t.typical.longest['2019']];
  has(`**The longest false weekend** is ${y18.days} days, from ${day(y18.from)} to ${day(y18.to)} 2018, around that strike. In 2019 it's ${y19.days} days, at Carnival.`);
  assert.deepEqual([y19.from, y19.to], ['2019-03-02', '2019-03-05']);
  const count = (n) => yardsticks.filter((y) => y.days === n).length;
  assert.deepEqual([yardsticks.length, count(74), count(75), count(80)], [15, 10, 4, 1]);
  has(`The weekend starts on 21 March in all 15. It lasts 74 days in ten of them, 75 in four and 80 in one.`);
  has(`From ${day(h.from)} to ${day(h.to)}, ${h.asWeekend} of ${h.workdays} workdays read as a weekend; from 22 April to 2 June, ${h.after.asWeekend} of ${h.after.workdays}.`);
  has(`April has ${s.ordinary['04'].workday.length} workdays, ${s.ordinary['04'].saturday.length} Saturdays and ${s.ordinary['04'].sunday.length} Sundays`);
  const b = a.busiestHour;
  has(`On ${sum(b.normalWorkdays, 14, 15)} of ${a.normalWorkdays} ordinary April workdays it's 2 or 3 pm. On all ${sum(b.workdays, 18, 19)} workdays of April 2020 it was 6 or 7 pm, as on all ${sum(b.saturdays, 18, 19)} ordinary April Saturdays.`);
  assert.equal(sum(b.workdays, 18, 19), a.workdays);
  has(`**${a.underAnAverageSaturday} of those ${a.workdays} workdays used less power than an average April Saturday.**`);
  const [deepest, mildest] = [Math.min(...a.fallByHourPct), Math.max(...a.fallByHourPct)];
  has(`was ${Math.abs(a.fallPct)}% below the average April workday of 2018 and 2019: ${Math.abs(deepest)}% at 11 am, ${Math.abs(mildest)}% at midnight`);
  assert.deepEqual([a.fallByHourPct.indexOf(deepest), a.fallByHourPct.indexOf(mildest)], [11, 0]);
  const at = (scale) => scaled.find((x) => x.scale === scale).days;
  has(`going to use 3% less power in 2020 anyway, the unbroken run would be ${at(1.03)} days. If it had been going to use 3% more, it would be ${at(0.97)}. A percentage point either way makes it ${at(1.01)} to ${at(0.99)}.`);
  assert.match(read('public/js/story-weekend.js'), /cut: 46,[^]*cut: 40 \}/);
});

// ---------- The checks ----------
test('the level-of-detail table matches the saved results', () => {
  const L = r.levels.BR;
  assert.ok(page.includes(`| Hour | ${pct(L.hour.fall_pct)} | 9 Apr 2020, ${String(L.hour.hour).padStart(2, '0')}:00 | ${int(L.hour.of)} comparable hours |`));
  assert.equal(L.hour.date, '2020-04-09');
  assert.ok(page.includes(`| Day | ${pct(L.day.fall_pct)} | 9 Apr 2020 | ${L.day.of} comparable days |`));
  assert.equal(L.week.from, '2020-04-20');
  assert.ok(page.includes(`| ISO week | ${pct(L.week.fall_pct)} | 20 to 26 Apr 2020 (${L.week.days} comparable days) | ${L.week.of} weeks`));
  assert.ok(page.includes(`| Calendar month | ${pct(L.month.fall_pct)} | April 2020 |`));
  assert.ok(page.includes(`| Calendar quarter | ${pct(L.quarter.fall_pct)} | Q2 2020 |`));
  assert.ok(page.includes(`| The whole period | ${pct(L.window.fall_pct)} | 16 Mar to 30 Jun 2020 | ${L.window.days} comparable days |`));
  assert.ok(page.includes(`That keeps ${r.rows.ordinary_days_in_window} of the ${r.rows.days_in_window} days`));
});

test('IBC-Br, the April table and the dose estimates match the saved results', () => {
  const a = r.activity;
  assert.ok(page.includes(`was ${Math.abs(a.months[1].fall_pct).toFixed(2)}% below the mean of April 2018 and April 2019`));
  assert.ok(page.includes(`IBC-Br was ${Math.abs(a.quarter.fall_pct).toFixed(2)}% lower and load ${Math.abs(r.levels.BR.quarter.fall_pct).toFixed(2)}% lower`));
  assert.ok(page.includes(`fell ${Math.abs(a.sa_feb_to_apr_pct).toFixed(2)}% from February to April 2020`));
  const names = { N: 'North', NE: 'Northeast', S: 'South', SE: 'Southeast/Centre-West' };
  for (const s of r.april) {
    assert.ok(page.includes(`| ${names[s.subsystem]} | ${s.stringency_capacity.toFixed(1)} | ${s.stringency_equal.toFixed(1)} | ${pct(s.load_fall_pct)} | ${s.comparable_days} |`), s.subsystem);
  }
  const row = (e) => `${pct(e.per10_pct)} (${pct(e.low_pct)} to ${pct(e.high_pct)})`.replace(/\(\+/g, '(').replace(/ to \+/g, ' to ');
  const c = r.estimates.capacity;
  const e = r.estimates.equal;
  const plain = (s) => s.replace(/\+/g, '');
  assert.ok(plain(page).includes(plain(`| ${c.over_time.days} | ${row(c.over_time)} | ${row(e.over_time)} |`)), 'over time');
  assert.ok(plain(page).includes(plain(`| ${c.same_day.days} | ${row(c.same_day)} | ${row(e.same_day)} |`)), 'same day');
  assert.ok(page.includes(`${r.bootstrap.reps.toLocaleString('en-GB')} bootstrap draws`));
  assert.ok(page.includes(`(seed ${r.bootstrap.seed})`));
  // The same-day interval includes zero under both weightings: the page says the dose is not shown.
  for (const w of ['capacity', 'equal']) assert.ok(r.estimates[w].same_day.low_pct < 0 && r.estimates[w].same_day.high_pct > 0, w);
  assert.match(page, /harder lockdowns are not shown to have cut more load/);
});

test('the dose spread, the bridge and the checks match the saved results', () => {
  const d = r.dose;
  assert.ok(page.includes(`from ${d.april_states.mildest.stringency} (Federal District) to ${d.april_states.strictest.stringency} (Roraima)`));
  assert.deepEqual([d.april_states.mildest.state, d.april_states.strictest.state], ['DF', 'RR']);
  assert.ok(page.includes(`${d.subsystem_gap.capacity.mean_gap} points apart on an average day (capacity weights; ${d.subsystem_gap.equal.mean_gap} with equal weights), ${d.subsystem_gap.capacity.max_gap} at most`));
  const b = Object.fromEntries(r.bridge.map((x) => [x.state, x]));
  assert.ok(page.includes(`São Paulo carries ${(100 * b.SP.w_capacity).toFixed(1)}%`));
  assert.ok(page.includes(`Bahia ${(100 * b.BA.w_capacity).toFixed(1)}%`));
  assert.ok(page.includes(`it carries ${(100 * b.RR.w_capacity).toFixed(1)}% of the North's capacity weight`));
  for (const [st, sub] of [['PA', 'N'], ['TO', 'N'], ['PR', 'S'], ['MT', 'SE'], ['AC', 'SE'], ['RO', 'SE']]) assert.equal(b[st].subsystem, sub, st);
  const split = r.bridge.filter((x) => x.substations_elsewhere > 0).map((x) => x.state).sort();
  assert.deepEqual(split, ['MT', 'PA', 'PR', 'TO']);
  assert.ok(page.includes('Four states have substations in two subsystems'));
  assert.ok(page.includes(`**${r.checks.total} checks, all passed, tolerance zero:**`));
  assert.equal(r.checks.passed, r.checks.total);
  assert.ok(page.includes(`${int(r.rows.hourly)} rows, one per subsystem and hour`));
  assert.ok(page.includes(`the South ran ${r.estimates.capacity.pre_growth_pct.S}% above its 2018–19 days and the Southeast/Centre-West ${Math.abs(r.estimates.capacity.pre_growth_pct.SE)}% below`));
});

test('the page embeds the dbt docs served with the site, with the still as its fallback', () => {
  assert.match(page, /<iframe class="power-docs-live" src="\/lab-docs\/semantic-layer\/index\.html#!\/model\/model\.lab_semantic_layer\.fct_load_vs_reference"[^>]* loading="lazy"><\/iframe>/);
  assert.match(page, /<img class="power-docs-still" src="\/assets\/lab\/power-lockdown-lineage\.png"/);
  assert.ok(existsSync(new URL('../public/assets/lab/power-lockdown-lineage.png', import.meta.url)));
  const docs = read('public/lab-docs/semantic-layer/index.html');
  for (const m of ['fct_load_vs_reference', 'fct_stringency_subsystem_daily', 'bridge_weights_sum_to_one', 'load_not_counted_twice']) assert.ok(docs.includes(m), m);
  assert.doesNotMatch(docs, /\/(home|Users|root)\/[\w.-]+\//, 'no local paths in the docs');
  assert.match(page, /<div data-lab-chart="power"><\/div>/);
  // Phones get the still: the frame shows only from 900 px.
  const css = read('public/css/lab.css');
  assert.match(css, /\.power-docs-live\{display:none;/);
  assert.match(css, /@media \(min-width:900px\)\{\n {2}\.power-docs-live\{display:block\}/);
});

// ---------- Ask this lab ----------
const overviews = JSON.parse(read('pipelines/ask-the-lab/overviews.json'));
const saved = JSON.parse(read('data/ask-the-lab/test-run.json'));
const panel = JSON.parse(read('data/ask-the-lab/panel.json'));

test('the recorded answers are what the Lab gives today for the requests in the saved test run', async () => {
  assert.deepEqual(panel, JSON.parse(JSON.stringify(await buildPanel(saved))));
  const html = askPanel(panel);
  assert.equal((html.match(/<details /g) ?? []).length, panel.questions.length);
  assert.equal((html.match(/<details [^>]*open/g) ?? []).length, 1, 'the first answer is open');
  for (const q of panel.questions) assert.ok(html.includes(q.text.replace(/'/g, '&#39;')), q.id);
  assert.ok(askPanel({ ...panel, questions: [{ ...panel.questions[0], text: '<img src=x>' }] }).includes('&lt;img src=x&gt;'), 'text is escaped');
  assert.match(page, /<div data-lab-chart="ask"><\/div>/);
});

test('the figures around the panel match its answers', () => {
  const by = Object.fromEntries(panel.questions.map((q) => [q.id, q]));
  const two = (v) => v.toFixed(2).replace('-', '−');
  assert.ok(page.includes(`with a score of ${two(by.R04.value)}`));
  assert.ok(page.includes(`the score is ${two(by.R05.value)}`));
  assert.match(by.R04.text, /over 366 days/);
  assert.match(by.R05.text, /over 12 months/);
  assert.ok(by.R01.text.includes('−12.71%'));
  assert.ok(page.includes(`Everywhere else on this page April is ${pct(r.levels.BR.month.fall_pct)}, because normal is the average of 2018 and 2019`));
});

test("the panel's score matches the saved test run", () => {
  const score = (list) => `${list.filter((a) => a.right).length} of ${list.length}`;
  const kind = (k) => score(saved.answers.filter((a) => a.kind === k));
  assert.equal(score(saved.answers), `${saved.right} of ${saved.of}`);
  assert.ok(page.includes(`**${score(saved.answers)}** right`));
  assert.ok(page.includes(`| Figures from the synthetic ledger | ${kind('own_data')} |`));
  assert.ok(page.includes(`| Public facts, such as the load on one day | ${kind('public_fact')} |`));
  assert.ok(page.includes(`| Relationships, such as which fell more | ${kind('relationship')} |`));
  assert.ok(page.includes(`| Questions it should decline | ${kind('decline')} |`));
  const brazil = saved.answers.filter((a) => /^[PR]|^D0[789]$/.test(a.question));
  assert.ok(page.includes(`On the ${brazil.length / saved.runs} questions about this lab's data it got ${score(brazil)}`));
  assert.deepEqual([...new Set(saved.answers.filter((a) => !a.right).map((a) => a.question))].sort(), ['D01', 'D02', 'P09', 'P10']);
  // Three runs, one answer: each question's outcome and score are the same every time.
  for (const id of new Set(saved.answers.map((a) => a.question))) {
    const runs = saved.answers.filter((a) => a.question === id);
    assert.equal(runs.length, saved.runs, id);
    assert.equal(new Set(runs.map((a) => `${a.outcome} ${a.right} ${JSON.stringify(a.request)}`)).size, 1, id);
  }
});

test('the live box states its caps, loads its script and falls back to the recorded answers', async () => {
  assert.ok(page.includes(`It takes ${LAB_PER_VISITOR} of those a day from each visitor and ${LIMITS.perDay} a day in all`));
  assert.match(page, /<div data-lab-chart="ask-start"><\/div>/);
  assert.match(read('src/pages/lab/[slug].astro'), new RegExp(`ASK_API = 'https://[^']+${LAB_PATH}'`));
  assert.ok(read('src/pages/lab/[slug].astro').includes("'brazil-lockdown-power-load': '/js/ask-this-lab.js'"));

  // The script against a small stand-in for the page: an answer, a refusal by the cap, and no connection.
  const node = (tag) => ({ tag, children: [], attrs: {}, on: {}, own: '', value: '',
    set textContent(t) { this.children = []; this.own = String(t); },
    get textContent() { return this.own + this.children.map((c) => c.textContent).join('|'); },
    appendChild(c) { this.children.push(c); return c; },
    setAttribute(k, v) { this.attrs[k] = v; }, getAttribute(k) { return this.attrs[k] ?? null; },
    addEventListener(k, f) { this.on[k] = f; } });
  const html = startPanel(overviews, 'https://api.example/ask-the-lab');
  const placesJson = html.match(/id="ask-lab-places">(.*?)<\/script>/s)[1];
  const ask = async (reply, then) => {
    const root = node('div');
    root.attrs['data-api'] = 'https://api.example/ask-the-lab';
    const sent = [];
    const context = { document: { getElementById: (id) => (id === 'ask-lab-live' ? root : id === 'ask-lab-places' ? { textContent: placesJson } : null), createElement: node }, AbortController, setTimeout, clearTimeout,
      fetch: async (url, init) => { sent.push([url, JSON.parse(init.body)]); return reply(); } };
    runInNewContext(read('public/js/ask-this-lab.js'), context);
    const [pick, form, live] = root.children;
    const select = pick.children[1];
    assert.equal(select.children.length, 29, 'a prompt, Brazil and 27 states');
    select.value = 'SC';
    select.on.change();
    assert.ok(live.textContent.includes('Santa Catarina in 2020') && live.textContent.includes('2nd strictest'), 'a picked state shows its overview');
    assert.equal(sent.length, 0, 'with no request');
    const [, input, button] = form.children;
    assert.equal(input.maxLength, LIMITS.questionChars);
    input.value = ' How strict? ';
    form.on.submit({ preventDefault() {} });
    for (let i = 0; i < 10; i++) await new Promise((done) => setImmediate(done));
    assert.deepEqual(sent, [['https://api.example/ask-the-lab', { question: 'How strict?' }]]);
    assert.equal(button.disabled, false);
    then?.(live, sent);
    return live.textContent;
  };
  const answered = await ask(() => ({ status: 200, json: async () => panel.questions[0] }));
  for (const part of [panel.questions[0].text, panel.questions[0].definition, panel.questions[0].source]) assert.ok(answered.includes(part));
  assert.match(await ask(() => ({ status: 429, json: async () => ({ message: 'That is 2 questions today.' }) })), /That is 2 questions today\. The answers on this page still stand/);
  assert.match(await ask(() => { throw new TypeError('blocked'); }), /can’t be reached just now\. The answers on this page still stand/);

  // A city's overview says what stands in for it; a question back offers buttons that ask again.
  const city = await ask(() => ({ status: 200, json: async () => withoutModel('How was Balneario do Camboriu, in general?') }));
  assert.ok(city.includes('is a city in Santa Catarina') && city.includes('2nd strictest'));
  await ask(() => ({ status: 200, json: async () => withoutModel('How was Bom Jesus?') }), (live, sent) => {
    const buttons = live.children.at(-1).children.map((li) => li.children[0]);
    assert.equal(buttons.length, 5);
    buttons[0].on.click();
    assert.equal(sent.at(-1)[1].question, buttons[0].textContent);
  });
});

test('the starter questions and the overview of Brazil are in the page before any script runs', () => {
  const html = startPanel(overviews, 'https://api.example/ask-the-lab');
  assert.equal((html.match(/<details /g) ?? []).length, overviews.starters.length);
  for (const s of overviews.starters) assert.ok(html.includes(s.text.replace(/'/g, '&#39;')), s.question);
  assert.ok(html.includes('Brazil in 2020:'));
  // The starters' headline figures are the page's own.
  assert.ok(overviews.starters[0].text.includes(`${Math.abs(r.levels.BR.month.fall_pct).toFixed(2)}% below normal`));
  assert.ok(overviews.starters[0].text.includes(`${Math.abs(r.activity.months[1].fall_pct).toFixed(2)}% below normal`));
});
