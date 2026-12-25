---
title: "In 2020, Brazil had a weekend that lasted 74 days."
type: "research study"
lane: "data engineering"
format: "story"
field: "Energy"
status: "live"
question: "What did the lockdowns of 2020 do to the power Brazil used, hour by hour, and did the states that closed more use less?"
finding: "From 21 March to 2 June 2020, the power Brazil used looked like a weekend every single day. It still fell less than the economy: about 12% in April, against 14%."
answer:
  value: "74 days"
  label: "in a row when the power Brazil used looked more like a weekend than a workday, from 21 March to 2 June 2020"
payer: "Grid operators and energy traders who plan for demand shocks, distribution companies and the regulator weighing tariff relief after one, and economists and investors who read power load as a real-time measure of activity."
dataSource: "ONS hourly load by subsystem (Curva de Carga Horária, 2018 to 2021) and ONS substation and transformer tables, https://dados.ons.org.br/dataset/curva-carga; Oxford COVID-19 Government Response Tracker, Brazil's 27 states, https://github.com/OxCGRT/covid-policy-dataset; Banco Central do Brasil IBC-Br, series 24363 and 24364. Downloaded 28 Nov 2026."
dataLicence: "ONS: Creative Commons Attribution, as stated on each dataset page. OxCGRT: CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/). IBC-Br: Open Data Commons Open Database License (ODbL), as stated on the BCB open data page."
dataFreshness: 2026-11-28
synthetic: false
limits: "The days are read by the power Brazil used, not by what people did. Judged by the timing of its hours alone, the weekend lasted about a month. Weather is not modelled, and a strike can pass for a weekend too. The grid reports four regions, so the comparison between stricter and milder states cannot tell an effect from none."
skills: "SQL and dbt on DuckDB, a MetricFlow semantic layer, JavaScript for the pipeline and the picture, Python with Altair, and a language model scored on a test set"
runningCost: "US$0 a month. The page, the dbt docs and the recorded answers are files served with this site. The live question box runs on free tiers and stops at 50 questions a day."
builtBy: "https://github.com/felipealves7/felipealveslab/pull/88"
published: 2026-11-28
---

## The story

Every line is a day in Brazil, every row is a week. A line climbs when people use more power. Black days looked like a weekend. Orange is the weekend that wouldn't end. Scroll, and I'll show you how the grid can tell.

### This is a Tuesday.

17 March 2020, by the power all of Brazil used. The country sleeps, gets to work, stops for lunch and turns the lights on.

### Every workday draws the same line.

These are 39 of them, from March 2018 and 2019. The one falling off a cliff at four in the afternoon is a blackout.

### Weekends draw another one.

A slow morning, no rush after lunch, and the busiest hour only comes after dark.

### This is the next Tuesday.

24 March 2020, the day São Paulo state closed its shops. Same country, seven days later. The dotted line is the Tuesday before.

### Day 74

Tuesday, 2 June. It looked like a Saturday.

### Nobody was resting.

From 21 March to 2 June, not one day looked like a workday. 48 of those 74 should have been.

### Now look at it from zero.

I'd cut the bottom off the picture. Even that April, Brazil used 88% of its normal power. A fridge doesn't know there's a lockdown.

### Your turn. What day was it?

Drag through the months and ask the grid.

## Was it really a weekend?

In how much power it used, yes, for all 74 days. In its routine, for about a month. Look only at when people used it, and 18 of the 20 workdays from 20 March to 17 April still pass for a weekend. After that, 4 of 29 do.

So the routine came back in April and the power followed in June. For the six weeks in between, Brazil kept office hours on a Saturday's electricity. It was August before power use was back to normal.

## Could it be something else?

Before trusting it, I tried it on days I already knew. I took 469 ordinary days of 2018 and 2019 and hid their names. It told a workday from a weekend 453 times.

Half of the 16 misses sit in ten days of May 2018, when [a truck drivers' strike](https://www.itatiaia.com.br/economia/greve-dos-caminhoneiros-em-2018-paralisou-o-pais-por-10-dias-relembre/) left petrol stations dry. So what it sees is a country that stopped, whatever stopped it.

I haven't taken the weather out, and a cool week can pass for a weekend. Two and a half months of them can't.

## Who stopped using power, then?

The shops. From April to June, shops and offices used 21.5% less than the year before, and factories 11.8% less. Homes used 2.8% more ([Brazil's energy research office](https://www.epe.gov.br/sites-pt/publicacoes-dados-abertos/publicacoes/PublicacoesArquivos/publicacao-483/topico-597/Boletim%20Trimestral%20de%20Consumo%20de%20Eletricidade%20-%20N%C2%BA2.pdf)). Overall, April ran about 12% below normal on the grid and 14% in the economy.

I also wanted to know if the states that closed more used less. I can't tell. The grid reports four big regions, and once you average their states, the four look almost the same.

## What would you ask it?

Power data comes in every hour, months before the economy's own figures. If you want an early look at how a country is doing, it's a good place to start.

Pick a state or type a city, or open one of the questions people ask first. Anything else goes to a language model, which picks from the Lab's published figures and never writes a number itself. It takes 5 of those a day from each visitor and 50 a day in all.

<div data-lab-chart="ask-start"></div>

## If you want to check my work

<details>
<summary>How I know</summary>

I gave every day of 2020 the name of the ordinary day it looked most like: a workday, a Saturday or a Sunday of the same month in 2018 and 2019. Then I measured how far power fell, beside the economy and each state's lockdown.

### The 74 days

- **A day is 24 numbers:** the power all of Brazil used in each hour, the grid's four regions added up.
- **An ordinary day is an average** of one kind of day in one month of 2018 and 2019. April has 41 workdays, 6 Saturdays and 7 Sundays. National holidays, bridge days, Carnival, Easter and any day with a missing hour are left out.
- **Closest is the smallest typical gap** over the 24 hours (root mean square), so how much and when both count.
- **The result.** From 21 March to 2 June 2020, every day is closer to a Saturday or a Sunday than to a workday. On the calendar, 48 of the 74 are ordinary workdays. Before them, none of the 15 workdays from 2 to 20 March reads as a weekend. After them, 7 of the 104 to the end of October do: 8, 15 to 19 and 30 June.
- **Only months with the same clock are compared,** March to October, when none of the three years was on daylight saving time.

### Tried on days I already knew

Every ordinary day of 2018 is read with the averages of 2019 alone, and every ordinary day of 2019 with those of 2018.

| What it looks at | Right name | Workday or weekend | Workdays taken for a weekend |
| --- | --- | --- | --- |
| The amount and the hours (used here) | 445 of 469 | 453 of 469 | 16 of 336 |
| The amount alone | 422 of 469 | 433 of 469 | 32 of 336 |
| The hours alone, each day divided by its own average | 469 of 469 | 469 of 469 | 0 of 336 |

- **The 16 misses are all workdays taken for a weekend.** Eight are from 21 to 30 May 2018, in the truck drivers' strike. The others are 16 to 18 April and 5 and 6 September 2018, and 22 March and 8 and 9 July 2019. São Paulo state [stops on 9 July](https://www.al.sp.gov.br/repositorio/legislacao/lei/1997/lei-9497-05.03.1997.html), and this calendar only knows national holidays.
- **The longest false weekend** is 16 days, from 19 May to 3 June 2018, around that strike. In 2019 it's 4 days, at Carnival.
- **Fifteen yardsticks agree.** Five sets of reference days (both years, each year alone, two or three weeks either side of the date) by three ways of measuring the gap (typical, average, the amount alone). The weekend starts on 21 March in all 15. It lasts 74 days in ten of them, 75 in four and 80 in one.
- **By the hours alone it is shorter.** The longest unbroken run is 17 days, from 20 March to 5 April. From 20 March to 17 April, 18 of 20 workdays read as a weekend; from 22 April to 2 June, 4 of 29.

### April, hour by hour

- **The busiest hour moved to the evening.** On 37 of 41 ordinary April workdays it's 2 or 3 pm. On all 19 workdays of April 2020 it was 6 or 7 pm, as on all 6 ordinary April Saturdays.
- **18 of those 19 workdays used less power than an average April Saturday.**
- **The 88%.** The average workday of April 2020 was 11.87% below the average April workday of 2018 and 2019: 17.4% at 11 am, 6.5% at midnight. Counting every day of the month, April was 11.63% below.

### The picture

- **In the calendar,** a row is a week, Monday to Sunday, from 2 March to 26 July 2020, and each row covers what is behind it. Orange is the 74 days. Black is any other day that reads as a weekend, and thin grey is one that reads as a workday.
- **A day on its own** has its bottom cut off, at 46 gigawatts and then at 40 while the days go by, until the step that shows it from zero.
- **24 March** is the first day of São Paulo state's quarantine, which suspended service in shops ([Decree 64,881](https://www.al.sp.gov.br/repositorio/legislacao/decreto/2020/decreto-64881-22.03.2020.html)).
- **The blackout** in the pile of workdays is 21 March 2018. At 15:48 a circuit breaker failed at a substation in Pará, about 18,000 megawatts went off, and every state capital in the North and Northeast lost power ([the grid operator's note](https://www.tnh1.com.br/noticia/nid/falha-em-disjuntor-causou-apagao-diz-ons/)).

### How deep it fell

- **How much power use fell depends on the level of detail you measure it at.** Brazil's load (the four subsystems summed) against the same weekdays and months of 2018 and 2019, from the state decrees to the end of June 2020:

| Level of detail | Deepest fall, 16 Mar to 30 Jun 2020 | When | Out of |
| --- | --- | --- | --- |
| Hour | −19.87% | 9 Apr 2020, 11:00 | 2,064 comparable hours |
| Day | −14.14% | 9 Apr 2020 | 86 comparable days |
| ISO week | −12.79% | 20 to 26 Apr 2020 (5 comparable days) | 11 weeks with at least 5 comparable days |
| Calendar month | −11.63% | April 2020 | 4 months, March to June |
| Calendar quarter | −8.21% | Q2 2020 | 1 quarter |
| The whole period | −6.88% | 16 Mar to 30 Jun 2020 | 86 comparable days |

- **Activity fell further than power at the month level.** The IBC-Br activity index (series 24363, not seasonally adjusted) was 13.93% below the mean of April 2018 and April 2019 in April 2020, against 11.63% for load. For Q2 2020, the mean of its three months, IBC-Br was 10.59% lower and load 8.21% lower. The seasonally adjusted series (24364) fell 15.13% from February to April 2020.
- **The subsystems that locked down harder did not cut more.** In April 2020 the Southeast/Centre-West had the second-lowest weighted stringency (81.6) and the largest fall (−12.27%). The South had the highest stringency (86.0) and the second-largest fall (−10.75%). The North had the lowest capacity-weighted stringency (80.6) and the smallest fall (−7.96%).

| Subsystem, April 2020 | Weighted stringency (capacity) | Weighted stringency (equal) | Load against 2018–19 | Comparable days |
| --- | --- | --- | --- | --- |
| North | 80.6 | 84.1 | −7.96% | 19 |
| Northeast | 83.4 | 83.9 | −9.96% | 19 |
| South | 86.0 | 86.1 | −10.75% | 19 |
| Southeast/Centre-West | 81.6 | 81.6 | −12.27% | 19 |

- **The dose estimate.** Change in load per 10 points of weighted stringency, with a 95% interval from 2,000 bootstrap draws of whole ISO weeks:

| Comparison | Days | Capacity weights | Equal weights |
| --- | --- | --- | --- |
| Each subsystem against itself, 6 Jan to 30 Jun 2020 | 147 | −1.08% (−1.35% to −0.81%) | −1.06% (−1.32% to −0.79%) |
| Subsystems against each other on the same day, 16 Mar to 30 Jun 2020 | 86 | −1.18% (−5.21% to 1.56%) | +1.78% (−5.34% to 5.35%) |

The first row moves with stringency over time, but national events on the same days (closures, fear, the fall in activity) move with it, so it is not a dose effect. The second row cancels everything common to a day and keeps only the differences between subsystems. Its interval includes zero under both weightings and its sign flips between them: on this data, harder lockdowns are not shown to have cut more load. This is the outcome the brief named in advance as the one that would disprove the dose idea.

- **Why the dose barely registers.** In April 2020 the states ranged from 70.4 (Federal District) to 94.4 (Roraima). Weighted into four subsystems, that spread shrinks: from 16 March to 30 June the strictest and the mildest subsystem were 6.1 points apart on an average day (capacity weights; 5.4 with equal weights), 12.2 at most. The geography is a level of detail too: states that differ by 24 points become subsystems that differ by 6.

### Data and checks

- **ONS hourly load** (`CURVA_CARGA_2018.csv` to `2021.csv`): 140,256 rows, one per subsystem and hour. The data dictionary settles that the file is split by subsystem: North, Northeast, South and Southeast/Centre-West, with values in MWmed, which for one hour is also MWh. Kept unchanged in `data/power-lockdown/raw/ons/` with their SHA-256 hashes.
- **OxCGRT** compact subnational file: Brazil's 27 federative units, 731 days each (2020 and 2021), `STATE_TOTAL` jurisdiction, the average stringency index (0 to 100). The 43 MB file is reduced to these rows; its own hash is recorded.
- **IBC-Br**, series 24363 and 24364, January 2017 to December 2021, from the BCB open API.
- **41 checks, all passed, tolerance zero:** columns, codes, whole hours, no negative or missing values, one row per subsystem and hour and all 24 hours of every day (each year's file); every state, every day and a valid index (OxCGRT); all 60 months (IBC-Br); each state in one subsystem, every subsystem covered, weights summing to one under both weightings and on every day; and Brazil's daily load equal to the sum of all hourly values, so no hour is counted twice. The 2018 file leaves the hour at 00:00 on 4 November empty in three subsystems and zero in the South: the night clocks went forward for daylight saving. Those 4 values are named in the check, and the day is left out.

### The calendar

Every day of 2020 is compared with the days 364 and 728 days earlier, which fall on the same weekday. A comparison is kept only if none of the three days is a national holiday, Christmas Eve or New Year's Eve, a Carnival day or Ash Wednesday, a day of the Easter weekend, Corpus Christi, or a bridge day (a Monday before a Tuesday holiday, a Friday after a Thursday one). That keeps 86 of the 107 days from 16 March to 30 June. Easter is computed; state and city holidays are not included.

### The bridge: states to subsystems

ONS publishes load by subsystem and OxCGRT publishes policy by state, so the two meet through a bridge. Each state belongs to the subsystem that holds most of its substations in ONS's operating network table (`SUBESTACAO`). Four states have substations in two subsystems and go to the larger side: Pará (72 North, 2 elsewhere), Tocantins (12 North, 5 elsewhere) and Paraná (111 South, 13 elsewhere) and Mato Grosso (62 Southeast/Centre-West, 1 elsewhere). Acre and Rondônia fall in the Southeast/Centre-West. Each state's weight is its share of its subsystem's basic-grid transformer capacity in service on 1 March 2020 (`CAPACIDADE_TRANSFORMACAO`), a stand-in for its share of load; the second weighting counts every state the same. São Paulo carries 50.5% of its subsystem's capacity weight, Bahia 35.6% of the Northeast's. The table is `data/power-lockdown/bridge.csv`.

### The estimate

For each subsystem and comparable day, y is the log of the day's load over the mean of its two reference days, less the subsystem's mean from 6 January to 13 March 2020, before the decrees. That removes each subsystem's own growth: in that period the South ran 4.76% above its 2018–19 days and the Southeast/Centre-West 1.53% below. y is regressed on weighted stringency over 10, with subsystem effects only, then with subsystem and day effects. The interval resamples whole ISO weeks, the same draws every run (seed 20200316).

### The same figures through the semantic layer

The metrics are defined once in dbt and read by MetricFlow on DuckDB (`pipelines/semantic-layer/models/power_lockdown/`). `load_change_pct` sums the compared load and the reference load first and divides after, so a month is never an average of daily changes. Asked through MetricFlow, it gives the same April figures by subsystem and the same −6.88% for the whole period as the Node pipeline, to the hundredth; the stringency means agree to the tenth.

### Tests

- 14 tests in `pipelines/power-lockdown/power.test.mjs`: the calendar (Easter, Carnival, bridge days, aligned reference days, ISO weeks), every load, policy and activity check on small synthetic files, the clock-change hour, the OxCGRT extract, the bridge and its weights, renormalised stringency, the estimator on a panel with a known slope, and the real files: all 41 checks pass, the saved results and tables are exactly what the code makes, and every raw file matches its recorded hash.
- 9 tests in `pipelines/power-lockdown/story.test.mjs`: how a day gets its name on synthetic days, that no year is ever read with its own averages, and that a rerun on the saved hours reproduces the picture's file.
- dbt: 33 data tests in the semantic layer's build, 22 of them on this lab's models, among them that the bridge weights sum to one for every subsystem and day, that every subsystem has a stringency value every day, and that no hour of load is counted twice between the hourly and daily tables.
- 4 tests in `pipelines/semantic-layer/test_power_lockdown.py` compare MetricFlow's answers with the Node results and check that the week, month and whole-period answers differ.
- `scripts/power-page.test.mjs` pins every figure on this page to the saved results, and checks that the recorded answers are what the Lab's code gives today. `scripts/story-pages.test.mjs` runs the picture's script and holds its steps to the words.

### Run it again

- `NODE_USE_ENV_PROXY=1 node pipelines/power-lockdown/fetch.mjs` downloads the sources again and records their hashes. A changed hash on an ONS file is a revision to look into.
- `node pipelines/power-lockdown/analyse.mjs` runs the checks and writes `data/power-lockdown/results.json` and the tables.
- `node pipelines/power-lockdown/story.mjs` reads the days and writes `story.json`, what the picture draws.
- `python pipelines/semantic-layer/build_docs.py` builds the dbt models and tests and writes the docs page.
- `node --test pipelines/power-lockdown/power.test.mjs pipelines/power-lockdown/story.test.mjs scripts/power-page.test.mjs` and `python -m unittest discover -s pipelines/semantic-layer` run the tests.

</details>

<details>
<summary>What could make this wrong</summary>

- **It reads power, not people.** A day that looks like a weekend is a day that used power like one. By the hours alone the weekend is about a month long, not 74 days, and that is the reading that makes no mistakes on ordinary days.
- **The length depends on the level.** If Brazil had been going to use 3% less power in 2020 anyway, the unbroken run would be 46 days. If it had been going to use 3% more, it would be 109. A percentage point either way makes it 73 to 75.
- **Anything that stops the country passes for a weekend.** The strike of May 2018 does, for 16 days.
- **Four units carry the cross-section.** The same-day estimate rests on four subsystems over 86 days, and their stringency was close. An interval that includes zero here means the data cannot show a dose effect, not that there was none.
- **Weather is not modelled.** Heat moves load, and March 2020 in the South ran well above its 2018–19 days before any decree. The pre-decree adjustment removes a level, not a season.
- **The bridge is a stand-in.** ONS does not publish load by state. Transformer capacity is a proxy for a state's share of load, and the result is shown under a second, equal weighting. Whether Roraima's load is in the North subsystem's 2020 figures was not verified; it carries 1.1% of the North's capacity weight.
- **Months and quarters are calendar periods,** set against the same months of 2018 and 2019 without weekday alignment, as monthly statistics are reported. Hours, days and weeks are weekday-aligned.
- **The deepest hour is the minimum of 2,064.** The lowest single value of many comparisons is partly chance; the table shows it to make the level-of-detail point, not as a typical hour.
- **IBC-Br is national and monthly.** It cannot be split by subsystem, so it is set beside the national load only.
- **ONS revises published values.** This page uses one download, 28 November 2026; its hashes are in `data/power-lockdown/sources.json`.
- **Ask this lab can misread a question.** Each answer states the period, the measure and the source it used, so check that they match what you meant. It holds national and regional load, national activity and lockdown scores, and nothing on prices, weather or health.

</details>

<details>
<summary>What other people found</summary>

- An operator's article in CIGRE's Electra 312 (October 2020), by Brazil's coordinator for system operation and control, reports daily consumption down by up to 22.74%, Friday 17 April against Friday 13 March 2020; April demand in the Southeast/Midwest 15% below March; June more than 4% below typical 2019 values; and the daily peak in the evening, after 6 pm, from 20 March ([Electra](https://electra.cigre.org/312-october-2020/global-connections/how-the-covid-19-pandemic-contaminated-the-brazilian-electric-systems-operation)). It compares chosen days, so it reads deeper than any row above.
- Menezes, Figer, Jardim and Medeiros (UQ School of Economics Discussion Paper 641, 7 April 2021) built an indicator from ONS hourly load that fell 6.9% in the three and a half months after distancing began on 16 March 2020, with the sharpest fall, 14.61%, in April ([paper](https://economics.uq.edu.au/files/39731/641.pdf)). This page finds 6.88% over 16 March to 30 June with a different baseline and calendar.

</details>

<details>
<summary>The four regions, and the model behind the numbers</summary>

### The four regions, day by day

Each subsystem's daily load against the same weekdays of 2018 and 2019, and its lockdown stringency underneath. Everything is read from `data/power-lockdown/results.json`, saved with the page.

<div data-lab-chart="power"></div>

### The model behind every figure: dbt docs

<figure class="power-docs">
<iframe class="power-docs-live" src="/lab-docs/semantic-layer/index.html#!/model/model.lab_semantic_layer.fct_load_vs_reference" title="dbt docs for the Lab's semantic layer: models, tests, lineage and metrics" loading="lazy"></iframe>
<img class="power-docs-still" src="/assets/lab/power-lockdown-lineage.png" alt="Lineage graph from the dbt docs: the Parquet sources for ONS hourly load, the lab calendar, the state-to-subsystem bridge and OxCGRT stringency feed the staging models; hourly load and the calendar feed fct_load_daily, fct_load_vs_reference and fct_load_hours_vs_reference, which feed the daily and hourly load metrics; the bridge and the stringency feed fct_stringency_subsystem_daily, which feeds the two stringency metrics and the two bridge tests." width="2256" height="360" loading="lazy">
<figcaption>The dbt docs load from this site as you reach them: every model, column, test and metric, with the lineage from the raw files to the governed metrics (lineage button, bottom right). Phones and readers without the embed get the still above, taken from the same docs. <a href="/lab-docs/semantic-layer/index.html">Open the dbt docs</a>.</figcaption>
</figure>

</details>

<details>
<summary>Ask this lab: the harder questions, and its score</summary>

### Harder questions, with recorded answers

These come from the test set below, in its own words.

<div data-lab-chart="ask"></div>

**The second and third of these differ by one detail.** Set São Paulo's lockdown score beside the Southeast/Centre-West's power use day by day, and the two move in opposite directions with a score of −0.50, where −1 would be perfect opposites and 0 no link. Set the same two side by side as monthly averages and the score is −0.71. A monthly average smooths out weekends, holidays and hot days, so the link looks tighter, and it rests on 12 points instead of 366. Neither score shows that the lockdown caused the fall.

**The first of these compares April 2020 with April 2019 alone** and gives −12.71%. Everywhere else on this page April is −11.63%, because normal is the average of 2018 and 2019.

### How often it is right

I asked it 27 questions with known answers, three times each. It got **69 of 81** right, and gave the same answer to a question all three times. On the 16 questions about this lab's data it got 42 of 48; the other 11 are about the Lab's synthetic ledger.

| Kind of question | Right |
| --- | --- |
| Figures from the synthetic ledger | 21 of 21 |
| Public facts, such as the load on one day | 12 of 18 |
| Relationships, such as which fell more | 21 of 21 |
| Questions it should decline | 15 of 21 |

The 12 misses come from four questions, each missed three times:

- **Regional economic activity (6).** Two questions ask for the activity index of the Northeast and the South. This lab holds only the national index, so the box declines.
- **Questions with two readings (6).** "What was the profit in 2025?" and "Revenue in March" could each mean two things. The box states the reading it chose and shows the other one's figure; the benchmark wants it to decline.

I tuned its instructions on these same questions, so read 69 as its score on familiar ground. Another 13 questions are held back and have not been asked yet. Every request and score is in `data/ask-the-lab/test-run.json`.

</details>

<details>
<summary>How it was built</summary>

- **The picture** is drawn in plain JavaScript on a canvas (`public/js/story.js` and `public/js/story-weekend.js`), with no library and nothing fetched. Without JavaScript, the page shows a still of it and the same words.
- **The numbers:** `pipelines/power-lockdown/` in plain Node, and `pipelines/semantic-layer/models/power_lockdown/` in dbt with MetricFlow on DuckDB. The chart of the four regions is `charts/power_lockdown.py` in Altair, drawn by `src/lib/charts/power.mjs`. Data and results are in `data/power-lockdown/`.
- **Pull requests:** the data, the model and the first page, https://github.com/felipealves7/felipealveslab/pull/88 (brief: https://github.com/felipealves7/felipealveslab/issues/86). Ask this lab, https://github.com/felipealves7/felipealveslab/pull/127 and https://github.com/felipealves7/felipealveslab/pull/130. The story and its picture, https://github.com/felipealves7/felipealveslab/pull/133.
- **Ask this lab:** `pipelines/ask-the-lab/`, Qwen 3.8 27B on Cloudflare Workers AI for reading the question, and Cloudflare D1 for the figures.
- **Running cost:** US$0 a month. The page, the dbt docs and the recorded answers are files served with the site. The live box runs on free tiers and stops at 50 questions a day.

Data: Operador Nacional do Sistema Elétrico (ONS), Curva de Carga Horária, Subestações and Capacidade de Transformação, Creative Commons Attribution. Oxford COVID-19 Government Response Tracker, Blavatnik School of Government, University of Oxford, CC BY 4.0. Banco Central do Brasil, IBC-Br, ODbL. Every comparison, weight and estimate computed by this Lab.

</details>
