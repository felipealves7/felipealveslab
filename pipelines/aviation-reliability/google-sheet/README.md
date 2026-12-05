# google-sheet

The Apps Script that feeds the Tableau Public dashboard "BTS Flight Reliability". It is bound to a Google
Sheet in my Google account, "felipealveslab flight data (synced daily)", and Tableau Public keeps the
workbook in sync with that sheet once a day.

`sync.gs` is a byte-for-byte copy of the script's only file, saved on 5 December 2026, SHA-256
`63cc48d7de34af41fedfef5df24aeb23b3ae084642b6669e3f0813a2dbbb2ff8`.

## What it does

- `syncFlightFiles()` copies two files from this repository into one tab each: the route-month file on the
  `flight-runs` branch into `route_month`, and `data/aviation-shutdown/tableau-daily.csv` into
  `shutdown_daily`. An `about` tab records each file's address, its data rows and the copy time in UTC.
- Columns that hold only numbers are written as numbers, columns of ISO dates as dates, and every other
  column as plain text, so airport codes such as JAN, DEC and ABR stay codes instead of turning into months.
- `setUp()` runs once: it replaces any earlier trigger with one daily run at about 05:00, then makes the
  first copy. The first copy, on 5 December 2026, wrote 123,556 route rows (January 2025 to September 2026)
  and 273 shutdown rows.
- `@OnlyCurrentDoc` keeps its access to the one sheet it is bound to. Its other permissions are to fetch
  the two files and to run on a timer.

`sync.test.mjs` runs the script against stand-ins for Google's services and checks those rules.
