"""The shared dimensions: the reference tables come from their saved sources, every lab and the
benchmark's catalogue use the same codes, the bridge assigns each state once, and the calendar's
weeks and periods agree with Python's own calendar on every day from 2000 to 2030.

dbt's data tests (run by the build) check the joins inside the warehouse: every fact's dates are in
dim_date, every state in the bridge and in OxCGRT's data is in dim_state, every state's region is
in dim_region, the ledger's currency is in dim_currency, and the bridge leaves no state out.
Run from the repository root: python -m unittest discover -s pipelines/semantic-layer
"""

import csv
import datetime as dt
import hashlib
import json
import os
import re
import shutil
import sys
import tempfile
import unittest
from pathlib import Path

import yaml

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[1]
DATA = REPO / "data" / "reference"
sys.path.insert(0, str(HERE))

import reference  # noqa: E402


def read_csv(path: Path) -> list[dict]:
    with path.open(encoding="utf-8", newline="") as fh:
        return list(csv.DictReader(fh))


class ReferenceTablesTest(unittest.TestCase):
    """No network: everything here reads files in the repository."""

    def test_the_tables_on_disk_are_exactly_what_reference_builds_from_the_saved_sources(self):
        for name, rows in reference.build_tables().items():
            on_disk = (DATA / f"{name}.csv").read_text(encoding="utf-8")
            self.assertEqual(on_disk, reference.to_csv(rows), f"{name}.csv: run reference.py build")

    def test_every_saved_source_matches_its_recorded_size_and_hash(self):
        records = json.loads((DATA / "sources.json").read_text(encoding="utf-8"))
        self.assertEqual({r["file"] for r in records}, {f"raw/{name}" for name in reference.SOURCES})
        for r in records:
            data = (DATA / r["file"]).read_bytes()
            self.assertEqual(len(data), r["bytes"], r["file"])
            self.assertEqual(hashlib.sha256(data).hexdigest(), r["sha256"], r["file"])
            self.assertIn("licence", r)

    def test_27_states_in_5_regions_with_their_iso_codes(self):
        states, regions = read_csv(DATA / "states.csv"), read_csv(DATA / "regions.csv")
        self.assertEqual(len(states), 27)
        self.assertEqual([r["region"] for r in regions], ["N", "NE", "SE", "S", "CO"])
        for s in states:
            self.assertEqual(s["iso_3166_2"], f"BR-{s['state']}")
            self.assertIn(s["region"], {r["region"] for r in regions}, s["state"])
        by_region = {}
        for s in states:
            by_region[s["region"]] = by_region.get(s["region"], 0) + 1
        self.assertEqual(by_region, {"N": 7, "NE": 9, "SE": 4, "S": 3, "CO": 4})
        sp = next(s for s in states if s["state"] == "SP")
        self.assertEqual((sp["state_name"], sp["ibge_code"]), ("São Paulo", "35"))

    def test_the_benchmark_catalogue_speaks_the_same_codes(self):
        catalogue = {s["id"]: s for s in yaml.safe_load((REPO / "pipelines" / "ask-benchmark" / "catalogue.yaml").read_text(encoding="utf-8"))["series"]}
        states = {s["state"]: s["state_name"] for s in read_csv(DATA / "states.csv")}
        regions = {r["region"]: r["region_name"] for r in read_csv(DATA / "regions.csv")}
        subsystems = {s["subsystem_id"] for s in read_csv(DATA / "subsystems.csv")}
        for sid in ("oxcgrt_stringency_br_states", "oxcgrt_containment_health_br_states",
                    "oxcgrt_workplace_closing_br_states", "oxcgrt_stay_at_home_br_states"):
            self.assertEqual(catalogue[sid]["areas"], states, sid)
        # EPE's state sheets add Brazil (BR), the 27 states summed, which is not a member of the dimension.
        for sid in ("epe_consumption_states", "epe_residential_consumption_states",
                    "epe_commercial_consumption_states", "epe_industrial_consumption_states"):
            self.assertEqual({k: v for k, v in catalogue[sid]["areas"].items() if k != "BR"}, states, sid)
        # BCB publishes the IBCR for 13 of the 27 states, under the same codes and names.
        for sid in ("bcb_ibcr_states", "bcb_ibcr_states_sa"):
            self.assertEqual(len(catalogue[sid]["areas"]), 13)
            self.assertEqual(catalogue[sid]["areas"], {k: states[k] for k in catalogue[sid]["areas"]}, sid)
        self.assertEqual(catalogue["bcb_ibcr_regions"]["areas"], regions)
        self.assertEqual(set(catalogue["bcb_ibcr_regions"]["codes"]), set(regions))
        # The grid's total is the four subsystems summed, not a member of the dimension.
        for sid in ("ons_load_daily", "ons_load_hourly"):
            self.assertEqual(set(catalogue[sid]["areas"]) - {"SIN"}, subsystems, sid)

    def test_the_bridge_puts_every_state_in_exactly_one_subsystem(self):
        bridge = read_csv(REPO / "data" / "power-lockdown" / "bridge.csv")
        states = [b["state"] for b in bridge]
        self.assertEqual(sorted(states), sorted(s["state"] for s in read_csv(DATA / "states.csv")))
        self.assertEqual(len(states), len(set(states)), "a state in two subsystems would be counted twice")
        subsystems = {s["subsystem_id"] for s in read_csv(DATA / "subsystems.csv")}
        self.assertLessEqual({b["subsystem"] for b in bridge}, subsystems)

    def test_ccee_names_its_submarkets_the_way_ons_names_its_subsystems(self):
        contract = (REPO / "pipelines" / "ccee-pld" / "contract.mjs").read_text(encoding="utf-8")
        submarkets = json.loads(re.search(r"export const SUBMARKETS = (\[.*?\]);", contract).group(1).replace("'", '"'))
        self.assertEqual(sorted(submarkets), sorted(s["name_pt"] for s in read_csv(DATA / "subsystems.csv")))

    def test_currencies_are_the_iso_4217_entries(self):
        rows = {r["currency_code"]: r for r in read_csv(DATA / "currencies.csv")}
        self.assertEqual(list(rows), ["AED", "BRL", "USD"])
        self.assertEqual((rows["AED"]["numeric_code"], rows["AED"]["currency_name"]), ("784", "UAE Dirham"))
        self.assertEqual((rows["BRL"]["numeric_code"], rows["USD"]["numeric_code"]), ("986", "840"))


class SharedCalendarTest(unittest.TestCase):
    """The calendar as dbt builds it, checked day by day against Python's datetime."""

    @classmethod
    def setUpClass(cls):
        import duckdb  # noqa: PLC0415

        import semantic_query  # noqa: PLC0415

        semantic_query.build()  # dbt build: every model and data test, or it raises
        # Read a copy, so this test never shares the warehouse file with another connection.
        cls.tmp = tempfile.TemporaryDirectory()
        source = Path(os.environ["LAB_DUCKDB_PATH"])
        for path in source.parent.glob(source.name + "*"):
            shutil.copy(path, Path(cls.tmp.name) / path.name)
        cls.db = duckdb.connect(str(Path(cls.tmp.name) / source.name), read_only=True)

    @classmethod
    def tearDownClass(cls):
        cls.db.close()
        cls.tmp.cleanup()

    def test_every_day_from_2000_to_2030_once(self):
        [(first, last, days)] = self.db.sql("select min(date_day), max(date_day), count(*) from dim_date").fetchall()
        self.assertEqual((first, last), (dt.date(2000, 1, 1), dt.date(2030, 12, 31)))
        self.assertEqual(days, (last - first).days + 1)

    def test_weeks_and_period_codes_agree_with_python_on_every_day(self):
        rows = self.db.sql(
            "select date_day, iso_weekday, week_start, iso_year, iso_week, iso_week_code, month_start, "
            "month_code, quarter_start, quarter_code, calendar_year, calendar_quarter from dim_date order by 1"
        ).fetchall()
        for day, weekday, week_start, iso_year, iso_week, week_code, month_start, month_code, quarter_start, quarter_code, year, quarter in rows:
            y, w, d = day.isocalendar()
            q = (day.month - 1) // 3 + 1
            expected = (
                d, day - dt.timedelta(days=d - 1), y, w, f"{y}-W{w:02d}", day.replace(day=1), f"{day:%Y-%m}",
                dt.date(day.year, 3 * q - 2, 1), f"{day.year}-Q{q}", day.year, q,
            )
            self.assertEqual(
                (weekday, week_start, iso_year, iso_week, week_code, month_start, month_code, quarter_start, quarter_code, year, quarter),
                expected,
                day.isoformat(),
            )

    def test_the_new_year_weeks_fall_in_the_iso_year(self):
        codes = dict(self.db.sql(
            "select strftime(date_day, '%Y-%m-%d'), iso_week_code from dim_date "
            "where date_day in ('2019-12-30', '2020-12-31', '2021-01-01', '2021-01-04')"
        ).fetchall())
        self.assertEqual(codes, {"2019-12-30": "2020-W01", "2020-12-31": "2020-W53", "2021-01-01": "2020-W53", "2021-01-04": "2021-W01"})

    def test_regions_and_subsystems_cut_brazil_differently(self):
        # Only states connect the two: a region-level fact meets a subsystem-level one through them.
        pairs = dict(((r, s), n) for r, s, n in self.db.sql(
            "select d.region, b.subsystem_id, count(*) from dim_state as d "
            "join bridge_state_subsystem as b using (state) group by all"
        ).fetchall())
        self.assertEqual(sum(pairs.values()), 27)
        self.assertEqual(pairs[("CO", "SE")], 4)  # the Centre-West is part of the Southeast/Centre-West subsystem
        self.assertEqual(pairs[("NE", "N")], 1)  # Maranhão: Northeast region, North subsystem
        self.assertEqual(pairs[("N", "SE")], 2)  # Rondônia and Acre: North region, Southeast/Centre-West subsystem


if __name__ == "__main__":
    unittest.main()
