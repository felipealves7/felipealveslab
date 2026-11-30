# aviation-reliability

The flight-reliability project behind `/lab/aviation-reliability`, and the two checks that tie it to
the saved files the page reads, in `data/aviation-reliability/`:

- `project/`: the project's code, byte for byte the public package's (see `project/README.md`).
- `fetch_package.py`: downloads the public package from Kaggle and checks it against the saved files.
- `compare_rebuild.py`: checks a rebuild of the project, from the original BTS archives, against them.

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
runs on pull requests and merges that change the project, the comparison or the workflow, and by hand
from the Actions tab or the GitHub app. Locally:

```sh
pip install -r pipelines/aviation-reliability/project/requirements.txt
python pipelines/aviation-reliability/project/scripts/reproduce.py --download --skip-notebook
python pipelines/aviation-reliability/compare_rebuild.py
```

## Results

- Package check, 26 November 2026: Version 3 holds 125 files. 34 of 34 source files and 16 of 16 copies matched.
- Rebuild, 30 November 2026: 20 of 20 archives were the files recorded on 30 October 2026; 9 of 9
  models built and 92 of 92 data tests passed; 11,730,351 flights in 20 monthly files; and
  `mart_month.csv`, `delay_histogram.csv`, `independent-raw-totals.json` and `analysis-results.json`
  came out byte for byte the published files.
