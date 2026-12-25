"""Tests for minutes.py on a few synthetic flights: no network, and no database for the counting rules.

Run from the repository root: python -m unittest discover -s pipelines/aviation-reliability
"""

import csv
import importlib.util
import json
import sys
import tempfile
import unittest
from datetime import date
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))

import minutes as mt  # noqa: E402

# minute, cancelled, diverted, flights
ROWS = [(-70, False, False, 2), (-60, False, False, 1), (-1, False, False, 5), (0, False, False, 4), (14, False, False, 3),
        (15, False, False, 2), (179, False, False, 1), (180, False, False, 1), (900, False, False, 1),
        (None, True, False, 6), (None, False, True, 2), (None, False, False, 1)]


class CountingRules(unittest.TestCase):
    def test_every_flight_is_counted_once(self):
        y = mt.by_minute(ROWS)
        self.assertEqual(y["scheduled"], 29)
        self.assertEqual((y["landed"], y["cancelled"], y["diverted"], y["unclassified"]), (20, 6, 2, 1))
        self.assertEqual(sum(y["perMinute"]) + y["before"]["flights"] + y["after"]["flights"], y["landed"])

    def test_early_is_before_the_timetable_and_on_time_is_under_fifteen_minutes_late(self):
        y = mt.by_minute(ROWS)
        self.assertEqual(y["early"], 8)
        self.assertEqual(y["onTime"], 15)

    def test_each_minute_has_its_place_and_the_rest_is_kept_at_the_ends(self):
        y = mt.by_minute(ROWS)
        self.assertEqual(len(y["perMinute"]), 240)
        self.assertEqual((y["perMinute"][0], y["perMinute"][59], y["perMinute"][60], y["perMinute"][239]), (1, 5, 4, 1))
        self.assertEqual(y["before"], {"flights": 2, "sum": -140})
        self.assertEqual(y["after"], {"flights": 2, "sum": 1080})
        self.assertEqual((y["earliest"], y["latest"]), (-70, 900))
        total = sum((mt.FROM + i) * n for i, n in enumerate(y["perMinute"])) + y["before"]["sum"] + y["after"]["sum"]
        self.assertEqual(total, y["delaySum"])

    def test_a_day_keeps_its_order_and_a_cancelled_flight_has_no_minute(self):
        day = mt.one_day([(500, "Dallas/Fort Worth, TX", -12, False, False), (1305, "New York, NY", None, True, False),
                          (2355, "Anchorage, AK", 20, False, False), (2359, "Kona, HI", None, False, True)])
        self.assertEqual(day["flights"], [["05:00", "Dallas", -12], ["13:05", "New York", None], ["23:55", "Anchorage", 20], ["23:59", "Kona", None]])
        self.assertEqual((day["scheduled"], day["landed"], day["cancelled"], day["diverted"]), (4, 2, 1, 1))
        self.assertEqual((day["early"], day["onTime"], day["delaySum"]), (1, 1, 8))

    def test_a_count_that_does_not_match_the_monthly_table_is_named(self):
        totals = {2025: {"scheduled": 29, "cancelled": 7}}
        self.assertEqual(mt.differences({2025: mt.by_minute(ROWS)}, totals), ["2025 cancelled: counted 6, the monthly table has 7"])


class SavedCounts(unittest.TestCase):
    def test_the_saved_counts_add_up_to_the_monthly_table(self):
        saved = json.loads(mt.SAVED.read_text(encoding="utf-8"))
        self.assertEqual(mt.differences({int(y): v for y, v in saved["years"].items()}, mt.monthly()), [])
        for y in saved["years"].values():
            self.assertEqual(sum(y["perMinute"]) + y["before"]["flights"] + y["after"]["flights"], y["landed"])

    def test_the_saved_file_is_written_the_way_the_script_writes_it(self):
        text = mt.SAVED.read_text(encoding="utf-8")
        self.assertEqual(mt.as_text(json.loads(text)), text)


@unittest.skipUnless(importlib.util.find_spec("duckdb") and importlib.util.find_spec("pyarrow"), "needs the project's requirements")
class FromParquet(unittest.TestCase):
    """The two queries, on files with the columns and types the project's ingest writes."""

    def test_the_queries_count_by_the_rules(self):
        import pyarrow as pa
        import pyarrow.parquet as pq

        # year, month, date, origin, city, due, delay, cancelled, diverted
        flights = [(2025, 1, date(2025, 1, 5), "SEA", "Boise, ID", 700, -8.0, 0.0, 0.0), (2025, 8, date(2025, 8, 31), "ATL", "Miami, FL", 900, 200.0, 0.0, 0.0),
                   (2025, 8, date(2025, 8, 31), "ATL", "Miami, FL", 905, None, 1.0, 0.0), (2025, 11, date(2025, 11, 11), "SEA", "Denver, CO", 1300, -14.0, 0.0, 0.0),
                   (2025, 11, date(2025, 11, 11), "SEA", "Chicago, IL", 600, None, 1.0, 0.0), (2025, 11, date(2025, 11, 11), "PDX", "Chicago, IL", 600, 3.0, 0.0, 0.0),
                   (2026, 2, date(2026, 2, 1), "SEA", "Boise, ID", 700, 15.0, 0.0, 0.0)]
        months = [(y, m) for y, last in ((2025, 12), (2026, 8)) for m in range(1, last + 1)]
        with tempfile.TemporaryDirectory() as tmp:
            for y, m in months:
                rows = [f for f in flights if f[:2] == (y, m)]
                cols = dict(zip(["Year", "Month", "FlightDate", "Origin", "DestCityName", "CRSDepTime", "ArrDelay", "Cancelled", "Diverted"], zip(*rows))) if rows else {}
                number, text = pa.float64(), pa.large_string()
                types = dict(Year=number, Month=number, FlightDate=pa.date32(), Origin=text, DestCityName=text, CRSDepTime=number, ArrDelay=number,
                             Cancelled=number, Diverted=number, Reporting_Airline=text, Flight_Number_Reporting_Airline=number)
                cols.setdefault("Reporting_Airline", ["AS"] * len(rows))
                cols.setdefault("Flight_Number_Reporting_Airline", list(range(len(rows))))
                table = pa.table({k: pa.array(list(cols.get(k, [])), type=t) for k, t in types.items()})
                pq.write_table(table, Path(tmp) / f"flights_{y}-{m:02d}.parquet")
            table = Path(tmp) / "mart_month.csv"
            with table.open("w", newline="", encoding="utf-8") as f:
                w = csv.writer(f)
                w.writerow(["year", "month", "scheduled", "cancelled", "diverted", "unclassified", "observed_arrivals", "on_time", "arrival_delay_sum"])
                w.writerows([[2025, 1, 1, 0, 0, 0, 1, 1, "-8.0"], [2025, 8, 2, 1, 0, 0, 1, 0, "200.0"], [2025, 11, 9, 9, 9, 9, 9, 9, "9.0"], [2026, 2, 1, 0, 0, 0, 1, 0, "15.0"]])
            kept, mt.monthly = mt.monthly, lambda: kept(table)
            try:
                story = mt.count(Path(tmp))
            finally:
                mt.monthly = kept
        self.assertEqual(story["years"]["2025"]["scheduled"], 3, "January to August, not November")
        self.assertEqual(story["years"]["2025"]["after"], {"flights": 1, "sum": 200})
        self.assertEqual((story["years"]["2026"]["landed"], story["years"]["2026"]["onTime"]), (1, 0))
        self.assertEqual(story["day"]["flights"], [["06:00", "Chicago", None], ["13:00", "Denver", -14]], "one airport, one day, in the order they were due")


if __name__ == "__main__":
    unittest.main()
