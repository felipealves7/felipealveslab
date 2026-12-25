# aviation-minutes

The counts behind the picture on `/lab/aviation-reliability`: how many US flights landed at each minute,
early or late, in January to August of 2025 and of 2026, and one airport's day, flight by flight. Written by
`pipelines/aviation-reliability/minutes.py`; the site only reads them.

## Source and licence

- **Source:** US Bureau of Transportation Statistics, Reporting Carrier On-Time Performance (1987-present):
  the same twenty monthly archives, January 2025 to August 2026, as `data/aviation-reliability/`, whose
  `source-manifest.json` has each one's address, size and SHA-256.
- **Licence:** public US federal flight records. The Data.gov record
  https://catalog.data.gov/dataset/bts-flight-data (publisher: Bureau of Transportation Statistics) gives
  https://www.usa.gov/government-works as its licence. No Creative Commons licence is claimed.
- **Counted:** 25 December 2026, by the `flight-rebuild` workflow, from archives whose SHA-256 are the ones recorded
  on 30 October 2026. A fixed snapshot; no update cadence. BTS can revise past months.
- **Synthetic:** no.
- **Personal data:** none. The rows are flights, with no passenger, crew or aircraft in them.

## `story.json`

`years` has one record for 2025 and one for 2026, January to August of each:

| Key | What it is |
| --- | --- |
| `scheduled` | Flights on the timetable, reported to BTS |
| `cancelled`, `diverted` | Flights that were cancelled, and flights that landed somewhere else |
| `unclassified` | Neither cancelled nor diverted, but with no arrival delay |
| `landed` | The rest: flights with an arrival delay |
| `early`, `onTime` | Landed before the timetable, and landed less than 15 minutes late, early ones included |
| `delaySum` | All the arrival delays added up, in minutes, early ones counted as minus |
| `earliest`, `latest` | The smallest and the largest arrival delay, in minutes |
| `perMinute` | Flights landed at each minute, from `from` (60 minutes early) to 179 minutes late |
| `before`, `after` | Flights that landed earlier than that, and 180 minutes late or more, with their minutes added up |

`day` is 11 November 2025 in Seattle: the same totals for the flights due to leave Seattle-Tacoma that day,
and `flights`, one row each in the order they were due out: the time due (local), the city they were going to,
and the arrival delay in minutes, or `null` for a flight that never landed there.

## Checks

- `minutes.py` stops unless the eight months of each year add up to `data/aviation-reliability/mart_month.csv`,
  count by count and minute by minute.
- The `flight-rebuild` workflow counts again from the BTS archives and fails if one number differs from this file.
- `scripts/aviation-page.test.mjs` and `scripts/story-pages.test.mjs` hold the page's words and its picture to it.
