"""The January lab's metrics, each asked through MetricFlow and set against an independent calculation.

The independent side shares no code with the dbt models: plain Python reads the raw downloads (ONS's
hourly CSV files, Banco Central do Brasil's JSON and OxCGRT's CSV) and the lab's calendar and bridge,
and computes every figure with its own loops. Where a figure was also computed elsewhere, it is held
to that too: by the Node pipeline (data/power-lockdown/results.json) or by the benchmark's keys
(pipelines/ask-benchmark/questions.yaml, computed in DuckDB SQL from ONS's daily files, a second
publication of the same load). Every metric of the January models must appear in CHECKS below, and
the test CHECKS names must ask MetricFlow for it.

Run from the repository root: python -m unittest discover -s pipelines/semantic-layer
"""

import calendar
import csv
import datetime as dt
import json
import math
import sys
import unittest
from collections import defaultdict
from pathlib import Path

import yaml

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[1]
DATA = REPO / "data" / "power-lockdown"
sys.path.insert(0, str(HERE))

from semantic_query import SemanticLayer  # noqa: E402

SUBSYSTEMS = ("N", "NE", "S", "SE")
NAMES = {"N": "North", "NE": "Northeast", "S": "South", "SE": "Southeast/Centre-West"}
RESULTS = json.loads((DATA / "results.json").read_text(encoding="utf-8"))
KEYS = {q["id"]: q for q in yaml.safe_load((REPO / "pipelines" / "ask-benchmark" / "questions.yaml").read_text(encoding="utf-8"))["questions"]}

# Every metric of the January models, and the test that checks it against an independent calculation.
CHECKS = {
    "load_mwh": "test_load_totals_and_days",
    "load_days": "test_load_totals_and_days",
    "average_load_mwmed": "test_average_load",
    "compared_load_mwh": "test_change_on_comparable_days",
    "reference_load_mwh": "test_change_on_comparable_days",
    "load_change_pct": "test_change_on_comparable_days",
    "compared_hour_load_mwh": "test_change_by_hour",
    "reference_hour_load_mwh": "test_change_by_hour",
    "hourly_load_change_pct": "test_change_by_hour",
    "load_change_calendar_pct": "test_change_by_calendar_period",
    "load_yoy_pct": "test_change_year_on_year",
    "ibcbr": "test_activity",
    "ibcbr_sa": "test_activity",
    "activity_change_pct": "test_activity",
    "activity_yoy_pct": "test_activity",
    "load_vs_activity_gap_pp": "test_gaps_between_load_and_activity",
    "load_vs_activity_gap_yoy_pp": "test_gaps_between_load_and_activity",
    "stringency": "test_stringency_by_subsystem",
    "stringency_equal_weights": "test_stringency_by_subsystem",
    "state_stringency": "test_stringency_by_state",
}


def close(a: float, b: float, tol: float = 1e-9) -> bool:
    return math.isclose(a, b, rel_tol=tol, abs_tol=tol)


def months(year: int) -> list[str]:
    return [f"{year}-{m:02d}" for m in range(1, 13)]


def quarter_of(month: str) -> str:
    return f"{month[:4]}-Q{(int(month[5:7]) - 1) // 3 + 1}"


def label(value, grain: str) -> str:
    """MetricFlow's period start as the Lab's period code."""
    if grain == "hour":
        return value.strftime("%Y-%m-%d %H")
    if grain == "day":
        return value.strftime("%Y-%m-%d")
    if grain == "week":
        y, w, _ = value.isocalendar()
        return f"{y}-W{w:02d}"
    if grain == "month":
        return value.strftime("%Y-%m")
    if grain == "quarter":
        return f"{value.year}-Q{(value.month - 1) // 3 + 1}"
    return str(value.year)


class Independent:
    """The January figures from the raw files, in plain Python."""

    def __init__(self) -> None:
        self.hour: dict[tuple[str, str, int], float] = {}  # (subsystem, day, hour) -> MWh
        for year in (2018, 2019, 2020, 2021):
            with open(DATA / "raw" / "ons" / f"CURVA_CARGA_{year}.csv", encoding="utf-8") as f:
                for r in csv.DictReader(f, delimiter=";"):
                    if r["val_cargaenergiahomwmed"]:
                        t = r["din_instante"]
                        self.hour[(r["id_subsistema"], t[:10], int(t[11:13]))] = float(r["val_cargaenergiahomwmed"])
        hours_of = defaultdict(list)
        for (s, d, h), v in self.hour.items():
            hours_of[(s, d)].append(v)
        # A full day: all 24 hours, none zero (the rule of analyse.mjs).
        self.day = {k: sum(v) for k, v in hours_of.items() if len(v) == 24 and min(v) > 0}
        with open(DATA / "calendar.csv", encoding="utf-8") as f:
            self.cal = {r["date"]: r for r in csv.DictReader(f)}
        self.ibcbr = {code: self._sgs(code) for code in (24363, 24364)}
        with open(DATA / "bridge.csv", encoding="utf-8") as f:
            self.bridge = {r["state"]: r for r in csv.DictReader(f)}
        self.stringency: dict[tuple[str, str], float] = {}  # (state, day) -> index
        with open(DATA / "raw" / "oxcgrt" / "brazil-states-2020-2021.csv", encoding="utf-8") as f:
            for r in csv.DictReader(f):
                if r["StringencyIndex_Average"]:
                    d = r["Date"]
                    self.stringency[(r["RegionCode"][3:], f"{d[:4]}-{d[4:6]}-{d[6:]}")] = float(r["StringencyIndex_Average"])

    @staticmethod
    def _sgs(code: int) -> dict[str, float]:
        rows = json.loads((DATA / "raw" / "bcb" / f"ibcbr-{code}.json").read_text(encoding="utf-8"))
        return {f"{r['data'][6:]}-{r['data'][3:5]}": float(r["valor"]) for r in rows}

    def areas(self, area: str | None) -> tuple[str, ...]:
        return SUBSYSTEMS if area is None else (area,)

    # Totals over calendar periods -------------------------------------------------------------
    def total(self, period: str, area: str | None) -> float:
        """MWh over the full days of a period (YYYY, YYYY-MM or YYYY-Qn), the area's subsystems summed."""
        return sum(v for (s, d), v in self.day.items() if s in self.areas(area) and self.within(d, period))

    def days(self, period: str, area: str | None) -> int:
        return len({d for (s, d) in self.day if s in self.areas(area) and self.within(d, period)})

    def average(self, period: str, area: str | None) -> float:
        """MWh per full day over a period: the daily average, which compares across periods of unequal length."""
        return self.total(period, area) / self.days(period, area)

    @staticmethod
    def within(day: str, period: str) -> bool:
        if "-Q" in period:
            return day[:4] == period[:4] and quarter_of(day[:7]) == period
        return day.startswith(period)

    @staticmethod
    def earlier(period: str, years: int) -> str:
        return f"{int(period[:4]) - years}{period[4:]}"

    # Comparisons with the weekday-aligned reference days ---------------------------------------
    def comparison(self, keep, area: str | None) -> tuple[float, float]:
        """Summed load and summed reference load over the comparable days kept by keep(day)."""
        num = den = 0.0
        for day, c in self.cal.items():
            if day < "2020-01-01" or c["comparable"] != "1" or not keep(day):
                continue
            for s in self.areas(area):
                ref = [self.day.get((s, c["ref_a"])), self.day.get((s, c["ref_b"]))]
                if (s, day) in self.day and None not in ref:
                    num += self.day[(s, day)]
                    den += sum(ref) / 2
        return num, den

    def hourly_comparison(self, area: str | None, start: str, end: str) -> dict[tuple[str, int], tuple[float, float]]:
        out = {}
        for day, c in self.cal.items():
            if not start <= day <= end or c["comparable"] != "1":
                continue
            for h in range(24):
                num = den = 0.0
                seen = False
                for s in self.areas(area):
                    if (s, day) in self.day and (s, c["ref_a"]) in self.day and (s, c["ref_b"]) in self.day:
                        num += self.hour[(s, day, h)]
                        den += (self.hour[(s, c["ref_a"], h)] + self.hour[(s, c["ref_b"], h)]) / 2
                        seen = True
                if seen:
                    out[(day, h)] = (num, den)
        return out

    # Activity --------------------------------------------------------------------------------
    def activity(self, period: str, code: int = 24363) -> float:
        values = [v for m, v in self.ibcbr[code].items() if self.within(m + "-01", period)]
        return sum(values) / len(values)

    # Stringency ------------------------------------------------------------------------------
    def subsystem_stringency(self, subsystem: str | None, month: str, weight: str) -> float:
        """The mean of a subsystem's daily weighted stringency over a month (or of all subsystem-days)."""
        values = []
        for s in self.areas(subsystem):
            states = [st for st, b in self.bridge.items() if b["subsystem"] == s]
            for d in sorted({d for (_, d) in self.stringency if d.startswith(month)}):
                pairs = [(float(self.bridge[st][weight]), self.stringency[(st, d)]) for st in states if (st, d) in self.stringency]
                values.append(sum(w * x for w, x in pairs) / sum(w for w, _ in pairs))
        return sum(values) / len(values)


class JanuaryMetricsTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.engine = SemanticLayer.open(rebuild=True)._engine
        cls.raw = Independent()

    def setUp(self):
        self.asked: set[str] = set()

    def tearDown(self):
        # A passing test must have asked MetricFlow for every metric CHECKS gives it.
        if getattr(getattr(self, "_outcome", None), "success", True):
            mine = {m for m, test in CHECKS.items() if test == self._testMethodName}
            self.assertEqual(sorted(mine - self.asked), [], f"{self._testMethodName} never asks for these")

    def ask(self, metrics, group_by=(), start=None, end=None, days=None):
        """MetricFlow's answer as rows. days=(first, last) filters by whole days, the way to bound
        hourly metrics at any grain (see test_hourly_metrics_are_bounded_by_whole_days)."""
        from metricflow.engine.metricflow_engine import MetricFlowQueryRequest  # noqa: PLC0415

        self.asked.update(metrics)

        request = MetricFlowQueryRequest.create(
            metric_names=list(metrics), group_by_names=list(group_by),
            time_constraint_start=dt.datetime.fromisoformat(start) if start else None,
            time_constraint_end=dt.datetime.fromisoformat(end) if end else None,
            where_constraints=[f"{{{{ TimeDimension('metric_time', 'day') }}}} between '{days[0]}' and '{days[1]}'"] if days else None,
            order_by_names=list(group_by) or None,
        )
        table = self.engine.query(mf_request=request).result_df
        rows = [[table.get_cell_value(r, c) for c in range(table.column_count)] for r in range(table.row_count)]
        return [[float(v) if v is not None and not isinstance(v, (str, dt.date)) else v for v in row] for row in rows]

    def by_period(self, metrics, grain, start, end, area=None):
        """{period code: [values]} for Brazil, or {period code: [values]} for one subsystem."""
        group = [f"metric_time__{grain}"] + (["subsystem__subsystem_name"] if area else [])
        out = {}
        for row in self.ask(metrics, group, start, end):
            if area and row[1] != NAMES[area]:
                continue
            out[label(row[0], grain)] = row[2:] if area else row[1:]
        return out

    # The list -------------------------------------------------------------------------------------
    def test_every_january_metric_has_an_independent_check(self):
        defined = set()
        folder = HERE / "models" / "power_lockdown"
        for path in folder.glob("*.yml"):
            doc = yaml.safe_load(path.read_text(encoding="utf-8")) or {}
            defined |= {m["name"] for m in doc.get("metrics", [])}
            for model in doc.get("models", []):
                defined |= {m["name"] for m in model.get("metrics", [])}
        self.assertEqual(sorted(defined), sorted(CHECKS))
        for test in set(CHECKS.values()):
            self.assertTrue(callable(getattr(self, test, None)), test)
        # tearDown then holds each of those tests to asking MetricFlow for the metrics listed here.

    # Load ------------------------------------------------------------------------------------------
    def test_load_totals_and_days(self):
        # Every month of 2018 to 2021, each subsystem and Brazil: 240 totals and 240 day counts.
        checked = 0
        for area in (None, *SUBSYSTEMS):
            got = self.by_period(["load_mwh", "load_days"], "month", "2018-01-01", "2021-12-31", area)
            self.assertEqual(len(got), 48)
            for month, (mwh, days) in got.items():
                self.assertTrue(close(mwh, self.raw.total(month, area)), (area, month))
                self.assertEqual(days, self.raw.days(month, area), (area, month))
                checked += 1
        self.assertEqual(checked, 240)
        # The day the clocks went forward in 2018 has 23 hours, so it is not a full day anywhere.
        self.assertEqual(self.by_period(["load_days"], "month", "2018-11-01", "2018-11-30")["2018-11"], [29])

    def test_average_load(self):
        # Every day of April 2020 for Brazil and each subsystem: the day's hours averaged.
        for area in (None, *SUBSYSTEMS):
            got = self.by_period(["average_load_mwmed"], "day", "2020-04-01", "2020-04-30", area)
            self.assertEqual(len(got), 30)
            for day, (mwmed,) in got.items():
                self.assertTrue(close(mwmed, self.raw.total(day, area) / 24), (area, day))
        # The benchmark's keys, from ONS's daily file: 15 April 2020 in the Southeast/Centre-West and the South.
        day = self.ask(["average_load_mwmed"], ["metric_time__day", "subsystem__subsystem_name"], "2020-04-15", "2020-04-15")
        got = {name: v for _, name, v in day}
        self.assertAlmostEqual(got["Southeast/Centre-West"], KEYS["P05"]["answer"]["value"], places=5)
        self.assertAlmostEqual(got["South"], KEYS["P06"]["answer"]["value"], places=5)
        # A month for Brazil: its energy over 24 hours times its full days.
        [[_, april]] = self.ask(["average_load_mwmed"], ["metric_time__month"], "2020-04-01", "2020-04-30")
        self.assertTrue(close(april, self.raw.total("2020-04", None) / (24 * 30)))

    def test_change_on_comparable_days(self):
        # Every ISO week and month of 2020 and 2021, for Brazil and each subsystem.
        for grain, code in (("week", lambda d: "%d-W%02d" % dt.date.fromisoformat(d).isocalendar()[:2]), ("month", lambda d: d[:7])):
            for area in (None, *SUBSYSTEMS):
                got = self.by_period(["compared_load_mwh", "reference_load_mwh", "load_change_pct"], grain, "2020-01-01", "2021-12-31", area)
                checked = 0
                for period, (num, den, pct) in got.items():
                    want_num, want_den = self.raw.comparison(lambda d, p=period: code(d) == p, area)
                    if not want_den:
                        self.assertIsNone(pct, "a period with no comparable day has no change")
                        continue
                    self.assertTrue(close(num, want_num) and close(den, want_den), (grain, area, period))
                    self.assertAlmostEqual(pct, 100 * (want_num / want_den - 1), places=9)
                    checked += 1
                self.assertGreaterEqual(checked, 100 if grain == "week" else 24, (grain, area))
        # The lockdown window for Brazil, as the Node pipeline computed it.
        window = RESULTS["levels"]["BR"]["window"]
        [[pct]] = self.ask(["load_change_pct"], [], window["from"], window["to"])
        self.assertAlmostEqual(round(pct, 2), window["fall_pct"], places=9)

    def test_change_by_hour(self):
        # All 2,064 comparable hours of the lockdown window, for Brazil and each subsystem.
        window = RESULTS["windows"]["shock"]
        for area, key in ((None, "BR"), *((s, s) for s in SUBSYSTEMS)):
            got = self.by_period(["compared_hour_load_mwh", "reference_hour_load_mwh", "hourly_load_change_pct"],
                                 "hour", window["from"], window["to"] + " 23:00", area)
            want = self.raw.hourly_comparison(area, window["from"], window["to"])
            self.assertEqual(len(got), len(want))
            self.assertEqual(len(got), RESULTS["levels"][key]["hour"]["of"])
            for (day, h), (num, den) in want.items():
                g = got[f"{day} {h:02d}"]
                self.assertTrue(close(g[0], num) and close(g[1], den), (area, day, h))
                self.assertAlmostEqual(g[2], 100 * (num / den - 1), places=9)
            # The deepest hour is the one the Node pipeline found.
            worst = min(got, key=lambda k: got[k][2])
            node = RESULTS["levels"][key]["hour"]
            self.assertEqual(worst, f"{node['date']} {node['hour']:02d}", key)
            self.assertAlmostEqual(round(got[worst][2], 2), node["fall_pct"], places=9)
        # Over a day's 24 hours, the hourly change is the day's change.
        [[day_pct]] = self.ask(["load_change_pct"], [], "2020-04-09", "2020-04-09")
        [[hour_pct]] = self.ask(["hourly_load_change_pct"], [], days=("2020-04-09", "2020-04-09"))
        self.assertAlmostEqual(day_pct, hour_pct, places=9)

    def test_hourly_metrics_are_bounded_by_whole_days(self):
        # MetricFlow writes a time constraint at the grain asked for: by month, it ends at midnight of
        # the last day, so an hourly metric would lose that day's other 23 hours. Filtered by whole days,
        # the hourly comparison adds up to the daily one at every grain, here every month of 2020 and 2021.
        hours = self.ask(["compared_hour_load_mwh", "reference_hour_load_mwh"], ["metric_time__month"], days=("2020-01-01", "2021-12-31"))
        days = self.ask(["compared_load_mwh", "reference_load_mwh"], ["metric_time__month"], "2020-01-01", "2021-12-31")
        self.assertEqual(len(hours), 24)
        for h, d in zip(hours, days):
            self.assertEqual(h[0], d[0])
            self.assertTrue(close(h[1], d[1]) and close(h[2], d[2]), h[0])
        [[_, cut, _]] = self.ask(["compared_hour_load_mwh", "reference_hour_load_mwh"], ["metric_time__month"], "2020-04-01", "2020-04-30")
        self.assertLess(cut, hours[3][1], "a plain time constraint by month cuts the last day short")

    def test_change_by_calendar_period(self):
        # Every month, quarter and year of 2020 and 2021: the average of full days against the mean of
        # the same period's averages in the two years before.
        def want(period, area):
            base = (self.raw.average(self.raw.earlier(period, 1), area) + self.raw.average(self.raw.earlier(period, 2), area)) / 2
            return 100 * (self.raw.average(period, area) / base - 1)
        for grain, count in (("month", 24), ("quarter", 8), ("year", 2)):
            for area in (None, *SUBSYSTEMS):
                got = self.by_period(["load_change_calendar_pct"], grain, "2020-01-01", "2021-12-31", area)
                self.assertEqual(len(got), count)
                for period, (pct,) in got.items():
                    self.assertAlmostEqual(pct, want(period, area), places=9, msg=(grain, area, period))
        brazil = self.by_period(["load_change_calendar_pct"], "month", "2020-01-01", "2021-12-31")
        # February 2020 has a 29th day: compared as totals, it alone would read as about 3.6 points of growth.
        totals = 100 * (self.raw.total("2020-02", None) / ((self.raw.total("2019-02", None) + self.raw.total("2018-02", None)) / 2) - 1)
        self.assertGreater(totals - brazil["2020-02"][0], 3)
        # The README's example of 2021's base, April 2019 and 2020.
        self.assertEqual(round(brazil["2021-04"][0], 2), 10.68)
        # The page's figures, from the Node pipeline: the deepest month and the quarter, each area.
        for key, area in (("BR", None), *((s, s) for s in SUBSYSTEMS)):
            node = RESULTS["levels"][key]
            month = self.by_period(["load_change_calendar_pct"], "month", "2020-03-01", "2020-06-30", area)
            deepest = min(month, key=lambda m: month[m][0])
            self.assertEqual((deepest, round(month[deepest][0], 2)), (node["month"]["month"], node["month"]["fall_pct"]))
            quarter = self.by_period(["load_change_calendar_pct"], "quarter", "2020-04-01", "2020-06-30", area)
            self.assertEqual(round(quarter["2020-Q2"][0], 2), node["quarter"]["fall_pct"])

    def test_change_year_on_year(self):
        # Every month, quarter and year of 2019 to 2021: the average of full days against a year earlier.
        def want(period, area):
            return 100 * (self.raw.average(period, area) / self.raw.average(self.raw.earlier(period, 1), area) - 1)
        for grain, count in (("month", 36), ("quarter", 12), ("year", 3)):
            for area in (None, *SUBSYSTEMS):
                got = self.by_period(["load_yoy_pct"], grain, "2019-01-01", "2021-12-31", area)
                self.assertEqual(len(got), count)
                for period, (pct,) in got.items():
                    self.assertAlmostEqual(pct, want(period, area), places=9, msg=(grain, area, period))

    def test_activity(self):
        # Every month, quarter and year: the index, seasonally adjusted or not, and its two changes.
        for grain, count in (("month", 60), ("quarter", 20), ("year", 5)):
            got = self.by_period(["ibcbr", "ibcbr_sa", "activity_change_pct", "activity_yoy_pct"], grain, "2017-01-01", "2021-12-31")
            self.assertEqual(len(got), count)
            for period, (nsa, sa, change, yoy) in got.items():
                self.assertTrue(close(nsa, self.raw.activity(period)) and close(sa, self.raw.activity(period, 24364)), period)
                year = int(period[:4])
                if year >= 2018:
                    self.assertAlmostEqual(yoy, 100 * (nsa / self.raw.activity(self.raw.earlier(period, 1)) - 1), places=9)
                else:
                    self.assertIsNone(yoy, "no index a year before 2017")
                if year >= 2019:
                    base = (self.raw.activity(self.raw.earlier(period, 1)) + self.raw.activity(self.raw.earlier(period, 2))) / 2
                    self.assertAlmostEqual(change, 100 * (nsa / base - 1), places=9)
        # The Node pipeline's figures: March to June 2020, the second quarter, and the adjusted fall.
        node = RESULTS["activity"]
        month = self.by_period(["activity_change_pct", "ibcbr_sa"], "month", "2020-02-01", "2020-06-30")
        for m in node["months"]:
            self.assertEqual(round(month[m["month"]][0], 2), m["fall_pct"])
        quarter = self.by_period(["activity_change_pct"], "quarter", "2020-04-01", "2020-06-30")
        self.assertEqual(round(quarter["2020-Q2"][0], 2), node["quarter"]["fall_pct"])
        self.assertEqual(round(100 * (month["2020-04"][1] / month["2020-02"][1] - 1), 2), node["sa_feb_to_apr_pct"])

    def test_gaps_between_load_and_activity(self):
        # Every month of 2020 and 2021: each gap is its two changes, worked out independently.
        got = self.by_period(["load_vs_activity_gap_pp", "load_vs_activity_gap_yoy_pp"], "month", "2020-01-01", "2021-12-31")
        self.assertEqual(len(got), 24)
        for month, (gap, gap_yoy) in got.items():
            one, two = self.raw.earlier(month, 1), self.raw.earlier(month, 2)
            load = 100 * (self.raw.average(month, None) / ((self.raw.average(one, None) + self.raw.average(two, None)) / 2) - 1)
            activity = 100 * (self.raw.activity(month) / ((self.raw.activity(one) + self.raw.activity(two)) / 2) - 1)
            self.assertAlmostEqual(gap, load - activity, places=9)
            load_yoy = 100 * (self.raw.average(month, None) / self.raw.average(one, None) - 1)
            self.assertAlmostEqual(gap_yoy, load_yoy - 100 * (self.raw.activity(month) / self.raw.activity(one) - 1), places=9)
        # The benchmark's R01 key: April 2020 against April 2019, from ONS's daily file and BCB's API.
        self.assertAlmostEqual(got["2020-04"][1], KEYS["R01"]["answer"]["value"], places=5)

    # Stringency ------------------------------------------------------------------------------------
    def test_stringency_by_subsystem(self):
        # Every month of 2020 and 2021, each subsystem and all four, under both weightings.
        for area in (None, *SUBSYSTEMS):
            got = self.by_period(["stringency", "stringency_equal_weights"], "month", "2020-01-01", "2021-12-31", area)
            self.assertEqual(len(got), 24)
            for month, (capacity, equal) in got.items():
                self.assertAlmostEqual(capacity, self.raw.subsystem_stringency(area, month, "w_capacity"), places=6)
                self.assertAlmostEqual(equal, self.raw.subsystem_stringency(area, month, "w_equal"), places=6)

    def test_stringency_by_state(self):
        # Every state and month of 2020 and 2021: the mean of its days.
        rows = self.ask(["state_stringency"], ["metric_time__month", "state"], "2020-01-01", "2021-12-31")
        self.assertEqual(len(rows), 27 * 24)
        for start, state, value in rows:
            days = [v for (s, d), v in self.raw.stringency.items() if s == state and d.startswith(start.strftime("%Y-%m"))]
            self.assertAlmostEqual(value, sum(days) / len(days), places=9, msg=(state, start))
        # The benchmark's keys for 15 April 2020, and the Node pipeline's mildest and strictest state in April.
        day = {name: v for _, name, v in self.ask(["state_stringency"], ["metric_time__day", "state__state_name"], "2020-04-15", "2020-04-15")}
        self.assertAlmostEqual(day["São Paulo"], KEYS["P07"]["answer"]["value"], places=9)
        self.assertAlmostEqual(day["Rio de Janeiro"], KEYS["P08"]["answer"]["value"], places=9)
        april = {state: round(v, 1) for _, state, v in self.ask(["state_stringency"], ["metric_time__month", "state"], "2020-04-01", "2020-04-30")}
        node = RESULTS["dose"]["april_states"]
        self.assertEqual(min(april, key=april.get), node["mildest"]["state"])
        self.assertEqual(april[node["mildest"]["state"]], node["mildest"]["stringency"])
        self.assertEqual(max(april, key=april.get), node["strictest"]["state"])
        self.assertEqual(april[node["strictest"]["state"]], node["strictest"]["stringency"])


if __name__ == "__main__":
    unittest.main()
