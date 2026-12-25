# power-by-hour

What Brazil used, what the sun made and what wind and solar farms were told not to make, hour by hour, for
`/lab/brazil-power-lunch-and-dinner`. Real public data, not synthetic. Every series stops on 14 November 2026,
the last day of CCEE's price files.

## Sources

- **ONS, Balanço de Energia nos Subsistemas** (hourly energy balance by subsystem), yearly files 2021 to 2026,
  https://dados.ons.org.br/dataset/balanco-energia-subsistema.
- **ONS, Dados de Restrição de Operação por Constrained-off de Usinas Eólicas** and **de Usinas Fotovoltaicas**
  (power that wind and solar farms were told not to make, each farm every half hour), monthly files January to
  November 2026, https://dados.ons.org.br/dataset/restricao_coff_eolica_usi and
  https://dados.ons.org.br/dataset/restricao_coff_fotovoltaica.
- **CCEE, PLD_HORARIO** (the hourly price), kept in [`data/ccee-pld-horario/`](../ccee-pld-horario/README.md)
  with its own source, licence and columns.

ONS files come from its public bucket `ons-aws-prod-opendata`, with no account. Licence: Creative Commons
Attribution, as named on each dataset page. Attribution: Operador Nacional do Sistema Elétrico (ONS).
Retrieved 24 December 2026. The 28 raw files (about 730 MB) are not committed; `sources.json` records the
address, size, date and SHA-256 of each one. ONS revises published values after its consistency checks, so a
later download can differ. A fixed snapshot: nothing refreshes it on a schedule.

## Files

- `hours.csv`: one row per hour from 1 January 2021 (51,456 rows), the four subsystems added up.
  `date` (YYYY-MM-DD), `hour` (0 to 23, as ONS writes it: its dictionary names no time zone, and the sun peaks
  between 11:00 and 13:00, as it does in Brasília time), `use_mw` (load, `val_carga`) and `sun_mw` (solar
  generation, `val_gersolar`), both in average MW over the hour. Panels on roofs enter ONS's solar figure on
  29 April 2023; before that it holds the big solar farms only.
- `thrown-away-2026.csv`: one row per hour of 2026 (7,632 rows). `wind_mw` and `sun_mw`: ONS's final verified
  estimate of what the farms could have made and did not (`val_geracaonaorealizadaapuradafinal`), all farms
  added up, average MW over the hour.
- `sources.json`: the files read, and the megawatt-hours thrown away by the reason ONS gives: `ENE` (more
  power than the country could use), `CNF` and `REL` (limits in the grid).
- `results.json`: every figure on the page.
- `story.json`: what the page's picture draws: each Tuesday's hourly price in whole R$/MWh and the sun's share
  of the power used, and the two days the story follows, in GW.

## Rebuild

```
node pipelines/power-by-hour/fetch.mjs     # needs network; about 730 MB, read and not kept
node pipelines/power-by-hour/analyse.mjs   # no network
```
