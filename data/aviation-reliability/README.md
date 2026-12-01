# aviation-reliability

Saved outputs and code of the flight-reliability project, used by `/lab/aviation-reliability`. The
project itself is in `pipelines/aviation-reliability/project/`. The site reads these files and never
rewrites them; the `flight-rebuild` workflow reruns the project and checks its output against them
(see "The rebuild" below). Every file is a byte-for-byte copy from the project's package `aviation-reliability-v1` (30 October 2026, SHA-256 of the ZIP
`d4ebb48a6befb176b1716fa2e199c00391e2e169b29e02fdbdb193e855f9755e`).

## Source and licence

- **Source:** US Bureau of Transportation Statistics, Reporting Carrier On-Time Performance (1987-present).
  Twenty monthly archives, January 2025 to August 2026, from https://transtats.bts.gov/PREZIP/.
  The field list https://www.transtats.bts.gov/Fields.asp?gnoyr_VQ=FGJ showed August 2026 as the latest
  month on 1 November 2026.
- **Licence:** public US federal flight records. The Data.gov record
  https://catalog.data.gov/dataset/bts-flight-data (publisher: Bureau of Transportation Statistics) gives
  https://www.usa.gov/government-works as its licence; that address redirects to USAGov's page on
  government works and copyright. No Creative Commons licence is claimed. Opened on 1 November 2026.
- **Retrieved:** 30 October 2026. A fixed snapshot; no update cadence. BTS can revise past months.
  The `flight-refresh` workflow saves later months on the `flight-runs` branch; these files stay as they are.
- **Synthetic:** no.
- **Personal data:** none. Rows are flights, aggregated here to months and 15-minute delay bands.

## Files

| File | What it is | SHA-256 (first 12) |
| --- | --- | --- |
| `mart_month.csv` | Monthly network totals from the dbt model `mart_month` | `24453054391a` |
| `delay_histogram.csv` | Observed arrivals per 15-minute arrival-delay band | `58802de20692` |
| `cached-results.json` | The project's saved summary: January to August totals and rates for both years | `21a446482cb2` |
| `analysis-results.json` | Saved analysis output: fixed-mix comparison, bootstrap ranges, delay percentiles | `66e6dd9e42c8` |
| `independent-raw-totals.json` | Monthly totals counted straight from the original CSV files, outside dbt | `5da8386ea774` |
| `validation-summary.json` | The project's test summary: dbt models and tests, Python tests, reload check | `fee0b01e624a` |
| `source-manifest.json` | One record per downloaded archive: URL, bytes, SHA-256, retrieval time | `f8cd5c6ea23d` |
| `metric-contract.json` | Definitions: numerator and denominator of every measure | `4c23d6e38b0e` |
| `source-code-checksums.json` | SHA-256 of every source file in the package | `f652b88cc6e9` |
| `code/` | Seven code files shown on the page, unchanged; their SHA-256 match `source-code-checksums.json` | |
| `external.json` | Written here, not from the package: a dated, signed-out check of the Tableau dashboard and the Kaggle notebook and dataset, with the figures read off the dashboard | |

## The package in public

The whole package, code included, is public as the Kaggle dataset
https://www.kaggle.com/datasets/felipealves7/aviation-reliability-bts-foundation-v1 (Version 3, a cleaned
release of 1 November 2026). `external.json` records the checks of it and of the Tableau dashboard.

`pipelines/aviation-reliability/fetch_package.py` downloads Version 3 with kagglehub, signed out, and
checks it without running any of it: the 34 files in `source-code-checksums.json` against their
SHA-256, and the 16 copies in this folder against the package's own files. The `flight-package`
workflow runs it on every pull request and merge that changes this folder. On 26 November 2026,
34 of 34 source files and 16 of 16 copies matched.

## Columns and units

`mart_month.csv`: `source_period` (YYYY-MM), `year`, `month`, then counts of flights: `scheduled`,
`cancelled`, `diverted`, `observed_arrivals` (neither cancelled nor diverted, with an arrival delay),
`on_time` (observed and less than 15 minutes late), `delayed` (observed and 15 minutes or more late),
`unclassified` (neither cancelled nor diverted, but no arrival delay), and two sums in minutes:
`arrival_delay_sum` (signed, early arrivals negative) and `positive_delay_sum` (early arrivals as zero).
Rates are sums divided by sums, as `metric-contract.json` defines.

`delay_histogram.csv`: `bin_start` in minutes (−60 holds every arrival more than 30 minutes early, 180
holds every arrival 180 minutes or more late, other bands are 15 minutes wide) and `flights`.

## Checks run on every build of this site

`scripts/aviation-page.test.mjs` and the page components stop the build when:

- a month's flights do not add up (scheduled = cancelled + diverted + observed + unclassified);
- January to August of either year differs from `cached-results.json` by a single count;
- any of the 180 monthly totals (9 measures × 20 months) differs from `independent-raw-totals.json`;
- the delay bands do not add up to the observed arrivals;
- a file in `code/` no longer matches its SHA-256 in `source-code-checksums.json`.
