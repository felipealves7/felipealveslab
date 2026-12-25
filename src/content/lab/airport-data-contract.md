---
title: "Six of the world’s runways are zero feet long."
subject: "Airport data pipeline"
type: "production-like demo"
format: "short"
lane: "data engineering"
field: "Aviation"
status: "live"
question: "Can a small weekly pipeline load a public dataset it does not control, reject bad rows through a written data contract, and say plainly when the data went stale or changed shape?"
finding: "The free public list of the world’s runways gives six of them a length of zero feet. I wrote down 19 things that list has to get right, and a small program checks them every Monday: 49,955 runways at the last count."
answer:
  value: "6 of 49,955"
  label: "runways on the public list have a length of zero. A check of 19 rules has counted them every Monday since November 2026"
caption: "One line for every 400 runways, to one scale. OurAirports, 25 December 2026"
facts:
  - ["Data", "OurAirports’ free public list: 86,585 airports and 49,955 runways in 249 countries"]
  - ["Runs", "Every Monday, by itself. Ten real runs since 29 October, all passed"]
  - ["Cost", "US$0 a month"]
skills: "Data contracts, data quality testing, scheduled pipeline (GitHub Actions), Node.js, Altair"
code: "https://github.com/felipealves7/felipealveslab/tree/main/pipelines/airport-contract"
payer: "A finance or operations team that depends on a public reference table, such as airport codes and countries, and needs to know before a report breaks when the table changes shape or goes stale."
dataSource: "OurAirports open data (airports, runways, countries), https://ourairports.com/data/"
dataLicence: "Public Domain, per https://ourairports.com/data/ (no guarantee of accuracy). Repository licence: Unlicense."
dataFreshness: 2026-12-21
synthetic: false
limits: "It checks shape, ranges and links between files, not whether a name or coordinate is right. Ten real runs so far. Tolerances were set after looking at the first real run. Plain Node, not dlt, dbt and DuckDB."
runningCost: "US$0 a month. One weekly job on GitHub's standard runners, free for public repositories; the page reads saved files."
builtBy: "https://github.com/felipealves7/felipealveslab/pull/11"
published: 2026-10-29
---

## What I found

At least, that's what the list says. OurAirports keeps a free public list of runways, 49,955 of them at the last count, and six have a length of zero.

I didn't find them by reading 49,955 lines. I wrote down 19 things the list has to get right, and a small program checks them every Monday. It has found six every time since October.

Six bad lines out of 49,955 is nothing, so it counts them and lets the list through. When I renamed a column on purpose, it stopped, and said which one.

The catch: it knows a runway can't be zero feet long. It has no idea whether the rest are right.

### It checks again every Monday

<div data-lab-chart="airport-log"></div>

## The 19 things I check

Six look at whole files: each file must have the columns the pipeline reads, and a row count inside written bounds. Thirteen look at every row: for example, `id` is an integer and appears once, latitude and longitude are in range, `iso_country` exists in the countries table, and each runway points to a real airport. A bad row is counted and not trusted. A row rule fails the run only when its share of bad rows goes over its tolerance: none for eleven rules, 0.1% for two.

<div data-lab-chart="airport"></div>

There is one more test, on age. The pipeline reads the `Last-Modified` header of each file and keeps the oldest. A run fails when that date is more than 7 days before the run.

## Watch a check run, or break it yourself

Replay a saved run step by step: where the data comes from, how it is fetched and parsed, the rules as written, and the gate that passes or fails the run. Each step shows the code that runs, read from the pipeline files when the site is built. Then run the same code on today's files in your browser, break a copy on purpose, and watch the gate turn red.

<div id="airport-replay" class="airport-replay"><p>The replay needs JavaScript. The saved runs are in <code>data/airport-contract/results.json</code> and the code is in <code>pipelines/airport-contract/</code>.</p></div>

## How I know

I wrote the rules down first, then ran the pipeline on the real files and on copies I broke on purpose. Each break has to fail exactly the rules it should.

**Data.** Three files from [OurAirports](https://ourairports.com/data/): airports, runways and countries. They are downloaded from `davidmegginson.github.io/ourairports-data`, the published copy of the [ourairports-data repository](https://github.com/davidmegginson/ourairports-data). The data page says the files are updated every night and released to the Public Domain, with no guarantee of accuracy.

**Results.**

- **Ten real runs, 29 October to 21 December 2026: all passed.** Each found the same one thing: six runways with a length of 0 ft. On the first run that was 6 of 48,382, and on 21 December 6 of 49,955, both 0.012%, under the 0.1% allowed, so the runs passed with those rows counted. Every other rule found nothing. The files were less than a day old each time.
- **Rehearsed break, 29 October: failed, for one reason.** `iso_country` was renamed to `country_code` in memory; upstream was not changed. Three rules went red, but two of them only read the missing column, so the run reports one cause, "The airports file has no iso_country column", with the two rules listed under it.
- **Seven rehearsed breaks in the tests,** from a renamed column to a file cut short. Tests check that each break fails exactly the rules it should.

**The weekly job.** It is set on GitHub Actions for Mondays at 03:17 UTC, and runs after each change to the pipeline. GitHub starts it when it has room: so far, between 10:51 and 19:37 UTC. It saves every run, passed or failed, on the `airport-runs` branch. This page reads that branch, and falls back to the copy saved with the page. The log above says how long ago the last pass was, worked out in your browser, and that a check is overdue once it is more than 8 days old.

**The picture.** Every runway with a length on the list of 25 December, 49,587 of them, sorted by length, with one line for every 400. The six at zero are drawn on their own, and 366 have no length at all. `pipelines/airport-contract/lengths.mjs` makes the file behind it.

**Tests.** 40 tests: 22 for the pipeline, the breaks and the runway lengths, 18 for the figures and sentences on this page, pinned to the saved runs.

**How to rerun.**

- `node pipelines/airport-contract/run.mjs` downloads the files, checks them and appends one run to `data/airport-contract/results.json`.
- `node pipelines/airport-contract/run.mjs --rename airports.iso_country=country_code` repeats the rehearsal.
- `node --test "pipelines/airport-contract/*.test.mjs" scripts/airport-page.test.mjs` runs the tests.

## What could make this wrong

- **It checks shape, not truth.** Columns, ranges, codes and links between files. It cannot tell whether an airport's name or coordinates are right.
- **Few runs so far.** Eight Mondays, and two runs on the first day. A trend needs months of them.
- **Tolerances and row bounds were set after looking at the first real run.** That makes the first pass less informative than it looks.
- **Freshness is the file date, not the truth.** A file can be new and still wrong.
- **The weekly job needs GitHub to keep it switched on.** GitHub [disables scheduled workflows in a public repository](https://docs.github.com/en/actions/managing-workflow-runs-and-deployments/managing-workflow-runs/disabling-and-enabling-a-workflow) after 60 days with no repository activity. Its documentation does not say what counts as activity, and whether the job's own saves count has not been tested. If the job stops, the log on this page says a check is overdue after 8 days.
- **A failed download is not saved as a run.** The job shows red on GitHub, and the log says a check is overdue after 8 days, but the page does not list the failed attempt.
- **"Run it yourself" downloads the full files into your browser** and parses them there. The page can pause for a second or two, and a phone may run short of memory.

## How it was built

- First version: pull request https://github.com/felipealves7/felipealveslab/pull/11
- The replay and the weekly job: pull request https://github.com/felipealves7/felipealveslab/pull/24
- The check chart in Altair (`charts/checks.py`): pull request https://github.com/felipealves7/felipealveslab/pull/79
- The picture and the log: pull request https://github.com/felipealves7/felipealveslab/pull/133
- Plain Node with no dependencies. Three files this size don't need dlt, DuckDB and dbt.
- Code: `pipelines/airport-contract/` and `src/lib/airport/`. Saved runs: `data/airport-contract/`, and the `airport-runs` branch for the weekly runs. Tests: `pipelines/airport-contract/*.test.mjs` and `scripts/airport-page.test.mjs`.
- Running cost: US$0 a month. The weekly job runs on GitHub's standard runners, which are [free for public repositories](https://docs.github.com/en/billing/concepts/product-billing/github-actions). The page reads saved files from GitHub and from this site.
