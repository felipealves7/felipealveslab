# Flight reliability: the project

The code behind [`/lab/aviation-reliability`](https://felipealveslab.com/lab/aviation-reliability):
US Bureau of Transportation Statistics on-time records, January 2025 to August 2026, downloaded,
ingested, modelled and tested in dbt on DuckDB, then analysed in Python.

Every file here except this README and `.gitignore` is the published package's file, byte for byte:
Version 3 of the Kaggle dataset
[`felipealves7/aviation-reliability-bts-foundation-v1`](https://www.kaggle.com/datasets/felipealves7/aviation-reliability-bts-foundation-v1),
with one change: `scripts/export_analyze.py` checks and reports as many months as the run
downloaded, where Version 3 expects 20, so `../refresh.py` can add each new month.
`../test_project_copy.py` holds them to that: the 34 source files against
`data/aviation-reliability/source-code-checksums.json` or, for the changed file, its new SHA-256 in
`CHANGED_SINCE_V3`, and the requirements, the dbt configuration and the three documents against the
SHA-256 read from Version 3.

## What is here

- `scripts/`: download (`download.py`), ingestion (`ingest.py`), the dbt wrapper (`dbt_run.py`), the
  analysis (`export_analyze.py`, `analysis_core.py`), the incremental-load check
  (`test_incremental.py`), the notebook and reports, packaging, and `reproduce.py`, which runs them
  in order.
- `dbt/`: 9 models (raw, staging, the flight fact table, five marts and the airport dimension) and
  92 data tests, on DuckDB.
- `tests/`: 8 Python tests of the analysis and of the compiled SQL at its edge cases.
- `tableau/prepare_upload.py`: the file the Tableau dashboard reads.
- `methodology.md`, `data-sources.md` and `limitations.md`: the definitions, the provenance and
  rights, and what the data cannot show.

## Rebuild it

The `flight-rebuild` workflow runs the whole project in GitHub Actions and compares the result with
the published files in `data/aviation-reliability/`. To run it locally, with Python 3.12:

```sh
pip install -r pipelines/aviation-reliability/project/requirements.txt
python pipelines/aviation-reliability/project/scripts/reproduce.py --download --skip-notebook
python pipelines/aviation-reliability/compare_rebuild.py
```

`reproduce.py --download` fetches the 20 monthly archives from https://transtats.bts.gov/PREZIP/
(about 600 MB), ingests every row and builds and tests the dbt project in a temporary database.
Everything it writes (`data/`, `evidence/`, `dbt/target/` and the rest) stays out of git.
