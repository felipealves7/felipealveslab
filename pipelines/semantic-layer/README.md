# semantic-layer

The Lab's governed metrics: one dbt project whose models carry the metric definitions, read by
[MetricFlow](https://github.com/dbt-labs/metricflow) (Apache 2.0 from version 0.209.0) on DuckDB.
Questions reach it as names (metrics, groupings, a month range, filters), never as SQL;
MetricFlow writes the SQL from the definitions and returns it with the rows.

## What is in it

- `models/ledger/`: the synthetic Ask the Ledger data as a fact table with its semantic model, and
  the six metrics of `pipelines/ask-the-ledger/semantic.mjs`. Revenue, cost of sales and operating
  expenses are simple metrics; gross profit, operating profit and gross margin are derived ones,
  summed first and combined after, at whatever grain a question asks for.
- `models/power_lockdown/`: Brazil's power load in the 2020 lockdowns, the layer's first joined
  model. ONS hourly load to daily load by subsystem; each comparable day against its two
  weekday-aligned reference days; OxCGRT stringency carried from 27 states to 4 subsystems through a
  weighted bridge; IBC-Br by month. Metrics: `load_mwh`, `load_change_pct` (summed first, divided
  after), `stringency`, `stringency_equal_weights`, `ibcbr`. Reads the January lab's tables as
  Parquet, declared as dbt sources in `power_lockdown_sources.yml` (below).
- `tests/`: five singular dbt tests: the bridge weights sum to one for every subsystem and day,
  every subsystem has a stringency value every day, no hour of load is counted twice between the
  hourly and daily tables, the bridge leaves no state out, and the daily load built here from the
  hours equals, day by day, the daily load the Node pipeline wrote.
- `build_docs.py`: runs dbt build and writes the dbt docs as one static page to
  `public/lab-docs/semantic-layer/index.html`, embedded on `/lab/brazil-lockdown-power-load`.
- `models/shared/`: the shared dimensions every lab joins to (below): the calendar, Brazil's states,
  IBGE regions and ONS subsystems, and the currencies. `reference.py` builds their tables in
  `data/reference/` from IBGE, ISO 3166-2, ISO 4217 List One and the ONS load files; the models read
  their Parquet copies (`reference_sources.yml`).
- `build_parquet.py`: writes the January lab's 13 tables as Parquet (below).
- `build_ledger.py`: writes the ledger to Parquet from `pipelines/ledger-api/schema.sql` and
  `seed.sql`, the same rows the live D1 table holds.
- `semantic_query.py`: queries by name in the same process. Unknown metrics, groupings and values
  are refused with the list of valid ones; each answer carries its definitions and its SQL.
- `export_cases.mjs`: every Ask the Ledger benchmark case with its expected answer, computed from
  raw account names by the suites' own code, as JSON.

## Run

```
pip install -r pipelines/semantic-layer/requirements.txt
python -m unittest discover -s pipelines/semantic-layer
cd pipelines/semantic-layer && DBT_PROFILES_DIR=. mf query --metrics gross_margin \
  --group-by ledger_line__company --start-time 2025-01-01 --end-time 2025-12-31
```

The tests build everything into `target/` (not committed), then check that:

- every January table is in Parquet, DuckDB reads each one, and each matches its source (below);
- the Parquet file holds exactly the 1,008 rows the generator makes;
- all 44 scoped cases (34 from legacy47, 10 from validation20) give the gold answer;
- a margin is computed from sums, not averaged from smaller margins;
- unknown names and values are refused, and answers carry their definitions and SQL.

dbt adds 81 data tests of its own: 22 on the shared dimensions, 10 on the ledger, 25 on the
lockdown and power-load models, 19 on the January lab's Parquet sources, and 5 singular tests in
`tests/`. The relationship tests tie every
fact to the shared dimensions: each fact's dates are in `dim_date`, each state is in `dim_state`, the
ledger's currency is in `dim_currency`. `test_power_lockdown.py` asks the power metrics through
MetricFlow and checks them against `data/power-lockdown/results.json`, which plain Node computes
from the same raw files. `test_shared_dimensions.py` checks the reference tables against their saved
sources and the benchmark's catalogue, and the calendar against Python's own, day by day.

## The January data as Parquet

Every table the January lab reads is kept in the repository as Parquet: the open, typed, compressed
format DuckDB, dbt, Python and the browser all read. `build_parquet.py` writes 13 tables, 1 MB in
all, next to the files they come from:

| Folder | Tables | From |
| --- | --- | --- |
| `data/power-lockdown/parquet/` | `ons_load_hourly` (140,256 hours), `ons_substations`, `ons_transformer_capacity`, `oxcgrt_stringency_states`, `bcb_ibcbr` | the downloads in `data/power-lockdown/raw/`, as fetched |
| `data/power-lockdown/parquet/` | `daily_load`, `bridge`, `calendar`, `ibcbr` | the tables `pipelines/power-lockdown/` writes |
| `data/reference/parquet/` | `states`, `regions`, `subsystems`, `currencies` | the shared dimensions' reference tables |

- **A copy changes no value.** Each column gets a declared type (a measure is a DOUBLE, a date a
  DATE or TIMESTAMP, a code stays text), an empty field becomes NULL, and rows are sorted by their
  key. A rebuild writes the same bytes.
- **Each table states its source and licence three times**, and a test holds them equal: in the
  file's own Parquet key-value metadata (so a copy taken alone still says where it came from), in
  `manifest.json` beside it (with rows, columns and the SHA-256 of each source file), and in the dbt
  source that reads it, which the embedded dbt docs show.
- **dbt reads the Parquet.** The models select from `{{ source(...) }}`; dbt-duckdb turns each
  source into `read_parquet(...)` on the path in `LAB_POWER_DATA` or `LAB_REFERENCE_DATA`. The
  Node pipeline and the lab page keep reading the CSV and JSON files.
- **Checked three ways.** `build_parquet.py --check` re-reads every source and compares rows both
  ways; `test_parquet.py` runs it, reads every table with DuckDB against the manifest, ties each raw
  copy to the hash in `data/power-lockdown/sources.json` and checks that no hourly value changed;
  and the singular test `load_daily_matches_the_pipeline` rebuilds daily load from the Parquet hours
  and finds every one of the Node pipeline's 5,840 days, to its rounding of 0.001 MWh.

```
python pipelines/semantic-layer/build_parquet.py          # after any source file changes
python pipelines/semantic-layer/build_parquet.py --check  # exit 1 if a copy is stale
```

## Shared dimensions and the star schema

One calendar and one geography serve every lab, so a question can cross labs and the benchmark's
catalogue speaks the same codes as the warehouse.

```mermaid
erDiagram
    dim_date ||--o{ fct_ledger : month_start
    dim_currency ||--o{ fct_ledger : currency_code
    dim_date ||--o{ fct_load_daily : date_day
    dim_date ||--o{ fct_load_vs_reference : date_day
    dim_date ||--o{ fct_stringency_subsystem_daily : date_day
    dim_date ||--o{ fct_activity_monthly : month_start
    dim_subsystem ||--o{ fct_load_daily : subsystem_id
    dim_subsystem ||--o{ fct_load_vs_reference : subsystem_id
    dim_subsystem ||--o{ fct_stringency_subsystem_daily : subsystem_id
    dim_subsystem ||--|{ bridge_state_subsystem : subsystem_id
    dim_state ||--|| bridge_state_subsystem : state
    dim_state ||--o{ stg_oxcgrt_stringency : state
    dim_region ||--|{ dim_state : region
```

| Table | One row is | Joins to |
| --- | --- | --- |
| `fct_ledger` | one company, account and month (synthetic) | `dim_date`, `dim_currency` |
| `stg_ons_load_hourly` | one subsystem and hour | `dim_subsystem` |
| `fct_load_daily` | one subsystem and day with all 24 hours | `dim_subsystem`, `dim_date` |
| `fct_load_vs_reference` | one subsystem and comparable day of 2020 or 2021 | `dim_subsystem`, `dim_date` |
| `stg_oxcgrt_stringency` | one state and day of 2020 or 2021 | `dim_state` |
| `fct_stringency_subsystem_daily` | one subsystem and day, weighted from its states | `dim_subsystem`, `dim_date` |
| `fct_activity_monthly` | one month, Brazil as a whole | `dim_date` |
| `bridge_state_subsystem` | one state, with its subsystem and weights | `dim_state`, `dim_subsystem` |

- **The bridge counts each state once.** Every one of the 27 states sits in exactly one subsystem
  (`unique` on the bridge, `bridge_covers_every_state`), and its weights sum to one in each subsystem
  on each day (`bridge_weights_sum_to_one`).
- **Load is never spread across the bridge.** ONS publishes it by subsystem, so it stays at that
  grain; only stringency moves, from states to subsystems. Brazil's interconnected grid (SIN) is the
  four subsystems summed, never a fifth row.
- **Regions and subsystems cut Brazil differently.** The Centre-West region is part of the
  Southeast/Centre-West subsystem, Maranhão (Northeast region) is on the North subsystem, and
  Rondônia and Acre (North region) are on the Southeast/Centre-West one. A regional figure such as
  BCB's IBCR meets a subsystem figure only through states.
- **Same letters, three keys.** SE is Sergipe in `dim_state`, the Southeast in `dim_region` and the
  Southeast/Centre-West in `dim_subsystem`; each dimension keeps its own key.
- **The calendar runs from 2000 to 2030**, ISO weeks from Monday, with the period codes statistics
  APIs take (2020-04, 2020-Q2, 2020-W15). `dim_power_calendar` extends it with the lockdown lab's
  holidays and reference days.

## Limits

- In MetricFlow the ledger is one table with no joins; its links to `dim_date` and `dim_currency`
  are checked by dbt's tests only. The power-load model joins load, calendar, bridge and
  stringency, but MetricFlow reads it at the day grain: hours are in `stg_ons_load_hourly` only.
- MetricFlow runs in Python. The live Ask the Ledger box keeps its own SQL path; this layer serves
  the benchmark in `pipelines/ask-benchmark` first.
- Versions are pinned in `requirements.txt` so CI and the benchmark run the same engine.
