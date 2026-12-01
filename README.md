# flight-runs

The flight project, refreshed when BTS publishes a new month: written by
`.github/workflows/flight-refresh.yml` on `main`. Only runs that passed every check are saved.

- `latest/`: the newest run, January 2025 to its last month. `aviation-reliability-route-month.csv`
  is the route-by-month file for Tableau; `mart_month.csv`, `mart_airport_month.csv` and
  `delay_histogram.csv` are the project's tables; `source-manifest.json` records each BTS
  archive (URL, bytes, SHA-256, retrieval time); `refresh.json` records the run and its checks.
- `runs/<YYYY-MM>/`: each saved run's `refresh.json` and monthly table, by its last month.

Source: US Bureau of Transportation Statistics, Reporting Carrier On-Time Performance
(1987-present), https://transtats.bts.gov/PREZIP/. Public US federal flight records; licence and
provenance in `data/aviation-reliability/README.md` on `main`. Code and method:
`pipelines/aviation-reliability/`. The Lab page's own figures stay the 30 October 2026 snapshot.
