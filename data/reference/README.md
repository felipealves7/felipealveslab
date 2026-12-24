# reference

The reference tables behind the Lab's shared dimensions (`pipelines/semantic-layer/models/shared/`):
Brazil's states, regions, cities and grid subsystems, and the currencies the Lab's data and costs come in.
Downloaded 24 Dec 2026 by `pipelines/semantic-layer/reference.py fetch`; `sources.json` records each
file's address, date, size and SHA-256. `reference.py build` writes the five tables from the saved
files with no network, and `test_shared_dimensions.py` checks that the tables here are exactly what
it writes.

## Tables

| File | One row per | Columns |
| --- | --- | --- |
| `states.csv` | federative unit: 26 states and the Federal District | `state` (two-letter code), `state_name`, `ibge_code`, `iso_3166_2`, `region` |
| `regions.csv` | IBGE region | `region`, `region_name` (English), `region_name_pt`, `ibge_code` |
| `cities.csv` | municipality: 5,571, the Federal District's Brasília included | `ibge_code`, `city`, `state` (from the code's first two digits) |
| `subsystems.csv` | ONS subsystem of the national grid | `subsystem_id`, `subsystem_name` (English), `name_pt` |
| `currencies.csv` | currency the Lab uses | `currency_code`, `numeric_code`, `currency_name`, `minor_units` |

`pipelines/semantic-layer/build_parquet.py` also writes each table but `cities.csv` as typed Parquet to `parquet/`,
with `parquet/manifest.json`; the shared dimensions in dbt read those copies.

The same two letters can mean three things: SE is Sergipe in `states.csv`, the Southeast region in
`regions.csv` and the Southeast/Centre-West subsystem in `subsystems.csv`. Each lives in its own
dimension with its own key, so no column mixes them.

## Sources

- **IBGE, Localidades API**, states (`raw/ibge-states.json`) and regions (`raw/ibge-regions.json`),
  https://servicodados.ibge.gov.br/api/v1/localidades/estados and
  https://servicodados.ibge.gov.br/api/v1/localidades/regioes, kept as downloaded. Licence: not verified.
- **IBGE, Localidades API**, municipalities, https://servicodados.ibge.gov.br/api/v1/localidades/municipios,
  reduced to each one's code and name (`raw/ibge-cities.json`); the hash of the whole file is recorded.
  Licence: not verified. Ask the Lab reads them to tell which state a city is in.
- **ISO 3166-2 codes**, from the Debian iso-codes project,
  https://salsa.debian.org/iso-codes-team/iso-codes (`data/iso_3166-2.json`). LGPL-2.1-or-later, as
  stated in the project's `REUSE.toml`. Reduced to Brazil's 27 entries (`raw/iso-3166-2-br.json`);
  the hash of the whole file is recorded.
- **ISO 4217 List One**, published by SIX, the ISO 4217 Maintenance Agency, free of charge,
  https://www.six-group.com/en/products-services/financial-information/market-reference-data/data-standards.html
  (`raw/iso-4217-list-one.xml`, published 17 Sep 2026, kept as downloaded). No licence is stated.
  Three codes are used: AED (the synthetic ledger), BRL (CCEE's prices) and USD (the Lab's run costs).
- **ONS subsystem names**: read from the hourly load files already in
  `data/power-lockdown/raw/ons/` (Creative Commons Attribution, see that folder's README). CCEE's
  price files name their submarkets the same way (`pipelines/ccee-pld/contract.mjs`).

The English names of the regions and subsystems are the ones the Lab's pages and the benchmark's
catalogue use.
