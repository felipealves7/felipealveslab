---
title: "For 27 days, Brazil’s power prices had an extra zero. In the date."
subject: "Power price data contract"
type: "production-like demo"
format: "short"
lane: "data engineering"
field: "Energy"
status: "live"
question: "Can a small pipeline load Brazil's hourly power spot price (PLD), enforce a written data contract, and show which published values were later revised or went missing?"
finding: "In 2025, Brazil’s official file of hourly power prices wrote 27 of its days with an extra zero: 01, then 1, then 01 again. A small program reads both, and checks 13 things before the prices are used. All 205,824 passed."
answer:
  value: "13/13"
  label: "checks passed on 205,824 hourly prices, 2021 to November 2026"
caption: "Every day of 2025, as the official file of power prices writes it"
facts:
  - ["Data", "205,824 hourly prices published by CCEE, 1 January 2021 to 14 November 2026"]
  - ["Result", "13 of 13 checks passed. With a column renamed on purpose, the run failed and named the one cause"]
  - ["Cost", "US$0 a month"]
skills: "Data contracts, data quality testing, change tracking with file fingerprints (SHA-256), Node.js, Altair"
code: "https://github.com/felipealves7/felipealveslab/tree/main/pipelines/ccee-pld"
payer: "A finance, risk or trading-support team that prices energy exposure from a public price series and needs to know when the series has gaps, changes shape or is restated before a report goes out."
dataSource: "CCEE open data, PLD_HORARIO (hourly PLD by submarket), https://dadosabertos.ccee.org.br/dataset/pld_horario. Files for 2021 to 2026, downloaded 14 Nov 2026."
dataLicence: "CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/), as named on the dataset page, and CCEE's site terms of use. Attribution: Câmara de Comercialização de Energia Elétrica (CCEE)."
dataFreshness: 2026-11-14
synthetic: false
limits: "One snapshot so far, so no restatement has been looked for yet. Refreshes are manual downloads because CCEE refuses automated ones. It checks shape, completeness and ranges, not whether a price is right. Plain Node, not dlt, dbt and DuckDB."
runningCost: "US$0 a month. No scheduled job and no live service; the page reads one saved file from this site."
builtBy: "https://github.com/felipealves7/felipealveslab/pull/49"
published: 2026-11-15
---

## What I found

Electricity in Brazil has a price for every hour, and CCEE, which runs the wholesale market, publishes them in one file a year. Until 2024 the file wrote the first of the month as 01. In 2025 it went over to a plain 1. Then in August the zero came back, stayed for three months, and left again.

You and I read 01 and 1 as the same day. Plenty of software doesn't, and that's how a report goes wrong with nobody having touched it.

So before I use the file, a small program checks 13 things I wrote down: 24 hours in every day, four regions in every hour, nothing twice, nothing missing. It reads 01 and 1 as the same day, and notes which one it saw. All 205,824 prices passed, from 2021 to November 2026.

The catch: it can tell when the file is broken. It can't tell when a price is wrong. I worked at CCEE for six years, and I check its files anyway.

## The 13 things I check

| Scope | Check | Rule |
| --- | --- | --- |
| File | `file.columns` | Each file has the six columns the pipeline reads |
| Row | `row.month` | `MES_REFERENCIA` is a month (YYYYMM) in the file's year |
| Row | `row.submarket` | `SUBMERCADO` is one of the four codes |
| Row | `row.day` | `DIA` exists in that month |
| Row | `row.hour` | `HORA` is a whole hour from 0 to 23 |
| Row | `row.period` | `PERIODO_COMERCIALIZACAO` equals (DIA − 1) × 24 + HORA + 1 |
| Row | `row.price_number` | `PLD_HORA` is a number with at most two decimals |
| Row | `row.price_bounds` | `PLD_HORA` is between 1 and 5,000 |
| Set | `set.key_unique` | Each month, submarket, day and hour appears once across all files |
| Set | `set.day_24_hours` | Every submarket has exactly the hours 0 to 23 on every day |
| Set | `set.all_submarkets` | Every day and hour has all four submarkets |
| Set | `set.no_missing_days` | Every day from 1 Jan 2021 to the newest day is present |
| Set | `set.fresh` | The newest priced day is at most 3 days before the download date |

Every check has tolerance zero: one bad row fails the run. `set.day_24_hours` is the daylight-saving check: a 23-hour or 25-hour day fails it. `row.period` checks the same thing from the hour count CCEE writes in each row. The price bounds are sanity bounds chosen for this contract to catch unit and decimal errors. They are not CCEE's regulatory floor and ceiling.

## The prices, day by day

The daily price in each of the four submarkets, the regions Brazil prices separately. Pick a period.

<div data-lab-chart="pld"></div>

The chart and the yearly table use the plain mean of each day's 24 hourly prices. They are not weighted by load, and they are this Lab's figures, not CCEE's. The highest hourly price in the files is 1,611.04, in all four submarkets, on 1 Sep 2026 at 18:00. Mean hourly price in `SUDESTE` by year: 280.50 (2021), 59.05 (2022), 72.16 (2023), 128.16 (2024), 224.31 (2025) and 194.92 (2026 to 14 Nov).

## What does it say when a file breaks?

I renamed one column in the 2026 file, in memory only, and ran it again. The run failed and gave one plain cause instead of three red checks: "Column PLD_HORA is missing from pld_horario_2026.csv". A finance, risk or trading team that prices energy from this file would hear that before a report goes out, not after.

Pick a run to see its 13 checks. Everything below is read from `data/ccee-pld/results.json`, saved with the page. Nothing is fetched from CCEE.

<div id="pld-explorer" class="pld-live" data-src="/data/ccee-pld/results.json"><p>The explorer needs JavaScript. The saved runs and figures are in <code>data/ccee-pld/results.json</code> and the code is in <code>pipelines/ccee-pld/</code>.</p></div>

## Have they changed a price after publishing it?

I don't know yet. That takes two downloads to compare, and so far there is one.

Each real run saves a snapshot: the file hashes and a SHA-256 fingerprint of each month's rows, sorted, so quoting, line endings and row order do not change it. 71 months are fingerprinted. The next run compares fingerprints and names the months CCEE rewrote, added or dropped. Run with `--previous <folder>` holding the older files, it also lists each hour whose price changed and each hour that went missing. New hours at the end of the series are expected, because the PLD is published each day for the next day.

## How I know

I wrote the 13 checks down before the first run, then ran them on the real files and on a copy I broke on purpose.

### Result

- **First real run, 15 Nov 2026, on the files downloaded 14 Nov 2026: passed 13 of 13 checks.** 205,824 hourly prices in six yearly files, 1 Jan 2021 to 14 Nov 2026: 2,144 days, each with 24 hours for each of the four submarkets. No bad row, no duplicate, no missing day.
- **Rehearsed break, same day: failed, with one cause.** Renaming `PLD_HORA` to `PLD` in the 2026 file, in memory only, failed `file.columns`. The two price checks that read that column were marked "not run" and reported under the same cause, "Column PLD_HORA is missing from pld_horario_2026.csv". The other 10 checks passed.
- **Restatements: none looked for yet.** One snapshot is saved, and one snapshot cannot be compared with anything. The comparison code is tested on small synthetic files; the first real comparison comes with the next download.

### Data

Six yearly CSV files from CCEE's [PLD_HORARIO dataset](https://dadosabertos.ccee.org.br/dataset/pld_horario), kept unchanged in `data/ccee-pld-horario/` with their SHA-256 hashes. Each row is one hour for one submarket: `NORDESTE`, `NORTE`, `SUDESTE` or `SUL`. The dataset page does not state the unit; the figures here are read as R$/MWh, which this page has not verified from CCEE. The files come in two shapes, and the loader accepts both and records which it saw:

- 2021 to 2024: every text field quoted, Windows line endings, oldest hour first.
- 2025 and 2026: no quotes, Unix line endings. The 2026 file lists the newest day first. The 2025 file lists its months in no fixed order.
- The day of the month is written two ways. The files for 2021 to 2024 write `07`, and 2026 writes `7`. The 2025 file does both: 2,592 rows, days 1 to 9 of August, September and October, have the leading zero, and the rest don't. The loader reads days as numbers, so `07` and `7` are the same day.

### Tests

14 tests in `pipelines/ccee-pld/pld.test.mjs`: one for the line reader, one showing both file shapes give the same rows and fingerprints, one clean file, six fault tests on small synthetic files (renamed column, 23-hour day, 25-hour day, missing submarket or day or unknown code, wrong hour count or day or year or price, stale files), three for snapshots and comparisons, one for the daily mean, and one that runs the contract on the real files. `scripts/pld-page.test.mjs` pins the figures on this page to the saved results. The chart has its own checks: `scripts/altair-charts.test.mjs` draws it from the saved results, and `python3 charts/build.py --check` confirms its saved spec is the one `charts/pld_daily.py` makes.

### How to rerun

- `node pipelines/ccee-pld/run.mjs --retrieved 2026-11-14` checks the files in `data/ccee-pld-horario/` and appends one run to `data/ccee-pld/results.json`.
- `node pipelines/ccee-pld/run.mjs --retrieved 2026-11-14 --rename pld_horario_2026.csv:PLD_HORA=PLD` repeats the rehearsal.
- `node --test pipelines/ccee-pld/pld.test.mjs scripts/pld-page.test.mjs` runs the tests.

## What could make this wrong

- **One snapshot.** Revision tracking needs at least two downloads. Until then the page reports that none has been looked for, not that there are none.
- **Manual refresh.** CCEE's portal refuses automated downloads from cloud servers (HTTP 403), so there is no scheduled job. A refresh is a browser download into `data/ccee-pld-horario/`, then one run. The badge by the saved runs turns to "Refresh due" 7 days after the last download.
- **Old files are only in git history.** Hour-level comparison needs the older download in a folder. Month fingerprints work without it.
- **It checks shape, not truth.** Columns, codes, whole days, ranges and freshness. It cannot tell whether a published price is right.
- **The unit and column meanings are read from the values.** The dataset page defines neither.
- **Licence terms.** The dataset page names CC BY 4.0 and also points to [CCEE's site terms of use](https://www.ccee.org.br/web/guest/termos-de-uso), updated 13 Oct 2025. Those terms allow non-profit reproduction of public content if it is kept intact and the source and the date and time of extraction are cited. The files here are unchanged and cite the source and the download date; the time of download was not recorded.

## How it was built

- Pull request: https://github.com/felipealves7/felipealveslab/pull/49. The daily price chart in Altair: https://github.com/felipealves7/felipealveslab/pull/78. The picture of the days: https://github.com/felipealves7/felipealveslab/pull/133
- Plain Node with no dependencies, as in the [airport pipeline](/lab/airport-data-contract). Six files this size don't need dlt, DuckDB and dbt.
- Code: `pipelines/ccee-pld/` and `public/js/pld-explorer.js`. Chart: `charts/pld_daily.py` in Altair, with the site's chart theme in `charts/theme.py`, drawn by `src/lib/charts/`. Saved runs and figures: `data/ccee-pld/`. Raw files: `data/ccee-pld-horario/`. Tests: `pipelines/ccee-pld/pld.test.mjs` and `scripts/pld-page.test.mjs`.
- Running cost: US$0 a month. No scheduled job and no live service.

Data: Câmara de Comercialização de Energia Elétrica (CCEE), PLD_HORARIO, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Daily means and yearly figures computed by this Lab.
