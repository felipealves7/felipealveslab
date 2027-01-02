---
title: "A cancelled flight is never late."
type: "research study"
lane: "data engineering"
format: "story"
field: "Aviation"
status: "live"
question: "Did US domestic flights get more reliable in 2026, and does the average arrival delay give the right answer?"
finding: "US flights got a little less reliable in 2026, and the average delay hid it: 9.33 minutes in both years, while cancellations rose from 1.57% to 2.20% of flights."
answer:
  value: "9.33 min"
  label: "average delay in both years, while cancellations rose from 1.57% to 2.20% of flights"
payer: "An airline or airport operations team, or an analyst who reports on-time performance, that needs a reliability measure cancellations cannot hide behind."
dataSource: "US Bureau of Transportation Statistics, Reporting Carrier On-Time Performance (1987-present): 20 monthly archives from https://transtats.bts.gov/PREZIP/, January 2025 to August 2026; the shutdown test re-reads September to November 2025 from the same archive, downloaded on 22 November 2026"
dataLicence: "Public US federal flight records. The Data.gov record https://catalog.data.gov/dataset/bts-flight-data gives https://www.usa.gov/government-works as its licence. No Creative Commons licence is claimed."
dataFreshness: 2026-10-30
synthetic: false
limits: "Reported US domestic flights only, counted per flight, not per passenger. It shows what changed, not why, and blames no airport or airline. One full year of seasons. The fall in on-time arrivals is within normal repeat-period variation. The figures are the 30 October 2026 snapshot; later months are saved separately. The shutdown test compares groups of routes; it cannot separate the FAA order from the controller shortages and weather of the same days."
skills: "Python, SQL and dbt on DuckDB, 92 data tests run in GitHub Actions, a Tableau dashboard, charts in Altair, and JavaScript for the picture"
runningCost: "US$0 a month. The page reads saved files. A free weekly GitHub Actions job adds each month BTS publishes to the project's data; no paid service."
builtBy: "https://github.com/felipealves7/felipealveslab/pull/27"
published: 2026-11-01
---

## The story

Every dot is a thousand US flights, January to August 2026, at the minute they landed. Orange is the ones that never did. The ruler balances at the average. Scroll, and I'll show you what it misses. Source: US Bureau of Transportation Statistics.

### Take one Tuesday in Seattle.

11 November 2025, 405 flights on the board. Each dot is one of them. It drops where it landed: early to the left, late to the right.

### Most of them landed early.

321 of the 381 that landed beat the timetable. A good day to fly, you'd say.

### On average, 12 minutes early.

That's all an average is: the point where the ruler balances. The further out a flight lands, the harder it pulls.

### 24 flights aren't on the ruler.

They were cancelled. They never landed, so they have no minute and no weight. As far as the average knows, nobody was waiting for them.

### Now the whole country, for eight months.

January to August 2025. Each dot is a thousand flights now. Most still land early, but the late ones pull so hard that the ruler balances at 9.33 minutes late.

### A year later, the same 9.33.

The same months of 2026. The ruler didn't move. 30,335 more flights were cancelled, and they fell straight past it.

### Your turn. Make the average better.

Drag the handle left and cancel the latest flights. Keep an eye on the number in the corner.

## The same 9.33, two years running?

To the second decimal, and that part is a coincidence. January, March and August of 2026 ran later than the year before, the other five months ran earlier, and the two sides met in the middle.

What isn't a coincidence is what the number left out. An average of the flights that landed has no way to show the ones that never did.

## So did flying get worse?

A little. Out of every 100 flights on the timetable, 75.6 landed on time in 2025 and 74.5 in 2026, where on time means less than 15 minutes late. A change that small could be an ordinary bad patch.

Cancellations went from 73,590 to 103,925, and four in five of the extra ones came in January, February and March. What I can't tell you is why.

## Do airlines cancel flights to look punctual?

I can't tell, and I'm not saying they do. I'm saying the average would hardly notice.

In November 2025, with the US government shut down, airlines were ordered to cut flights at 40 busy airports. For ten days, 1 flight in 20 was cancelled instead of 1 in 200, and the average delay moved by about two minutes. That Tuesday in Seattle was one of those days.

## What should I ask instead?

Two things: how many of the flights on the timetable got there on time, and how many were cancelled. I'd print both next to the average in any report that has one. The first is the number in the corner of that last picture. Cancel every late flight in the country and it stays at 74.5%.

It isn't only airports. A call centre that counts only the calls it answered looks faster when people hang up. When an average improves, I ask what left it. Lists have the same trouble: [some of the world’s runways are zero feet long](/lab/airport-data-contract).

## If you want to check my work

<details>
<summary>How I know</summary>

I counted every flight the airlines reported from January 2025 to August 2026 and compared the same eight months of each year. Then I asked three questions: what changed, could a different mix of flights explain it, and could it be chance.

### The data

- **Twenty monthly archives** of the BTS Reporting Carrier On-Time Performance table, January 2025 to August 2026, downloaded on 30 October 2026 from the [official archive](https://transtats.bts.gov/PREZIP/). The [field list](https://www.transtats.bts.gov/Fields.asp?gnoyr_VQ=FGJ) still showed August 2026 as the latest month on 1 November 2026. In total 11,730,351 scheduled flights, every row kept, none sampled.
- **On time** means less than 15 minutes late. A flight counts as arrived only if it was neither cancelled nor diverted and has an arrival delay.
- **Every rate is a sum divided by a sum,** never an average of rates. The comparison uses January to August of each year, the months both years have.

### January to August, side by side

| Measure | 2025 | 2026 |
| --- | --- | --- |
| Scheduled flights | 4,680,482 | 4,728,732 |
| Average arrival delay | 9.33 min | 9.33 min |
| Average minutes late, early counted as zero | 17.98 min | 18.46 min |
| On-time arrival rate | 77.09% | 76.44% |
| On time, out of all scheduled flights | 75.64% | 74.50% |
| Cancellation rate | 1.57% | 2.20% |

- **The average stayed flat because both sides grew.** Minutes late went from 17.98 to 18.46 for each flight that landed. Minutes early, which count as minus, went from 8.65 to 9.14.
- **And because the months evened out.** January, March and August ran later in 2026, by 2.65, 5.10 and 4.53 minutes. The other five months ran earlier, by 0.88 to 3.96.
- **Cancellations rose by two fifths,** and fewer of all scheduled flights arrived on time. Of the 30,335 extra cancellations, 24,366 came in January, February and March.

### Could it be a different mix of flights?

Partly. Some of the fall in on-time arrivals comes from a different mix of routes, airlines and times of day. The network-wide fall is 0.65 points. On the 77,646 groups of route, airline, time of day and month seen in both years with at least 20 arrivals each, it is 0.37 points as measured and 0.36 points with the mix held fixed. Those groups cover 73% of each year's arrivals. With a threshold of 5 arrivals the fixed-mix fall is 0.49 points, on 83% of arrivals; with 50 it is 0.15 points, on 31%.

### Could it be chance?

It could. A seven-day block bootstrap of the network's daily results, 2,000 repetitions, puts the repeat-period range of the change in on-time arrivals at −3.15 to +1.74 points. The range includes zero, so these 20 months do not show a lasting decline in on-time performance. The counts themselves are what carriers reported, not a sample.

### The pipeline and its tests

Python downloads and reads the archives; dbt builds the tables on DuckDB. 9 models, 92 data tests passed, and 8 Python tests passed. A separate run showed that reloading a month replaces changed, deleted and new rows and matches a clean rebuild. The monthly table matches the counts taken straight from the original CSV files in all 180 comparisons, 9 measures for each of 20 months. This site checks that again on every build, and the build stops if a single count differs.

### Data problems, found and fixed

- BTS airport ID 14027 carries two codes in this extract, PBI and DJT. Grouping by code would split one airport in two. The pipeline groups by the stable BTS ID and keeps the reported codes.
- The first monthly reload appended rows instead of replacing them. It now deletes a month before loading it, and fails if no month is named.
- One 2025 flight was neither cancelled nor diverted but has no arrival delay. It stays in the scheduled counts and its delay is not guessed.
- Departures scheduled at 2400 needed an explicit rule. They go in the midnight band.
- Loading the 30 MB airline-level file into Tableau Public lost the connection. A 7.8 MB route-by-month file, which keeps every flight in its totals, loaded. Airline and time of day cannot be explored in that dashboard.

### The picture

- **In the eight months, a dot is 1,000 flights.** Each column of the ruler shows its flights in whole dots, and together they are 4,592 dots for 2025 and 4,609 for 2026, one for every thousand flights that landed. Orange works the same way, 120 dots to a row.
- **The ruler runs from an hour early to three hours late.** The few flights that were earlier stand in the first column. Everything three hours late or more shares the last stretch, up to 4,381 minutes late. The average uses their real minutes.
- **The point under the ruler is the true average,** worked out from every flight's own minutes and not from the dots. The ruler tips only while the point is on its way there.
- **Diverted flights aren't drawn:** 14,526 in 2025 and 15,941 in 2026, about 3 in every 1,000. They went to another airport first and have no arrival delay in the table, so the average leaves them out too.
- **The day** is 11 November 2025 for the 405 flights scheduled to leave Seattle-Tacoma. Each one drops at the time it was due to leave and stands at the minute it landed, wherever that was. Of the 24 cancelled, 19 were cancelled for the air traffic system.
- **In the last step** the handle cancels every flight at least that late. The rest keep the minutes they had. The share on time doesn't move because it counts flights less than 15 minutes late, and the handle stops there.
- **The counts, minute by minute,** come from the same rebuilt archives (`pipelines/aviation-reliability/minutes.py`). Their totals are checked against the monthly table before they are saved in `data/aviation-minutes/`.

</details>

<details>
<summary>November 2025, when airlines were told to cut flights</summary>

A shock is a fairer test than a trend. Here a rule hit 40 airports and left the rest alone, so the flights it missed show what would have happened anyway.

### The order

During the 2025 federal government shutdown, the FAA ordered airlines to cut scheduled domestic flights at 40 busy airports from 7 November ([the order and its airport list](https://www.govinfo.gov/content/pkg/FR-2025-11-12/html/2025-19850.htm)). As applied, the cut was 4% from 7 November and 6% from 11 November, and went no higher ([PBS, 14 November 2025](https://www.pbs.org/newshour/nation/faa-eases-commercial-flight-restrictions-after-shutdown-strain-but-some-limits-remain)). It was 3% on 15 and 16 November and was lifted at 6 a.m. EST on 17 November ([CBS](https://www.cbsnews.com/amp/texas/news/faa-lifts-emergency-order-slashing-flights)). Flights between two airports off the list were outside the order, so they are the comparison.

### The data

The same BTS table, re-read for 1 September to 30 November 2025 on 22 November 2026: 1,738,833 scheduled flights. Each flight is grouped by whether a listed airport is at both ends, one end or neither.

### Cancelled, out of the flights scheduled

| Flights | Shutdown, before the order (1 Oct to 6 Nov) | Order in force (7 to 16 Nov) | After the order (17 to 30 Nov) |
| --- | --- | --- | --- |
| Listed airport at both ends | 0.62% (1,821 of 291,953) | 5.62% (4,370 of 77,787) | 1.25% (1,368 of 109,152) |
| Listed airport at one end | 0.45% (1,793 of 395,285) | 4.99% (5,237 of 104,975) | 1.77% (2,613 of 147,523) |
| No listed airport | 0.26% (79 of 29,944) | 0.37% (29 of 7,896) | 0.75% (89 of 11,879) |

### What it shows

- **The cuts landed where the order applied.** From the shutdown weeks to the order days, the cancellation rate rose 4.99 points on routes with a listed airport at both ends and 4.54 points at one end, against 0.10 points on routes with neither: differences of 4.89 and 4.43 points.
- **Most were coded to the air traffic system.** During the order, 72.99% of cancellations carried the National Aviation System code, against 31.49% in the shutdown weeks before it.
- **They appear as cancellations, not as missing flights.** Scheduled flights on the order days were 0.95% (both ends) and 1.32% (one end) below the same weekdays in the four weeks before. BTS counts a flight as cancelled when it was still listed in the airline's reservation system in the seven days before departure ([BTS glossary](https://transtats.bts.gov/Glossary.asp?v0qrA=P)), and the order gave one day's notice.
- **The average delay hides most of it.** Across all flights, the cancellation rate went from 0.51% to 5.05%, almost ten times, while the average arrival delay of the flights that landed went from 5.37 to 7.72 minutes.
- **The level of detail decides what you see.** Taken as a month, November 2025 cancelled 2.49% of flights (14,195 of 570,550). Taken by day, 9 November cancelled 12.13% (2,480 of 20,442).
- **The size of the cut did not set the size of the damage.** On flights touching a listed airport, 8.76% were cancelled on the 4% days, 3.87% on the 6% days and 0.84% on the 3% days. The three worst days, 8 to 10 November, all fell in the 4% step.

The daily chart and the period table are also on Tableau Public, as the [shutdown view](https://public.tableau.com/app/profile/felipealves7/viz/BTSFlightReliability/Shutdowncuts) of the flight dashboard; its twelve rates match `data/aviation-shutdown/results.json`.

### The code and its tests

`pipelines/aviation-shutdown/` downloads the three archives, totals each day by exposure group and by origin airport, and computes these results. Its tests check the counting rules, the analysis on synthetic days, that both daily files count every flight once, and that `data/aviation-shutdown/results.json` is what the code computes. `scripts/aviation-shutdown-page.test.mjs` pins every figure in this section to that file.

</details>

<details>
<summary>What could make this wrong</summary>

- **Only the flights airlines report.** BTS rules decide which US domestic flights are in the table, so not every US flight is there. I count flights, not passengers, and I don't follow connections.
- **The average isn't blind every day.** On 9 November 2025, 12.13% of flights were cancelled and the rest landed 39.72 minutes late on average. When the whole system jams, the flights that do land are late too. The average goes blind when cancellations rise and everything else runs as usual.
- **I picked Seattle because it shows the point plainly.** Across the country that Tuesday, 942 of 17,867 flights were cancelled and the average was 0.74 minutes late.
- **The last step is arithmetic, not a forecast.** The flights you leave keep the minutes they had. In real life, cancelling one flight can make the next one later, or earlier.
- **What changed, not why.** The data shows that cancellations rose and fewer flights arrived on time. It doesn't say why, and it ranks no airport or airline. "Airport" means where a flight left from, not who caused a delay.
- **One full year.** 2025 is the only complete year here, so I can describe the seasons but not prove a pattern.
- **The 2026 drop could be chance.** The range in How I know includes zero.
- **The shutdown test compares groups of routes.** It cannot separate the FAA order from the controller shortages and weather of the same days. Routes between two unlisted airports are few: 7,896 flights over the ten order days.
- **A fixed snapshot.** BTS can revise past months. The SHA-256 of every archive is in `data/aviation-reliability/source-manifest.json`; a refresh would replace whole months.
- **Rebuilt in Actions, not by the site.** The site does not rerun the pipeline: it recomputes every figure from the saved monthly table and checks that table against the independent counts. The pipeline itself reruns in GitHub Actions from the 20 BTS archives. On 30 November 2026, and again on 25 December 2026, it rebuilt that table byte for byte, with 92 of 92 data tests passing.
- **Tableau and Kaggle are extras.** This page does not depend on them. The Tableau dashboard refreshes daily from the pipeline's newest files, so it runs past this page's 30 October snapshot. When checked signed out on 5 December 2026 (revision 1.6, republished that day), four of its states matched the project's data and September 2026 matched the newer file; its own year, month and airport controls were not clicked. The Kaggle notebook and dataset were public when checked on 21 November 2026. On wide screens, this page asks public.tableau.com for the dashboard as you reach it; phones get a link to it instead.

</details>

<details>
<summary>Month by month, and the dashboard in Tableau</summary>

### Pick a measure, compare the months

Every value is worked out from the saved monthly totals when the site is built, to August 2026, the latest month in this snapshot. "Show the numbers" lists them all.

<div data-lab-chart="flight-months"></div>

### Where 11,488,350 flights landed

60% of arrivals were early. The middle one was 6 minutes early. One in ten was 50 minutes late or more, and one in a hundred 230 minutes or more. The average folds all of that into one number.

<div data-lab-chart="flight-delays"></div>

### The same data in Tableau and on Kaggle

The [dashboard on Tableau Public](https://public.tableau.com/app/profile/felipealves7/viz/BTSFlightReliability/Flightreliability) refreshes daily from the Lab's pipeline, so it runs past this page's snapshot. Pick a year and months, then click an origin to filter the routes. Its [second view](https://public.tableau.com/app/profile/felipealves7/viz/BTSFlightReliability/Shutdowncuts) shows November 2025. The analysis is also a [notebook on Kaggle](https://www.kaggle.com/code/felipealves7/aviation-reliability-what-average-delay-hides), run from a [public dataset](https://www.kaggle.com/datasets/felipealves7/aviation-reliability-bts-foundation-v1) with the selected fields for all 20 months, the tested tables and the dbt project.

On a wide screen, the dashboard loads here as you reach it, with Tableau's own script and cookies.

<div data-lab-chart="flight-dashboard"></div>

</details>

<details>
<summary>The pipeline, with the code that ran</summary>

<div data-lab-chart="flight-pipeline"></div>

</details>

<details>
<summary>How it was built</summary>

- Analysis and pipeline: `pipelines/aviation-reliability/project/`, the code of package `aviation-reliability-v1` (30 October 2026), byte for byte apart from its export step, which checks as many months as a run downloads. Python download and ingest, dbt models on DuckDB, a Python notebook and a Tableau Public draft. The `flight-rebuild` workflow reruns it in GitHub Actions, checks the result against the saved files and counts the flights minute by minute for the picture. The `flight-refresh` workflow runs it again each time BTS publishes a new month and saves the result on the `flight-runs` branch; the figures on this page stay the 30 October snapshot. The package is also public as a Kaggle dataset; the code cells on this page are exact copies of its files.
- **The picture** is drawn in plain JavaScript on a canvas (`public/js/story.js` and `public/js/story-balance.js`), with no library and nothing fetched. Without JavaScript, the page shows a still of it and the same words.
- The first version of this page: pull request https://github.com/felipealves7/felipealveslab/pull/27
- The story, its picture and the counts behind it: pull request https://github.com/felipealves7/felipealveslab/pull/135
- The project in this repository, rebuilt in GitHub Actions: pull request https://github.com/felipealves7/felipealveslab/pull/97
- The shutdown test: pull request https://github.com/felipealves7/felipealveslab/pull/76. Pipeline `pipelines/aviation-shutdown/`, saved files `data/aviation-shutdown/`, built and tested in this repository.
- The charts in Altair (`charts/aviation_months.py`, `charts/aviation_delays.py`): pull request https://github.com/felipealves7/felipealveslab/pull/79
- Saved files: `data/aviation-reliability/`, copied byte for byte from the package, with SHA-256 in its README. The counts behind the picture: `data/aviation-minutes/`. Code: `src/lib/aviation/` and `src/lib/stories/balance.mjs`. Tests: `scripts/aviation-page.test.mjs`, which pins the figures on this page to the saved files, and `scripts/story-pages.test.mjs`, which runs the picture's script and holds its steps to the words.
- On other platforms: the [dashboard on Tableau Public](https://public.tableau.com/app/profile/felipealves7/viz/BTSFlightReliability/Flightreliability) and its [shutdown view](https://public.tableau.com/app/profile/felipealves7/viz/BTSFlightReliability/Shutdowncuts), checked signed out on 5 December 2026, and the [notebook on Kaggle](https://www.kaggle.com/code/felipealves7/aviation-reliability-what-average-delay-hides) and the [dataset on Kaggle](https://www.kaggle.com/datasets/felipealves7/aviation-reliability-bts-foundation-v1), checked on 21 November 2026. The record of those checks, with the figures read off the dashboard, is `data/aviation-reliability/external.json`.
- The dashboard's data: a Google Sheet that a short Apps Script in my Google account refills once a day from two files in this repository, the route-month file on the `flight-runs` branch and `data/aviation-shutdown/tableau-daily.csv`. Tableau Public keeps the workbook in sync with that sheet. A copy of the script, with its tests, is in `pipelines/aviation-reliability/google-sheet/`; the September 2026 row the dashboard shows is saved in `data/aviation-reliability-refresh/`.
- Running cost: US$0 a month. The page reads saved files; the weekly `flight-refresh` job runs free in GitHub Actions, and the daily sheet copy and Tableau Public's refresh are free; no paid service.

</details>
