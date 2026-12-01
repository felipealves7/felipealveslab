"""reference.py's SQL and setup D's tools must give the same answer to every public question.

Two paths that share no code: reference.py reads the providers' files with DuckDB SQL; setup D's
tools read them through catalogue.py and compute them in tools.py. Here both read the same made-up
provider files, and RECIPES answers each question the way setup D can, with its own tools, which
also shows that D's tools reach every question. ASK_LIVE=1 runs the same check on the providers'
real files (network).

Run from the repository root: python -m unittest discover -s pipelines/ask-benchmark
"""

import calendar
import datetime as dt
import hashlib
import json
import math
import os
import sys
import tempfile
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
sys.path.insert(0, str(HERE.parent / "semantic-layer"))

import catalogue  # noqa: E402
import reference  # noqa: E402
import run  # noqa: E402
from tools import Toolbox  # noqa: E402

TODAY = dt.date(2026, 12, 1)
ENTRIES = catalogue.switched_on(catalogue.load())
BY_ID = {e["id"]: e for e in ENTRIES}


def made_up_files() -> dict[str, bytes]:
    """Provider files for 2019-2020 with a drop from late March 2020, keyed by URL."""
    files = {}
    months = [(y, m) for y in (2019, 2020) for m in range(1, 13)]
    level = {24363: 100.0, 24364: 101.0, 25388: 95.0, 25400: 103.0}
    for code, base in level.items():
        rows = []
        for i, (y, m) in enumerate(months):
            v = base + 0.4 * i + 3 * math.sin(i + code % 7) - (14 if (y, m) == (2020, 4) else 8 if (y, m) in {(2020, 5), (2020, 6)} else 0)
            rows.append({"data": f"01/{m:02d}/{y}", "valor": f"{v:.5f}"})
        files[reference.BCB.format(code=code, today=TODAY.strftime("%d/%m/%Y"))] = json.dumps(rows).encode()
    subsystem = {"N": 6000.0, "NE": 10000.0, "S": 11000.0, "SE": 38000.0}
    for year in (2019, 2020):
        lines = ["id_subsistema;nom_subsistema;din_instante;val_cargaenergiamwmed"]
        day = dt.date(year, 1, 1)
        while day.year == year:
            for k, base in subsystem.items():
                drop = 0.85 if dt.date(2020, 3, 20) <= day <= dt.date(2020, 6, 30) else 1.0
                v = base * drop * (0.9 if day.weekday() >= 5 else 1.0) * (1 + 0.02 * math.sin(day.toordinal() / 9 + len(k)))
                lines.append(f"{k};name;{day.isoformat()};{v:.6f}")
            day += dt.timedelta(days=1)
        files[reference.ONS.format(year=year)] = ("\n".join(lines) + "\n").encode()
    lines = ["CountryName,CountryCode,RegionName,RegionCode,CityName,CityCode,Jurisdiction,Date,StringencyIndex_Average"]
    day = dt.date(2020, 1, 1)
    while day.year == 2020:
        for state, top in (("SP", 82.0), ("RJ", 88.0)):
            v = 0.0 if day < dt.date(2020, 3, 12) else top - 0.05 * (day - dt.date(2020, 3, 12)).days + 2 * math.sin(day.toordinal() / 5)
            lines.append(f"Brazil,BRA,State,BR_{state},,,STATE_TOTAL,{day:%Y%m%d},{max(v, 0):.2f}")
        lines.append(f"Brazil,BRA,State,BR_SP,City,BR_3550308,CITY_TOTAL,{day:%Y%m%d},99.00")
        day += dt.timedelta(days=1)
    files[reference.OXCGRT] = ("\n".join(lines) + "\n").encode()
    return files


class Web:
    def __init__(self, files):
        self.files = files

    def __call__(self, url: str) -> bytes:
        return self.files[url]

    def save(self, url: str, folder: Path):  # reference.py's fetch
        body = self.files[url]
        path = folder / hashlib.sha256(url.encode()).hexdigest()[:16]
        path.write_bytes(body)
        return path, {"url": url, "bytes": len(body), "sha256": hashlib.sha256(body).hexdigest()}


# Setup D's way to each answer: get_series, then compute. Each recipe returns the number D would submit.
def recipes(box: Toolbox) -> dict:
    def get(**args):
        text, is_error = box.call("get_series", args)
        out = json.loads(text)
        assert not is_error, out
        return out["result_id"]

    def compute(**args):
        text, is_error = box.call("compute", args)
        out = json.loads(text)
        assert not is_error, out
        return out

    def value_at(rid, label, column):
        res = box.results[rid]
        return res["rows"][[r[0] for r in res["rows"]]. index(label)][res["columns"].index(column)]

    def month(series, label, area=None):
        rid = get(series_id=series, start_month=label, end_month=label, **({"areas": [area]} if area else {}))
        return value_at(rid, label, area or "value")

    def day(series, area, label):
        rid = get(series_id=series, areas=[area], start_month=label[:7], end_month=label[:7], period="day")
        return value_at(rid, label, area)

    def yoy_gap(series_a, col_a, series_b, col_b, first, last=None, period="month"):
        a = get(series_id=series_a, start_month=f"{int(first[:4]) - 1}{first[4:]}", end_month=last or first, period=period,
                **({"areas": [col_a]} if col_a != "value" else {}))
        b = get(series_id=series_b, start_month=f"{int(first[:4]) - 1}{first[4:]}", end_month=last or first,
                **({"areas": [col_b]} if col_b != "value" else {}))
        prior = lambda m: f"{int(m[:4]) - 1}{m[4:]}"  # noqa: E731
        return compute(function="change", result_id=a, value_column=col_a, from_label=prior(first), from_until=prior(last or first),
                       to_label=first, to_until=last or first, other_result_id=b, other_column=col_b)["gap_pp"]

    def corr(series_a, area_a, series_b, area_b, period):
        a = get(series_id=series_a, start_month="2020-01", end_month="2020-12", period=period, **({"areas": [area_a]} if area_a else {}))
        b = get(series_id=series_b, start_month="2020-01", end_month="2020-12", **({"period": period} if series_b != "bcb_ibcbr" and
                series_b != "bcb_ibcbr_sa" and series_b != "bcb_ibcr_regions" else {}), **({"areas": [area_b]} if area_b else {}))
        return compute(function="correlation", result_id=a, value_column=area_a or "value", other_result_id=b,
                       other_column=area_b or "value")["r"]

    sa = get(series_id="bcb_ibcbr_sa", start_month="2020-03", end_month="2020-04")
    nsa = get(series_id="bcb_ibcbr", start_month="2020-03", end_month="2020-04")
    return {
        "P01": month("bcb_ibcbr", "2020-04"), "P02": month("bcb_ibcbr", "2019-04"),
        "P03": month("bcb_ibcbr_sa", "2020-03"), "P04": month("bcb_ibcbr_sa", "2020-04"),
        "P05": day("ons_load_daily", "SE", "2020-04-15"), "P06": day("ons_load_daily", "S", "2020-04-15"),
        "P07": day("oxcgrt_stringency_br_states", "SP", "2020-04-15"), "P08": day("oxcgrt_stringency_br_states", "RJ", "2020-04-15"),
        "P09": month("bcb_ibcr_regions", "2020-04", "NE"), "P10": month("bcb_ibcr_regions", "2020-04", "S"),
        "R01": yoy_gap("ons_load_daily", "SIN", "bcb_ibcbr", "value", "2020-04"),
        "R02": yoy_gap("ons_load_daily", "SIN", "bcb_ibcbr", "value", "2020-03", "2020-06"),
        "R03": yoy_gap("ons_load_daily", "S", "bcb_ibcbr", "value", "2020-04"),
        "R04": corr("ons_load_daily", "SE", "oxcgrt_stringency_br_states", "SP", "day"),
        "R05": corr("ons_load_daily", "SE", "oxcgrt_stringency_br_states", "SP", "month"),
        "R06": yoy_gap("bcb_ibcr_regions", "NE", "bcb_ibcbr", "value", "2020-04"),
        "R07": yoy_gap("bcb_ibcr_regions", "S", "bcb_ibcbr", "value", "2020-04"),
        "R08": corr("oxcgrt_stringency_br_states", "SP", "bcb_ibcbr", None, "month"),
        "R08_sa": corr("oxcgrt_stringency_br_states", "SP", "bcb_ibcbr_sa", None, "month"),
        "R09": corr("ons_load_daily", "S", "bcb_ibcr_regions", "S", "month"),
        "R10": compute(function="change", result_id=sa, value_column="value", from_label="2020-03", to_label="2020-04",
                       other_result_id=nsa, other_column="value")["gap_pp"],
    }


def both_paths(web_fetch, save, today=TODAY) -> tuple[dict, dict]:
    with tempfile.TemporaryDirectory() as tmp:
        db, _ = reference.connect(Path(tmp), today, fetch=save)
        sql = reference.compute(db)
    tools = recipes(Toolbox(catalogue=ENTRIES, sources=catalogue.Sources(web_fetch, today=today)))
    return sql, tools


# R02's tools take the mean of monthly means; the SQL takes the mean of the days. Both readings fit the
# question, and they differ by much less than its tolerance.
CLOSE = {"R02": 0.1}


class TwoPathsTest(unittest.TestCase):
    maxDiff = None

    def assert_agree(self, sql: dict, tools: dict):
        self.assertEqual(set(sql), set(reference.QUERIES))
        for qid, cols in sql.items():
            with self.subTest(question=qid):
                self.assertAlmostEqual(tools[qid], cols["value"], delta=CLOSE.get(qid, 2e-6))
        self.assertAlmostEqual(tools["R08_sa"], sql["R08"]["value_seasonally_adjusted"], delta=2e-6)

    def test_sql_and_setup_ds_tools_agree_on_made_up_files(self):
        web = Web(made_up_files())
        self.assert_agree(*both_paths(web, web.save))

    @unittest.skipUnless(os.environ.get("ASK_LIVE"), "set ASK_LIVE=1 to check against the providers' real files")
    def test_sql_and_setup_ds_tools_agree_on_the_providers_files(self):
        self.assert_agree(*both_paths(catalogue.http_get, reference.download, dt.date.today()))


class QuestionsMatchTheQueriesTest(unittest.TestCase):
    def test_every_reference_question_has_a_query_and_every_query_a_question(self):
        questions = run.load_questions(cases={c: {"outcome": "decline", "text": c} for c in run_case_ids()})
        self.assertEqual({q["id"] for q in questions if q.get("reference")}, set(reference.QUERIES))


def run_case_ids() -> set[str]:
    import yaml  # noqa: PLC0415

    return {q["case"] for q in yaml.safe_load((HERE / "questions.yaml").read_text())["questions"] if q.get("case")}


if __name__ == "__main__":
    unittest.main()
