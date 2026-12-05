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
  after), `stringency`, `stringency_equal_weights`, `ibcbr`. Reads the files in
  `data/power-lockdown/` that `pipelines/power-lockdown/` writes.
- `tests/`: four singular dbt tests: the bridge weights sum to one for every subsystem and day,
  every subsystem has a stringency value every day, no hour of load is counted twice between the
  hourly and daily tables, and the bridge leaves no state out.
- `build_docs.py`: runs dbt build and writes the dbt docs as one static page to
  `public/lab-docs/semantic-layer/index.html`, embedded on `/lab/brazil-lockdown-power-load`.
- `models/shared/`: the shared dimensions every lab joins to (below): the calendar, Brazil's states,
  IBGE regions and ONS subsystems, and the currencies. `reference.py` builds their tables in
  `data/reference/` from IBGE, ISO 3166-2, ISO 4217 List One and the ONS load files.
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

- the Parquet file holds exactly the 1,008 rows the generator makes;
- all 44 scoped cases (34 from legacy47, 10 from validation20) give the gold answer;
- a margin is computed from sums, not averaged from smaller margins;
- unknown names and values are refused, and answers carry their definitions and SQL.

dbt adds 61 data tests of its own: 22 on the shared dimensions, 10 on the ledger, 25 on the
lockdown and power-load models, and 4 singular tests in `tests/`. The relationship tests tie every
fact to the shared dimensions: each fact's dates are in `dim_date`, each state is in `dim_state`, the
ledger's currency is in `dim_currency`. `test_power_lockdown.py` asks the power metrics through
MetricFlow and checks them against `data/power-lockdown/results.json`, which plain Node computes
from the same raw files. `test_shared_dimensions.py` checks the reference tables against their saved
sources and the benchmark's catalogue, and the calendar against Python's own, day by day.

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
