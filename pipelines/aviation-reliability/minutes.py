"""Counts the flights the picture on /lab/aviation-reliability is drawn from, by the minute they landed.

Run it after the project's own reproduction, which downloads the 20 monthly BTS archives and keeps the
flights of each month in project/data/selected/:

    python pipelines/aviation-reliability/project/scripts/reproduce.py --download --skip-notebook
    python pipelines/aviation-reliability/minutes.py            # count, and compare with the saved file
    python pipelines/aviation-reliability/minutes.py --write    # count, and save

It counts two things into data/aviation-minutes/story.json:
- January to August of 2025 and of 2026: how many flights landed at each minute, early or late;
- one airport's day, flight by flight: every flight due to leave Seattle on 11 November 2025.

The rules are the project's own (data/aviation-reliability/metric-contract.json): a flight landed if it was
neither cancelled nor diverted and has an arrival delay, early is a negative delay, and on time is less than
15 minutes late. The eight months must add up to data/aviation-reliability/mart_month.csv, count by count.

Exit codes: 0 the counts are the saved ones; 1 they differ, and the log says what was counted.
"""

from __future__ import annotations

import argparse
import csv
import hashlib
import json
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
SELECTED = REPO / "pipelines/aviation-reliability/project/data/selected"
MONTHLY = REPO / "data/aviation-reliability/mart_month.csv"
SAVED = REPO / "data/aviation-minutes/story.json"

YEARS = (2025, 2026)
LAST_MONTH = 8
AIRPORT, CITY, DATE = "SEA", "Seattle", "2025-11-11"
# The picture's ruler: a count for each minute from an hour early to three hours late, and one at each end.
FROM, TO = -60, 180
ON_TIME = 15

OUTCOMES = """
select cast(Year as integer), cast(ArrDelay as integer), Cancelled = 1, Diverted = 1, count(*)
from read_parquet(?)
where Year in (2025, 2026) and Month <= 8
group by all order by all
"""
FLIGHTS = """
select cast(CRSDepTime as integer), DestCityName, cast(ArrDelay as integer), Cancelled = 1, Diverted = 1
from read_parquet(?)
where Origin = ? and FlightDate = cast(? as date)
order by CRSDepTime, Reporting_Airline, Flight_Number_Reporting_Airline
"""


def by_minute(rows) -> dict:
    """One year from its rows of (minute, cancelled, diverted, flights): the totals, and a count for each minute."""
    year = dict(scheduled=0, cancelled=0, diverted=0, unclassified=0, landed=0, early=0, onTime=0, delaySum=0)
    minutes: dict[int, int] = {}
    for minute, cancelled, diverted, flights in rows:
        year["scheduled"] += flights
        if cancelled:
            year["cancelled"] += flights
        elif diverted:
            year["diverted"] += flights
        elif minute is None:
            year["unclassified"] += flights
        else:
            minutes[minute] = minutes.get(minute, 0) + flights
            year["landed"] += flights
            year["early"] += flights if minute < 0 else 0
            year["onTime"] += flights if minute < ON_TIME else 0
            year["delaySum"] += minute * flights

    def end(inside) -> dict:
        kept = {m: n for m, n in minutes.items() if inside(m)}
        return {"flights": sum(kept.values()), "sum": sum(m * n for m, n in kept.items())}

    return {**year, "earliest": min(minutes), "latest": max(minutes), "from": FROM,
            "perMinute": [minutes.get(m, 0) for m in range(FROM, TO)],
            "before": end(lambda m: m < FROM), "after": end(lambda m: m >= TO)}


def city(name: str) -> str:
    """The first city of a BTS name: "Dallas/Fort Worth, TX" is Dallas."""
    return name.split(",")[0].split("/")[0].strip()


def one_day(rows) -> dict:
    """An airport's day from its rows of (due out as hhmm, city, minute, cancelled, diverted), in the order they were due."""
    flights = [[f"{due // 100:02d}:{due % 100:02d}", city(to), None if cancelled or diverted else minute] for due, to, minute, cancelled, diverted in rows]
    landed = [m for _, _, m in flights if m is not None]
    return {"date": DATE, "airport": AIRPORT, "city": CITY, "scheduled": len(rows), "landed": len(landed),
            "cancelled": sum(1 for r in rows if r[3]), "diverted": sum(1 for r in rows if r[4] and not r[3]),
            "early": sum(1 for m in landed if m < 0), "onTime": sum(1 for m in landed if m < ON_TIME),
            "delaySum": sum(landed), "flights": flights}


def monthly(path: Path = MONTHLY) -> dict[int, dict]:
    """The project's own totals for the same months, by year, under this file's names."""
    names = dict(scheduled="scheduled", cancelled="cancelled", diverted="diverted", unclassified="unclassified",
                 landed="observed_arrivals", onTime="on_time", delaySum="arrival_delay_sum")
    out = {y: dict.fromkeys(names, 0) for y in YEARS}
    with path.open(encoding="utf-8", newline="") as f:
        for r in csv.DictReader(f):
            if int(r["month"]) <= LAST_MONTH and int(r["year"]) in out:
                for mine, theirs in names.items():
                    out[int(r["year"])][mine] += int(float(r[theirs]))
    return out


def differences(years: dict[int, dict], totals: dict[int, dict]) -> list[str]:
    return [f"{y} {k}: counted {years[y][k]:,}, the monthly table has {n:,}" for y in totals for k, n in totals[y].items() if years[y][k] != n]


def count(selected: Path) -> dict:
    import duckdb  # the project's own engine; the tests of the counting rules run without it

    files = [str(p) for p in sorted(selected.glob("flights_*.parquet"))]
    if len(files) != 20:
        raise SystemExit(f"{selected} holds {len(files)} of the 20 months; run the project's reproduction first")
    con = duckdb.connect()
    rows = con.execute(OUTCOMES, [files]).fetchall()
    years = {y: by_minute([r[1:] for r in rows if r[0] == y]) for y in YEARS}
    if wrong := differences(years, monthly()):
        raise SystemExit("The counts do not add up to data/aviation-reliability/mart_month.csv:\n" + "\n".join(wrong))
    day = one_day(con.execute(FLIGHTS, [files, AIRPORT, DATE]).fetchall())
    return {"source": "US Bureau of Transportation Statistics, Reporting Carrier On-Time Performance (1987-present)",
            "months": "January to August", "years": {str(y): v for y, v in years.items()}, "day": day}


def as_text(story: dict) -> str:
    return json.dumps(story, ensure_ascii=False, separators=(",", ":")) + "\n"


def main() -> int:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--selected", type=Path, default=SELECTED, help="the folder of the project's monthly Parquet files")
    p.add_argument("--write", action="store_true", help="save the counts")
    a = p.parse_args()
    text = as_text(count(a.selected))
    if a.write:
        SAVED.parent.mkdir(parents=True, exist_ok=True)
        SAVED.write_text(text, encoding="utf-8")
    if SAVED.is_file() and SAVED.read_text(encoding="utf-8") == text:
        print(f"{len(text):,} characters, SHA-256 {hashlib.sha256(text.encode()).hexdigest()}: the saved counts.")
        return 0
    # In a log the counts are cut into lines, so that they can be read back and checked against the hash.
    print(f"The counts are not the saved ones. SHA-256 {hashlib.sha256(text.encode()).hexdigest()}")
    for i in range(0, len(text), 2000):
        print(f"story.json[{i:06d}] {text[i:i + 2000].rstrip()}")
    return 1


if __name__ == "__main__":
    sys.exit(main())
