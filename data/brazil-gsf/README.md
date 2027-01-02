# brazil-gsf

The guarantee of Brazil's pooled dams, what they delivered of it (the GSF), where the water went and what the power was
worth, month by month, for `/lab/brazil-gsf`. Real public data, not synthetic. Downloaded 1 January 2027; 2026 runs to
November. A fixed snapshot: nothing refreshes it on a schedule.

## Sources

- **ONS** (Brazil's grid operator), open data, https://dados.ons.org.br, Creative Commons Attribution, as named on each
  dataset page: hourly energy balance by subsystem (`ons_month.csv`), daily stored energy by subsystem
  (`ons_storage.csv`), hourly spilled energy that could have been generated, by plant (`ons_spill_hour.csv`), weekly
  average operating cost (`ons_cost_week.csv`), and hourly generation by plant for 2021, kept as each large dam's average
  for the year (`ons_dam_2021.csv`). Also the water's daily level above and below each dam in 2021, as the year's average
  for the 16 dams in a row on the Grande and the Paraná (`ons_river_2021.csv`), with the register of reservoirs to say
  which river a dam is on. The raw files are not committed: `pipelines/brazil-gsf/extract.py` cuts them down to
  these tables.
- **Ministry of Mines and Energy**, monthly bulletins on the electric system, 2019 to November 2023 (`pool_month.csv`,
  the address of each bulletin in its `source` column). Published figures, quoted with attribution.
- **CCEE** (the market's clearing house): the monthly table of the sharing pool (`MRE_MENSAL`,
  https://dadosabertos.ccee.org.br, Creative Commons Attribution) for the guarantee from December 2023
  (`pool_month.csv`), InfoMercado bulletins for seven months of delivered power (`clearing_house_month.csv`), and the
  hourly price, kept in [`data/ccee-pld-horario/`](../ccee-pld-horario/README.md).
- **EPE** (the state's energy planner): the 2017 review of each dam's guarantee, table 15, for the 32 single dams above
  250 MW (`dam_guarantee.csv`, with the name as printed, the page and the address). Its values were in force in 2021. Two
  lines of the table are left out: Itaipu, whose figure covers the whole plant, shared with Paraguay, and the Paulo Afonso
  complex, one figure for several dams.
- **Yearly figures used only as checks or for years before 2019**: `published_year.csv` (the pool's yearly GSF) and
  `published_price_year.csv` (average price), each row with its source.
- **The price's floor and ceiling by year**: `price_limits.csv`, each row with its source. The 2015 and 2017 floors and the
  2019 ceiling could not be confirmed and are empty; the model then leaves the week's cost as it is.

## Files written by the pipeline

- `story.json`: what the page's picture draws. `results.json`: every figure quoted on the page.
- Both come from `pipelines/brazil-gsf/model.py`, which reads the tested dbt tables.

Units: average megawatts (`_mw`), megawatt-months (`_mwmonth`), R$ per megawatt-hour (`_brl`), R$ million for a dam with a
guarantee of 100 MW (`_million`), and % of the guarantee in the years of `story.json` and `results.json`.

## Corrections

The ministry's table for February 2023 divides the month's energy by 31 days. `clearing_house_month.csv` holds the
clearing house's own figure for that month, and the model uses it. A dbt test that compares the pool with the grid's own
generation found it.
