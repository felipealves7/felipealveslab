# aviation-reliability

The flight-reliability project behind `/lab/aviation-reliability`, the two checks that tie it to
the saved files the page reads, in `data/aviation-reliability/`, and its monthly refresh:

- `project/`: the project's code, byte for byte the public package's apart from one change to its
  export step (see `project/README.md`).
- `fetch_package.py`: downloads the public package from Kaggle and checks it against the saved files.
- `compare_rebuild.py`: checks a rebuild of the project, from the original BTS archives, against them.
- `minutes.py`: counts the rebuilt flights by the minute they landed, for the page's picture.
- `refresh.py`: runs the project through the latest month BTS publishes, checks the result and stages
  the files the `flight-runs` branch keeps.

## What the package check does

- Downloads Version 3 of the Kaggle dataset
  [`felipealves7/aviation-reliability-bts-foundation-v1`](https://www.kaggle.com/datasets/felipealves7/aviation-reliability-bts-foundation-v1)
  with [kagglehub](https://github.com/Kaggle/kagglehub), signed out. The dataset is public, and
  kagglehub needs sign-in only for private data or data that asks for consent.
- Checks the 34 source files listed in `data/aviation-reliability/source-code-checksums.json`
  against their SHA-256.
- Checks the 16 copies in `data/aviation-reliability/` against the package's own files, byte for
  byte. `REPO_COPIES` in `fetch_package.py` says where the package keeps each one, and a new file in
  that folder fails the check until it has an entry there.
- Writes the result as Markdown (`--summary`) and JSON (`--report`). Exit code 0 when everything
  matches; 1 when anything differs, is missing or is refused.

Nothing downloaded is run or imported: files are only read and hashed. A listed path that could
leave the package is refused, and so is any symbolic link.

## Run it

```sh
pip install -r pipelines/aviation-reliability/requirements.txt
python pipelines/aviation-reliability/fetch_package.py                   # download Version 3, check, delete
python pipelines/aviation-reliability/fetch_package.py --download-dir D  # the same, and keep it in D
python pipelines/aviation-reliability/fetch_package.py --package-dir D   # check a download already in D
```

The `flight-package` workflow runs the tests and the check on pull requests and merges that change
this folder, `data/aviation-reliability/` or the workflow, and by hand from the Actions tab or the
GitHub app, where another version of the dataset can be checked.

Tests, with no network: `python -m unittest discover -s pipelines/aviation-reliability`.

## The rebuild

The `flight-rebuild` workflow reruns the project in GitHub Actions, on Python 3.12 with the project's
pinned requirements. `project/scripts/reproduce.py --download --skip-notebook` downloads the 20
monthly archives, January 2025 to August 2026, from https://transtats.bts.gov/PREZIP/, ingests every
row, builds and tests the dbt project in a temporary DuckDB database, and runs the analysis, the
Python tests and the incremental-load check. `compare_rebuild.py` then checks four things:

- the archives: each one's SHA-256 and size against `data/aviation-reliability/source-manifest.json`;
- the dbt build: every model built and every data test passed, 9 and 92 as `validation-summary.json` records;
- the rows: each month's count against the totals taken straight from the original CSV files;
- the outputs, byte for byte: `mart_month.csv`, `delay_histogram.csv`, `independent-raw-totals.json`
  and `analysis-results.json`.

If BTS revises a month, that archive's hash changes and the comparison names the month. The workflow
runs on pull requests and merges that change the project, the comparison, the counts below or the
workflow, and by hand from the Actions tab or the GitHub app. Locally:

```sh
pip install -r pipelines/aviation-reliability/project/requirements.txt
python pipelines/aviation-reliability/project/scripts/reproduce.py --download --skip-notebook
python pipelines/aviation-reliability/compare_rebuild.py
python pipelines/aviation-reliability/minutes.py
```

## The counts behind the picture

The page opens with a picture: every flight at the minute it landed, on a ruler that balances at the
average. `minutes.py` counts those flights from the months the rebuild has just read:

- January to August of 2025 and of 2026: how many flights landed at each minute, early or late, with the
  project's own definitions (`data/aviation-reliability/metric-contract.json`);
- one airport's day, flight by flight: every flight due to leave Seattle on 11 November 2025.

It stops unless both years add up to `data/aviation-reliability/mart_month.csv`. Then it compares the counts
with the saved ones, `data/aviation-minutes/story.json`: exit code 0 when they are the same; 1 when they
differ, with the new counts and their SHA-256 in the log. `--write` saves them. The `flight-rebuild`
workflow runs it after the comparison. `test_minutes.py` checks the counting rules and the two queries on a
few synthetic flights.

## The monthly refresh

The page's figures are the 30 October 2026 snapshot. The `flight-refresh` workflow keeps the
project's own data current without touching them. `refresh.py` runs the project's steps from January
2025 to the latest month BTS publishes (download, ingestion, the dbt build with its data tests in a
temporary DuckDB database, the analysis, the Python tests, the incremental-load check and the Tableau
file), then checks three things:

- the dbt build: every model built and every data test passed, 9 and 92 as `validation-summary.json` records;
- the months: every one from January 2025 to the last month, none missing;
- the months the page uses, January 2025 to August 2026: row for row against
  `data/aviation-reliability/mart_month.csv`. A month BTS revised fails the run and is named, so
  nothing revised is saved unseen.

A run that passes is saved on the branch `flight-runs`. `latest/` holds the newest run's files: the
route-by-month file for Tableau, the monthly, airport and delay tables, the archive manifest and the
run's record. `runs/<YYYY-MM>/` keeps each saved run's record and monthly table. A run whose data
equal the saved run's saves nothing.

BTS posts each month on no fixed day: the Last-Modified dates of the 21 archives in use fall anywhere
from the 1st to the 30th of a month. So the workflow looks every Tuesday at 04:41 UTC and runs in full
only when BTS has a month that `flight-runs` does not hold yet. It also runs after merges that change
the refresh, the project or the workflow, and by hand from the Actions tab, where a last month can be
given. On pull requests it runs in full and saves nothing. Locally:

```sh
pip install -r pipelines/aviation-reliability/project/requirements.txt
python pipelines/aviation-reliability/refresh.py --latest               # the newest month BTS publishes
python pipelines/aviation-reliability/refresh.py --stage /tmp/flight    # run, check and stage the files
```

Exit codes: 0 passed; 1 a check failed; 2 a step failed, with its log in `project/evidence/`.

## Results

- Package check, 26 November 2026: Version 3 holds 125 files. 34 of 34 source files and 16 of 16 copies matched.
- Rebuild, 30 November 2026: 20 of 20 archives were the files recorded on 30 October 2026; 9 of 9
  models built and 92 of 92 data tests passed; 11,730,351 flights in 20 monthly files; and
  `mart_month.csv`, `delay_histogram.csv`, `independent-raw-totals.json` and `analysis-results.json`
  came out byte for byte the published files.
- Refresh, 1 December 2026, run locally on Python 3.13: 21 of 21 months, January 2025 to September
  2026; 9 of 9 models built and 92 of 92 data tests passed; the 20 months the page uses were unchanged
  since 30 October 2026. September 2026 adds 570,266 scheduled flights, from the archive BTS posted on
  19 November 2026.
