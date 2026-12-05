# aviation-reliability-refresh

The newest month that the Tableau dashboard shows beyond the page's 30 October 2026 snapshot, saved so
the figures recorded for it in `data/aviation-reliability/external.json` can be checked from `main`.

| File | What it holds |
| --- | --- |
| `mart_month-2026-09.csv` | The header and the September 2026 row of `latest/mart_month.csv` on the `flight-runs` branch, copied byte for byte |

## Source and licence

- **Source:** the `flight-refresh` workflow's output on the `flight-runs` branch of this repository,
  commit `73f7da3c36d07fde7b8fd68f4071744ed42a1214` (1 December 2026, "flight refresh: January 2025 to
  2026-09"), file `latest/mart_month.csv`, SHA-256 of the whole file
  `c6e1f921c432d1a7f6a01225efc9ad21963b7bb0c9d38b28d6c965f60e79a8ac`. Its first 20 rows match
  `data/aviation-reliability/mart_month.csv` exactly. Saved on 5 December 2026.
- **Licence:** public US federal flight records, as stated in `data/aviation-reliability/README.md`.

`scripts/aviation-page.test.mjs` recomputes the six dashboard figures for September 2026 from this row and
compares them with the record.
