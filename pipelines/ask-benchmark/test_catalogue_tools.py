"""Tests for setup D's catalogue tools (catalogue.py and the Toolbox), on made-up provider files.

No call leaves CI: a stand-in serves each provider's URL. Run from the repository root:
python -m unittest discover -s pipelines/ask-benchmark
"""

import datetime as dt
import hashlib
import io
import json
import os
import sys
import tempfile
import unittest
import urllib.error
from pathlib import Path
from types import SimpleNamespace as NS
from unittest import mock

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
sys.path.insert(0, str(HERE.parent / "semantic-layer"))

import catalogue  # noqa: E402
import run  # noqa: E402
from setups import CATALOGUE_RULES, TOOL_RULES, make_setups  # noqa: E402
from tools import LIST_CHARS, Toolbox  # noqa: E402

TODAY = dt.date(2026, 12, 1)
ENTRIES = catalogue.switched_on(catalogue.load())
BY_ID = {e["id"]: e for e in ENTRIES}


def bcb(values: dict) -> bytes:
    return json.dumps([{"data": f"01/{m[5:]}/{m[:4]}", "valor": str(v)} for m, v in values.items()]).encode()


def ons(rows: list[tuple]) -> bytes:
    lines = ["id_subsistema;nom_subsistema;din_instante;val_cargaenergiamwmed"]
    lines += [f"{a};name;{d};{v}" for a, d, v in rows]
    return ("\n".join(lines) + "\n").encode()


def ons_hourly(rows: list[tuple]) -> bytes:
    lines = ["id_subsistema;nom_subsistema;din_instante;val_cargaenergiahomwmed"]
    lines += [f"{a};name;{t};{v}" for a, t, v in rows]
    return ("\n".join(lines) + "\n").encode()


def days(year: int, month: int, n: int) -> list[str]:
    return [f"{year}-{month:02d}-{d:02d}" for d in range(1, n + 1)]


def hours(day: str, skip: tuple = ()) -> list[str]:
    return [f"{day} {h:02d}:00:00" for h in range(24) if h not in skip]


def epe_workbook(sheets: dict[str, dict[str, list]]) -> bytes:
    """A workbook laid out like EPE's: title rows, then the years row ("2021*" preliminary) above the
    months row, then one row per area, a note row and empty columns at the right."""
    from openpyxl import Workbook

    book = Workbook()
    book.remove(book.active)
    months = ["JAN", "FEV", "MAR", "ABR", "MAI", "JUN", "JUL", "AGO", "SET", "OUT", "NOV", "DEZ"]
    for name, rows in sheets.items():
        ws = book.create_sheet(name)
        ws.append(["Empresa de Pesquisa Energética - EPE"])
        ws.append(["Consumo de energia elétrica na rede (MWh)"])
        ws.append(["Sistema SIMPLES"])
        ws.append([None])
        ws.append([None] + ["2020"] * 12 + ["2021*"] * 12 + ["", ""])
        ws.append([""] + months + months + ["", ""])
        for label, values in rows.items():
            ws.append([label] + values + [""] * (24 - len(values)) + ["", ""])
        ws.append(["Nota: atualização defasada para não antecipar informações de distribuidoras."])
    out = io.BytesIO()
    book.save(out)
    return out.getvalue()


IBCBR = {f"2020-{m:02d}": 100 + m for m in range(1, 7)}  # January to June 2020: 101 to 106
REGIONS = {"NE": {f"2020-{m:02d}": 90 + m for m in range(1, 7)}, "SE": {f"2020-{m:02d}": 110 + m for m in range(1, 7)}}
ONS_2020 = ([("NE", d, 10.0) for d in days(2020, 1, 31)] + [("NE", d, 12.0) for d in days(2020, 2, 28)]  # 29 Feb missing
            + [("SE", d, 40.0) for d in days(2020, 1, 31)] + [("SE", d, 44.0) for d in days(2020, 2, 29)])
ONS_2021 = [("NE", d, 11.0) for d in days(2021, 1, 31)] + [("SE", d, 41.0) for d in days(2021, 1, 31)]
OXCGRT = (b"CountryName,CountryCode,RegionName,RegionCode,CityName,CityCode,Jurisdiction,Date,"
          b"C2M_Workplace.closing,C6M_Stay.at.home.requirements,StringencyIndex_Average,ContainmentHealthIndex_Average\n"
          b"Brazil,BRA,Sao Paulo,BR_SP,,,STATE_TOTAL,20200401,3,1,80.0,70.5\n"
          b"Brazil,BRA,Sao Paulo,BR_SP,,,STATE_TOTAL,20200402,3,2,70.0,66.5\n"
          b"Brazil,BRA,Sao Paulo,BR_SP,Sao Paulo,BR_3550308,CITY_TOTAL,20200401,0,3,99.0,99.0\n"
          b"Brazil,BRA,Amazonas,BR_AM,,,STATE_TOTAL,20200401,2,1,60.0,55.0\n"
          b"Brazil,BRA,Amazonas,BR_AM,,,STATE_TOTAL,20200402,2,1,,\n"
          b"Brazil,BRA,,,,,NAT_TOTAL,20200401,3,1,75.0,70.0\n"
          b"Argentina,ARG,,,,,NAT_TOTAL,20200401,3,3,90.0,85.0\n")
# Two subsystems over 1 and 2 April 2020; the Northeast misses its 05:00 on the 2nd. Each hour's value is
# its hour of the day plus 100 (North) or 200 (Northeast), so a day's mean is 111.5 or 211.5.
ONS_HOURLY_2020 = ([("N", t, 100.0 + int(t[11:13])) for d in ("2020-04-01", "2020-04-02") for t in hours(d)]
                   + [("NE", t, 200.0 + int(t[11:13])) for t in hours("2020-04-01") + hours("2020-04-02", skip=(5,))])
# Monthly MWh, January 2020 to March 2021 (the 2021 months preliminary): all classes and homes.
EPE = {
    "CONSUMO POR UF": {"TOTAL POR UF": [300.0] * 12 + [330.0, 320.0, 310.0], "Acre": [100.0] * 12 + [110.0] * 3,
                       "Sao Paulo": [200.0] * 12 + [220.0, 210.0, 200.0]},
    "CONSUMO RESIDENCIAL POR UF": {**{label: [1.0] * 12 for label in BY_ID["epe_consumption_states"]["labels"].values()},
                                   "TOTAL POR UF": [30.0] * 12, "Acre": [10.0] * 12, "Sao Paulo": [20.0] * 12},
}


def url_bcb(code: int) -> str:
    return f"https://api.bcb.gov.br/dados/serie/bcdata.sgs.{code}/dados?formato=json&dataInicial=01/01/2000&dataFinal=01/12/2026"


class FakeWeb:
    """Serves the made-up files by URL and counts each request; anything else is a 404."""

    def __init__(self):
        codes = BY_ID["bcb_ibcr_regions"]["codes"]
        self.files = {
            url_bcb(24363): bcb(IBCBR),
            url_bcb(codes["NE"]): bcb(REGIONS["NE"]),
            url_bcb(codes["SE"]): bcb(REGIONS["SE"]),
            BY_ID["ons_load_daily"]["api"].replace("{year}", "2020"): ons(ONS_2020),
            BY_ID["ons_load_daily"]["api"].replace("{year}", "2021"): ons(ONS_2021),
            BY_ID["oxcgrt_stringency_br_states"]["api"]: OXCGRT,
            BY_ID["ons_load_hourly"]["api"].replace("{year}", "2020"): ons_hourly(ONS_HOURLY_2020),
            BY_ID["epe_consumption_states"]["api"]: epe_workbook(EPE),
        }
        self.asked: list[str] = []

    def __call__(self, url: str) -> bytes:
        self.asked.append(url)
        if url not in self.files:
            raise urllib.error.HTTPError(url, 404, "Not Found", {}, None)
        return self.files[url]


def sources(web=None) -> catalogue.Sources:
    return catalogue.Sources(web or FakeWeb(), today=TODAY, now=lambda: "2026-12-01T10:00:00+00:00")


class ToolTest(unittest.TestCase):
    def setUp(self):
        self.web = FakeWeb()
        self.box = Toolbox(catalogue=ENTRIES, sources=sources(self.web))

    def call(self, name: str, args: dict, box: Toolbox | None = None) -> tuple[dict, bool]:
        text, is_error = (box or self.box).call(name, args)
        return json.loads(text), is_error

    def get(self, **args) -> dict:
        out, is_error = self.call("get_series", args)
        self.assertFalse(is_error, out)
        return out

    def refused(self, **args) -> str:
        out, is_error = self.call("get_series", args)
        self.assertTrue(is_error, out)
        return out["error"]


class ReadersTest(unittest.TestCase):
    def test_bcb_dates_become_iso_and_blank_values_are_skipped(self):
        body = b'[{"data": "01/09/2026", "valor": "109.42914"}, {"data": "01/10/2026", "valor": ""}]'
        self.assertEqual(catalogue.parse_bcb(body), {None: {"2026-09-01": 109.42914}})

    def test_ons_keeps_each_subsystem_and_the_day(self):
        body = ons([("N", "2026-01-01", 7649.438875000001), ("SE", "2026-01-01 00:00:00", 40463.7935)])
        self.assertEqual(catalogue.parse_ons(body), {"N": {"2026-01-01": 7649.438875000001}, "SE": {"2026-01-01": 40463.7935}})

    def test_sin_is_the_four_subsystems_summed_on_the_days_all_four_have(self):
        body = ons([("N", "2026-01-01", 1.0), ("NE", "2026-01-01", 2.0), ("S", "2026-01-01", 3.0), ("SE", "2026-01-01", 4.0),
                    ("N", "2026-01-02", 1.0), ("NE", "2026-01-02", 2.0), ("S", "2026-01-02", 3.0)])
        self.assertEqual(catalogue.parse_ons(body)["SIN"], {"2026-01-01": 10.0})

    def test_oxcgrt_keeps_brazils_state_totals_only(self):
        self.assertEqual(catalogue.parse_oxcgrt(OXCGRT), {"SP": {"2020-04-01": 80.0, "2020-04-02": 70.0}, "AM": {"2020-04-01": 60.0}})

    def test_oxcgrt_reads_the_column_a_series_names(self):
        self.assertEqual(catalogue.parse_oxcgrt(OXCGRT, "C6M_Stay.at.home.requirements"),
                         {"SP": {"2020-04-01": 1.0, "2020-04-02": 2.0}, "AM": {"2020-04-01": 1.0, "2020-04-02": 1.0}})
        self.assertEqual(catalogue.parse_oxcgrt(OXCGRT, "ContainmentHealthIndex_Average")["SP"], {"2020-04-01": 70.5, "2020-04-02": 66.5})

    def test_ons_hourly_keeps_each_hour_and_sums_sin_over_the_hours_all_four_have(self):
        body = ons_hourly([("N", "2020-04-01 00:00:00", 1.0), ("NE", "2020-04-01 00:00:00", 2.0), ("S", "2020-04-01 00:00:00", 3.0),
                           ("SE", "2020-04-01 00:00:00", 4.0), ("N", "2020-04-01 01:00:00", 1.5), ("S", "2020-04-01 01:00:00", "")])
        table = catalogue.parse_ons_hourly(body)
        self.assertEqual(table["N"], {"2020-04-01 00:00": 1.0, "2020-04-01 01:00": 1.5})
        self.assertNotIn("2020-04-01 01:00", table["S"], "an empty hour is not published")
        self.assertEqual(table["SIN"], {"2020-04-01 00:00": 10.0})

    def test_epe_reads_each_month_of_a_row_and_drops_the_preliminary_star(self):
        table = catalogue.parse_epe(epe_workbook(EPE), "CONSUMO POR UF")
        self.assertEqual(sorted(table), ["Acre", "Sao Paulo", "TOTAL POR UF"], "the note row holds no numbers")
        self.assertEqual(len(table["Sao Paulo"]), 15)
        self.assertEqual((table["Sao Paulo"]["2020-01-01"], table["Sao Paulo"]["2021-03-01"]), (200.0, 200.0))
        with self.assertRaises(ValueError):
            catalogue.parse_epe(epe_workbook(EPE), "CONSUMO LIVRE POR UF")

    def test_bcb_requests_fill_the_code_and_both_dates_in_order(self):
        url = catalogue.bcb_url(BY_ID["bcb_ibcr_regions"]["api"], 25388, dt.date(2000, 1, 1), TODAY)
        self.assertEqual(url, url_bcb(25388))
        with self.assertRaises(catalogue.CatalogueError):
            catalogue.bcb_url(BY_ID["bcb_ibcr_regions"]["api"], None, dt.date(2000, 1, 1), TODAY)


class ListSeriesTest(ToolTest):
    def test_lists_the_fifteen_series_with_their_areas(self):
        out, is_error = self.call("list_series", {})
        self.assertFalse(is_error)
        self.assertEqual([s["id"] for s in out["series"]], [
            "ons_load_daily", "ons_load_hourly", "epe_consumption_states", "epe_residential_consumption_states",
            "epe_commercial_consumption_states", "epe_industrial_consumption_states", "oxcgrt_stringency_br_states",
            "oxcgrt_containment_health_br_states", "oxcgrt_workplace_closing_br_states", "oxcgrt_stay_at_home_br_states",
            "bcb_ibcbr", "bcb_ibcbr_sa", "bcb_ibcr_regions", "bcb_ibcr_states", "bcb_ibcr_states_sa"])
        listed = {s["id"]: len(s["areas"]) for s in out["series"] if isinstance(s.get("areas"), dict)}
        self.assertEqual(listed, {"ons_load_daily": 5, "epe_consumption_states": 28, "oxcgrt_stringency_br_states": 27,
                                  "bcb_ibcr_regions": 5, "bcb_ibcr_states": 13})
        self.assertEqual(self.web.asked, [], "listing downloads nothing")

    def test_a_repeated_field_names_the_series_that_first_gave_it(self):
        out = {s["id"]: s for s in self.call("list_series", {})[0]["series"]}
        self.assertEqual(out["ons_load_hourly"]["areas"], "the same as ons_load_daily")
        self.assertEqual(out["epe_industrial_consumption_states"]["licence"], "the same as epe_consumption_states")
        self.assertEqual(out["oxcgrt_stay_at_home_br_states"]["areas"], "the same as oxcgrt_stringency_br_states")
        self.assertEqual(out["bcb_ibcr_states_sa"]["areas"], "the same as bcb_ibcr_states")
        self.assertEqual(out["epe_consumption_states"]["longer_periods"], "sum of the published values, whole periods only")
        self.assertEqual(out["bcb_ibcbr"]["longer_periods"], "mean of the published values")
        for s in out.values():
            for k in catalogue.SHARED:
                if isinstance(s.get(k), str) and s[k].startswith("the same as "):
                    self.assertIn(s[k].removeprefix("the same as "), list(out)[:list(out).index(s["id"])])

    def test_the_list_fits_in_one_tool_result(self):
        text, is_error = self.box.call("list_series", {})
        self.assertFalse(is_error)
        self.assertLess(len(text), LIST_CHARS)

    def test_without_a_catalogue_the_tools_do_not_exist(self):
        out, is_error = self.call("get_series", {"series_id": "bcb_ibcbr"}, Toolbox())
        self.assertTrue(is_error)
        self.assertIn("No tool called", out["error"])


class GetSeriesTest(ToolTest):
    def test_a_monthly_series_as_published_from_the_official_request(self):
        out = self.get(series_id="bcb_ibcbr", start_month="2020-02", end_month="2020-04")
        self.assertEqual(out["result_id"], "r1")
        self.assertEqual(out["columns"], ["period", "value"])
        self.assertEqual(out["rows"], [["2020-02", 102.0], ["2020-03", 103.0], ["2020-04", 104.0]])
        self.assertEqual(out["values"], "as published")
        self.assertEqual(out["source"], [url_bcb(24363)])
        self.assertEqual(out["unit"], "index, 2022 = 100")
        self.assertNotIn("notes", out)

    def test_each_area_is_a_column_from_its_own_request(self):
        out = self.get(series_id="bcb_ibcr_regions", areas=["NE", "SE"], start_month="2020-05", end_month="2020-06")
        self.assertEqual(out["columns"], ["period", "NE", "SE"])
        self.assertEqual(out["rows"], [["2020-05", 95.0, 115.0], ["2020-06", 96.0, 116.0]])
        self.assertEqual(len(out["source"]), 2)

    def test_a_year_is_the_mean_of_its_months_and_a_short_year_is_named(self):
        out = self.get(series_id="bcb_ibcbr", start_month="2020-01", end_month="2020-12", period="year")
        self.assertEqual(out["rows"], [["2020", 103.5]])
        self.assertIn("mean of the published monthly values in each year", out["values"])
        self.assertIn("2020 holds 6 of 12 published values.", out["notes"])
        self.assertIn("The provider publishes to 2020-06-01: nothing later yet.", out["notes"])

    def test_a_month_of_daily_values_is_their_mean_and_a_missing_day_is_named(self):
        out = self.get(series_id="ons_load_daily", areas=["NE", "SE"], start_month="2020-01", end_month="2020-02", period="month")
        self.assertEqual(out["rows"], [["2020-01", 10.0, 40.0], ["2020-02", 12.0, 44.0]])
        self.assertEqual(out["notes"], ["2020-02 holds 28 of 29 published values."])

    def test_daily_values_across_two_years_read_one_file_per_year(self):
        out = self.get(series_id="ons_load_daily", areas=["SE"], start_month="2020-02", end_month="2021-01")
        self.assertEqual(out["period"], "day")
        self.assertEqual(out["rows_stored"], 29 + 31)
        self.assertEqual(out["rows"][0], ["2020-02-01", 44.0])
        self.assertEqual(out["rows"][-1], ["2021-01-31", 41.0])
        self.assertEqual(len(out["source"]), 2)

    def test_a_state_from_the_oxcgrt_file_ignores_cities(self):
        out = self.get(series_id="oxcgrt_stringency_br_states", areas=["SP"], start_month="2020-04", end_month="2020-04", period="month")
        self.assertEqual(out["rows"], [["2020-04", 75.0]])
        self.assertIn("2020-04 holds 2 of 30 published values.", out["notes"])

    def test_a_period_one_area_lacks_is_left_out_and_named(self):
        out = self.get(series_id="oxcgrt_stringency_br_states", areas=["SP", "AM"], start_month="2020-04", end_month="2020-04")
        self.assertEqual(out["rows"], [["2020-04-01", 80.0, 60.0]])
        self.assertIn("2020-04-02: no value for AM, so the period is left out.", out["notes"])

    def test_values_before_the_series_starts_are_named(self):
        out = self.get(series_id="bcb_ibcbr", start_month="2019-11", end_month="2020-01")
        self.assertEqual(out["rows"], [["2020-01", 101.0]])
        self.assertEqual(out["notes"], ["The values start on 2020-01-01: nothing is published before it."])

    def test_each_file_is_downloaded_once_per_run_and_recorded(self):
        shared = sources(self.web)
        for _ in range(2):
            box = Toolbox(catalogue=ENTRIES, sources=shared)
            self.call("get_series", {"series_id": "oxcgrt_stringency_br_states", "areas": ["SP"], "start_month": "2020-04", "end_month": "2020-04"}, box)
        self.assertEqual(self.web.asked, [BY_ID["oxcgrt_stringency_br_states"]["api"]])
        self.assertEqual(shared.record, [{"url": BY_ID["oxcgrt_stringency_br_states"]["api"], "bytes": len(OXCGRT),
                                          "sha256": hashlib.sha256(OXCGRT).hexdigest(),
                                          "retrieved_at": "2026-12-01T10:00:00+00:00"}])

    def test_an_hourly_series_by_hour_and_by_day_with_a_missing_hour_named(self):
        out = self.get(series_id="ons_load_hourly", areas=["N", "NE"], start_month="2020-04", end_month="2020-04")
        self.assertEqual(out["period"], "hour")
        self.assertEqual(out["rows"][0], ["2020-04-01 00:00", 100.0, 200.0])
        self.assertEqual(out["rows_stored"], 47, "the Northeast's missing hour leaves that hour out")
        self.assertIn("2020-04-02 05:00: no value for NE, so the period is left out.", out["notes"])
        out = self.get(series_id="ons_load_hourly", areas=["N", "NE"], start_month="2020-04", end_month="2020-04", period="day")
        self.assertEqual(out["values"], "mean of the published hourly values in each day")
        self.assertEqual(out["rows"][0], ["2020-04-01", 111.5, 211.5])
        self.assertIn("2020-04-02 holds 23 of 24 published values.", out["notes"])
        self.assertIn("The provider publishes to 2020-04-02 23:00: nothing later yet.", out["notes"])

    def test_monthly_consumption_by_state_adds_up_over_a_year_and_a_short_year_is_left_out(self):
        out = self.get(series_id="epe_consumption_states", areas=["BR", "SP"], start_month="2020-11", end_month="2021-02")
        self.assertEqual(out["columns"], ["period", "BR", "SP"])
        self.assertEqual(out["rows"], [["2020-11", 300.0, 200.0], ["2020-12", 300.0, 200.0], ["2021-01", 330.0, 220.0],
                                       ["2021-02", 320.0, 210.0]])
        out = self.get(series_id="epe_consumption_states", areas=["AC"], start_month="2020-01", end_month="2021-12", period="year")
        self.assertEqual(out["values"], "sum of the published monthly values in each year")
        self.assertEqual(out["rows"], [["2020", 1200.0]], "three months of 2021 summed would read as a collapse")
        self.assertIn("2021 holds 3 of 12 published values, so the period is left out: "
                      "a sum over part of it would not compare with the others.", out["notes"])
        refusal = self.refused(series_id="epe_consumption_states", areas=["AC"], start_month="2021-01", end_month="2021-12", period="year")
        self.assertIn("has no whole year from 2021-01 to 2021-12. 2021 holds 3 of 12 published values", refusal)
        self.assertIn("Ask with period 'month'", refusal)

    def test_the_workbook_is_parsed_through_defusedxml(self):
        from openpyxl.xml import DEFUSEDXML
        self.assertTrue(DEFUSEDXML, "requirements.txt installs defusedxml, and openpyxl uses it when present")

    def test_two_series_from_one_workbook_or_one_file_download_it_once(self):
        self.get(series_id="epe_consumption_states", areas=["SP"], start_month="2020-01", end_month="2020-01")
        homes = self.get(series_id="epe_residential_consumption_states", areas=["SP"], start_month="2020-01", end_month="2020-01")
        self.assertEqual(homes["rows"], [["2020-01", 20.0]])
        self.get(series_id="oxcgrt_stringency_br_states", areas=["SP"], start_month="2020-04", end_month="2020-04")
        stay = self.get(series_id="oxcgrt_stay_at_home_br_states", areas=["SP"], start_month="2020-04", end_month="2020-04", period="month")
        self.assertEqual(stay["rows"], [["2020-04", 1.5]])
        self.assertEqual(sorted(self.web.asked), sorted([BY_ID["epe_consumption_states"]["api"], BY_ID["oxcgrt_stringency_br_states"]["api"]]))

    def test_one_call_can_ask_for_brazil_and_all_27_states(self):
        every = list(BY_ID["epe_consumption_states"]["areas"])
        out = self.get(series_id="epe_residential_consumption_states", areas=every, start_month="2020-01", end_month="2020-01")
        self.assertEqual(out["columns"], ["period", *every])
        self.assertEqual(out["rows"][0][:4], ["2020-01", 30.0, 1.0, 10.0])
        self.assertNotIn("notes", out)

    def test_a_single_area_given_as_text_is_read_as_one_area(self):
        self.assertEqual(self.get(series_id="ons_load_daily", areas="NE", start_month="2021-01", end_month="2021-01", period="month")["rows"],
                         [["2021-01", 11.0]])


class RefusalsTest(ToolTest):
    def test_unknown_series(self):
        self.assertIn("No series 'gdp'", self.refused(series_id="gdp", start_month="2020-01", end_month="2020-02"))

    def test_areas(self):
        self.assertIn("published per area", self.refused(series_id="ons_load_daily", start_month="2020-01", end_month="2020-01"))
        self.assertIn("unknown: CO", self.refused(series_id="ons_load_daily", areas=["CO"], start_month="2020-01", end_month="2020-01"))
        self.assertIn("name 1 to 28 of BR, RO", self.refused(series_id="epe_consumption_states", areas=["SP", "XX"], start_month="2020-01", end_month="2020-01"))
        self.assertIn("period can be hour, day, month, year", self.refused(series_id="ons_load_hourly", areas=["N"], start_month="2020-04", end_month="2020-04", period="week"))
        self.assertIn("period can be month, year", self.refused(series_id="epe_consumption_states", areas=["SP"], start_month="2020-01", end_month="2020-01", period="day"))
        self.assertIn("leave areas out", self.refused(series_id="bcb_ibcbr", areas=["NE"], start_month="2020-01", end_month="2020-02"))

    def test_periods_and_months(self):
        self.assertIn("period can be month, year", self.refused(series_id="bcb_ibcbr", start_month="2020-01", end_month="2020-02", period="day"))
        self.assertIn("'YYYY-MM'", self.refused(series_id="bcb_ibcbr", start_month="2020-1", end_month="2020-02"))
        self.assertIn("before start_month", self.refused(series_id="bcb_ibcbr", start_month="2020-03", end_month="2020-02"))
        self.assertIn("after today", self.refused(series_id="bcb_ibcbr", start_month="2027-01", end_month="2027-02"))

    def test_no_values_in_the_range(self):
        self.assertIn("no published values", self.refused(series_id="bcb_ibcbr", start_month="2010-01", end_month="2010-12"))

    def test_a_provider_error_goes_back_to_the_model(self):
        self.assertIn("HTTP 404", self.refused(series_id="bcb_ibcbr_sa", start_month="2020-01", end_month="2020-02"))

    def test_no_file_is_asked_for_a_year_that_has_not_started(self):
        self.refused(series_id="ons_load_daily", areas=["NE"], start_month="2026-12", end_month="2027-01")
        self.assertNotIn(BY_ID["ons_load_daily"]["api"].replace("{year}", "2027"), self.web.asked)


class ComputeOnSeriesTest(ToolTest):
    def test_growth_on_a_fetched_series(self):
        rid = self.get(series_id="bcb_ibcbr", start_month="2020-01", end_month="2020-02")["result_id"]
        out, _ = self.call("compute", {"function": "growth", "result_id": rid, "value_column": "value"})
        self.assertEqual(out["rows"], [{"label": "2020-02", "from": 101.0, "to": 102.0, "growth_pct": 0.990099}])

    def test_before_and_after_with_a_control_area(self):
        rid = self.get(series_id="ons_load_daily", areas=["NE", "SE"], start_month="2020-01", end_month="2020-02", period="month")["result_id"]
        out, _ = self.call("compute", {"function": "before_after", "result_id": rid, "value_column": "NE",
                                       "split_label": "2020-02", "control_column": "SE"})
        self.assertEqual(out["treated"]["difference"], 2.0)
        self.assertEqual(out["control"]["difference"], 4.0)
        self.assertEqual(out["difference_in_differences"], -2.0)

    def test_correlation_across_two_series_matched_on_the_month(self):
        a = self.get(series_id="bcb_ibcbr", start_month="2020-01", end_month="2020-06")["result_id"]
        b = self.get(series_id="bcb_ibcr_regions", areas=["NE"], start_month="2020-03", end_month="2020-06")["result_id"]
        out, _ = self.call("compute", {"function": "correlation", "result_id": a, "value_column": "value",
                                       "other_result_id": b, "other_column": "NE"})
        self.assertEqual((out["r"], out["n"]), (1.0, 4))

    def test_change_from_one_month_to_another_and_the_gap_with_a_second_series(self):
        a = self.get(series_id="bcb_ibcbr", start_month="2020-01", end_month="2020-06")["result_id"]
        b = self.get(series_id="bcb_ibcr_regions", areas=["NE"], start_month="2020-01", end_month="2020-06")["result_id"]
        out, is_error = self.call("compute", {"function": "change", "result_id": a, "value_column": "value", "from_label": "2020-01",
                                              "to_label": "2020-06", "other_result_id": b, "other_column": "NE"})
        self.assertFalse(is_error, out)
        self.assertEqual(out["value"], {"column": "value", "from_mean": 101.0, "to_mean": 106.0, "change_pct": 4.950495})
        self.assertEqual(out["other"], {"column": "NE", "from_mean": 91.0, "to_mean": 96.0, "change_pct": 5.494505})
        self.assertEqual(out["gap_pp"], -0.54401)

    def test_change_between_the_means_of_two_periods(self):
        rid = self.get(series_id="bcb_ibcbr", start_month="2020-01", end_month="2020-06")["result_id"]
        out, _ = self.call("compute", {"function": "change", "result_id": rid, "value_column": "value", "from_label": "2020-01",
                                       "from_until": "2020-03", "to_label": "2020-04", "to_until": "2020-06"})
        self.assertEqual((out["rows_each"], out["value"]["from_mean"], out["value"]["to_mean"]), (3, 102.0, 105.0))
        self.assertNotIn("gap_pp", out)

    def test_change_refuses_unequal_periods_and_missing_labels(self):
        a = self.get(series_id="bcb_ibcbr", start_month="2020-01", end_month="2020-06")["result_id"]
        b = self.get(series_id="bcb_ibcr_regions", areas=["NE"], start_month="2020-03", end_month="2020-06")["result_id"]
        out, is_error = self.call("compute", {"function": "change", "result_id": a, "value_column": "value", "from_label": "2020-01",
                                              "from_until": "2020-02", "to_label": "2020-06"})
        self.assertTrue(is_error)
        self.assertIn("like with like", out["error"])
        out, is_error = self.call("compute", {"function": "change", "result_id": a, "value_column": "value", "from_label": "2020-01",
                                              "to_label": "2020-06", "other_result_id": b, "other_column": "NE"})
        self.assertTrue(is_error)
        self.assertIn("no row for 2020-01", out["error"])
        out, is_error = self.call("compute", {"function": "change", "result_id": a, "value_column": "value", "from_label": "2019-12",
                                              "to_label": "2020-06"})
        self.assertIn("not a label", out["error"])

    def test_a_long_result_sends_its_ends_and_keeps_every_row_for_compute(self):
        rows = [[f"r{i:04d}", float(i)] for i in range(1000)]
        sent = catalogue.fit({"result_id": "r1", "rows": rows, "rows_stored": 1000}, 2000)
        self.assertEqual(sent["rows"], rows[:5] + rows[-5:])
        self.assertEqual(sent["rows_stored"], 1000)
        self.assertIn("All 1000 rows are stored as r1", sent["note"])
        self.box.results["r1"] = {"columns": ["period", "value"], "rows": rows}
        out, _ = self.call("compute", {"function": "before_after", "result_id": "r1", "value_column": "value", "split_label": "r0500"})
        self.assertEqual(out["rows_before"], 500)


class SetupDTest(unittest.TestCase):
    def test_d_gets_the_catalogue_tools_and_rules_when_series_are_switched_on(self):
        d = make_setups(catalogue=ENTRIES)["D"]
        self.assertEqual([t["name"] for t in d.tools], ["list_metrics", "query_metrics", "list_series", "get_series", "compute", "submit_answer"])
        self.assertEqual(d.tools[3]["input_schema"]["properties"]["series_id"]["enum"], [e["id"] for e in ENTRIES])
        self.assertTrue(d.uses_catalogue)
        self.assertTrue(d.system.endswith(CATALOGUE_RULES))

    def test_without_switched_on_series_d_is_unchanged(self):
        d = make_setups()["D"]
        self.assertEqual([t["name"] for t in d.tools], ["list_metrics", "query_metrics", "compute", "submit_answer"])
        self.assertFalse(d.uses_catalogue)
        self.assertTrue(d.system.endswith(TOOL_RULES["D"]))

    def test_other_setups_never_get_the_catalogue(self):
        for name, s in make_setups(catalogue=ENTRIES).items():
            if name != "D":
                self.assertFalse(s.uses_catalogue)
                self.assertNotIn("get_series", [t.get("name") for t in s.tools])


def tool_use(name, args, id_):
    return NS(type="tool_use", id=id_, name=name, input=args)


def reply(*blocks):
    return NS(content=list(blocks), stop_reason="tool_use", usage=NS(input_tokens=1000, output_tokens=100, server_tool_use=None))


class ScriptedModel:
    """Lists the series, fetches IBC-Br, computes its growth and submits the tool's own number."""

    def __init__(self):
        self.calls = 0
        self.messages = self

    def create(self, **kw):
        self.calls += 1
        last = kw["messages"][-1]["content"]
        result = json.loads(last[0]["content"]) if isinstance(last, list) else None
        if self.calls == 1:
            return reply(tool_use("list_series", {}, "t1"))
        if self.calls == 2:
            return reply(tool_use("get_series", {"series_id": "bcb_ibcbr", "start_month": "2020-05", "end_month": "2020-06"}, "t2"))
        if self.calls == 3:
            return reply(tool_use("compute", {"function": "growth", "result_id": result["result_id"], "value_column": "value"}, "t3"))
        return reply(tool_use("submit_answer", {"outcome": "answer", "value": result["rows"][0]["growth_pct"], "unit": "%",
                                                "explanation": "IBC-Br, June 2020 against May 2020.",
                                                "sources": [url_bcb(24363)]}, "t4"))


class AnswerWithTheCatalogueTest(unittest.TestCase):
    def test_d_answers_a_public_question_from_the_official_request(self):
        d = make_setups(catalogue=ENTRIES)["D"]
        box = Toolbox(catalogue=ENTRIES, sources=sources())
        rec = run.ask(ScriptedModel(), d, {"id": "R00", "text": "By how much did IBC-Br change from May to June 2020?"},
                      box, run.Guard(10, 1.0))
        self.assertEqual(rec["stop"], "submitted")
        self.assertEqual(rec["answer"]["value"], 0.952381)
        self.assertEqual([c["tool"] for c in rec["tool_calls"]], ["list_series", "get_series", "compute"])
        self.assertFalse(any(c["error"] for c in rec["tool_calls"]))

    def test_a_run_lists_every_download_next_to_the_run_file(self):
        shared = sources()
        with tempfile.TemporaryDirectory() as tmp, mock.patch.object(run, "Sources", lambda: shared), \
                mock.patch.object(run, "load_questions", lambda: [{"id": "R00", "kind": "relationship", "text": "x"}]), \
                mock.patch.object(run, "preflight", lambda client: None):
            out = Path(tmp) / "run.jsonl"
            code = run.main(["--setups", "D", "--out", str(out)], client=ScriptedModel())
            header = json.loads(out.read_text().splitlines()[0])
            downloads = json.loads((Path(tmp) / "run.sources.json").read_text())["downloads"]
        self.assertEqual(code, 0)
        self.assertEqual(header["catalogue"], [e["id"] for e in ENTRIES])
        self.assertEqual([d["url"] for d in downloads], [url_bcb(24363)])


@unittest.skipUnless(os.environ.get("ASK_LIVE"), "set ASK_LIVE=1 to check the new series against the providers' real files")
class ProvidersLiveTest(unittest.TestCase):
    """What catalogue.yaml says of the series added on 5 December 2026, checked on the providers' own
    files (network): the figures the pull request quotes come from here."""

    @classmethod
    def setUpClass(cls):
        cls.box = Toolbox(catalogue=ENTRIES, sources=catalogue.Sources())

    def get(self, **args) -> dict:
        text, is_error = self.box.call("get_series", args)
        self.assertFalse(is_error, text)
        return json.loads(text)

    def test_april_2020_by_class_against_april_2018_and_2019(self):
        # Homes used more electricity in the first lockdown month; commerce and industry used less.
        want = {"epe_consumption_states": -7.75, "epe_residential_consumption_states": 4.48,
                "epe_commercial_consumption_states": -18.56, "epe_industrial_consumption_states": -13.99}
        for sid, pct in want.items():
            rows = {r[0]: r[1] for r in self.get(series_id=sid, areas=["BR"], start_month="2018-04", end_month="2020-04")["rows"]}
            base = (rows["2018-04"] + rows["2019-04"]) / 2
            self.assertEqual(round(100 * (rows["2020-04"] / base - 1), 2), pct, sid)

    def test_epes_brazil_row_is_its_27_states_summed_every_month(self):
        body = self.box.sources.body(BY_ID["epe_consumption_states"]["api"])
        labels = BY_ID["epe_consumption_states"]["labels"]
        for sid in ("epe_consumption_states", "epe_residential_consumption_states",
                    "epe_commercial_consumption_states", "epe_industrial_consumption_states"):
            table = catalogue.parse_epe(body, BY_ID[sid]["sheet"])
            states = [table[labels[a]] for a in labels if a != "BR"]
            self.assertEqual(len(states), 27)
            for month, total in table[labels["BR"]].items():
                self.assertAlmostEqual(total, sum(s[month] for s in states), delta=1e-6, msg=(sid, month))

    def test_ons_hours_average_to_ons_days(self):
        for year in ("2019", "2021", "2024"):
            hours = catalogue.parse_ons_hourly(self.box.sources.body(BY_ID["ons_load_hourly"]["api"].replace("{year}", year)))
            days = catalogue.parse_ons(self.box.sources.body(BY_ID["ons_load_daily"]["api"].replace("{year}", year)))
            for area in ("N", "NE", "S", "SE"):
                by_day: dict = {}
                for t, v in hours[area].items():
                    by_day.setdefault(t[:10], []).append(v)
                self.assertEqual(set(by_day), set(days[area]), (year, area))
                for day, values in by_day.items():
                    self.assertAlmostEqual(sum(values) / len(values), days[area][day], delta=1e-6, msg=(year, area, day))

    def test_each_states_ibcr_averages_100_over_2022(self):
        out = self.get(series_id="bcb_ibcr_states", areas=list(BY_ID["bcb_ibcr_states"]["areas"]),
                       start_month="2022-01", end_month="2022-12", period="year")
        [row] = out["rows"]
        self.assertEqual([round(v, 1) for v in row[1:]], [100.0] * 13)


if __name__ == "__main__":
    unittest.main()
