"""The approved calculations, two ways: Ask the Lab's SQL against setup D's Python compute.

Setup D's compute (pipelines/ask-benchmark/tools.py) is the oracle. Every case in calc_fixtures.json
runs through the SQL in sql/*.sql, on an in-memory SQLite copy of the view D1 serves, and through
compute on a stored result holding the same series; both must give the same numbers, and refuse the
same cases. calc_fixtures.json also keeps compute's answers, which the Worker's own test holds its
calculation code to.

    python -m unittest discover -s pipelines/ask-the-lab
    python pipelines/ask-the-lab/test_calculations.py --write   # after a change to tools.py or the cases
"""

from __future__ import annotations

import calendar
import json
import math
import sqlite3
import sys
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[1]
sys.path.insert(0, str(REPO / "pipelines" / "ask-benchmark"))

from tools import Toolbox, ToolError  # noqa: E402

FIXTURES = HERE / "calc_fixtures.json"
SQL = {p.stem: p.read_text(encoding="utf-8") for p in sorted((HERE / "sql").glob("*.sql"))}
TOLERANCE = 1.5e-6  # compute rounds to 6 decimals, and rounds the two changes before it takes a gap; the SQL does not round


def first_day(month: str) -> str:
    return f"{month}-01"


def last_day(month: str) -> str:
    y, m = int(month[:4]), int(month[5:7])
    return f"{month}-{calendar.monthrange(y, m)[1]:02d}"


def database(series: dict) -> sqlite3.Connection:
    """The fixture series in the same view, columns and keys D1 serves (governed.sql)."""
    db = sqlite3.connect(":memory:")
    db.executescript(
        """
        CREATE TABLE lab_metrics_t (metric TEXT PRIMARY KEY, label TEXT, definition TEXT, unit TEXT, source TEXT, dataset TEXT, synthetic INTEGER);
        CREATE TABLE lab_values_t (metric TEXT, grain TEXT, dimension TEXT, label TEXT, period_start TEXT, period_end TEXT,
          period TEXT, hour TEXT, value REAL NOT NULL, PRIMARY KEY (metric, grain, dimension, label, period_start, period_end, hour)) WITHOUT ROWID;
        CREATE VIEW lab_rows_t AS SELECT v.metric, m.label AS metric_label, v.grain, v.dimension, v.label, v.period, v.period_start,
          v.period_end, v.hour, v.value, m.unit, m.definition, m.source, m.synthetic FROM lab_values_t v JOIN lab_metrics_t m ON m.metric = v.metric;
        """
    )
    for name, values in series.items():
        db.execute("INSERT INTO lab_metrics_t VALUES (?, ?, 'fixture', 'units', 'fixture', 'test', 1)", (name, name))
        for month, v in values.items():
            db.execute("INSERT INTO lab_values_t VALUES (?, 'month', 'all', 'X', ?, ?, ?, '', ?)", (name, first_day(month), last_day(month), month, v))
        # A row for another area and an hour row in the same periods, which no calculation may pick up.
        db.execute("INSERT INTO lab_values_t VALUES (?, 'month', 'state', 'Y', '2020-01-01', '2020-01-31', '2020-01', '', 1e9)", (name,))
        db.execute("INSERT INTO lab_values_t VALUES (?, 'month', 'all', 'X', '2020-01-01', '2020-01-31', '2020-01', '07', -1e9)", (name,))
    return db


def run_sql(db: sqlite3.Connection, case: dict) -> list[dict]:
    fn = case["function"]
    s = "month", case["value"], "all", "X"
    other = (case.get("other"), "all" if case.get("other") else None, "X" if case.get("other") else None)
    if fn == "growth":
        params = (*s, first_day(case["from"]), last_day(case["to"]))
    elif fn == "change":
        (b0, b1), (c0, c1) = case["base"], case["compared"]
        params = (*s, first_day(b0), last_day(b1), first_day(c0), last_day(c1), *other)
    elif fn == "correlation":
        params = (*s, case["other"], "all", "X", first_day(case["from"]), last_day(case["to"]))
    else:
        control = (case.get("control"), "all" if case.get("control") else None, "X" if case.get("control") else None)
        params = (*s, first_day(case["from"]), last_day(case["to"]), first_day(case["split"]), *control)
    cur = db.execute(SQL[fn].replace("{rows}", "lab_rows_t"), params)
    names = [d[0] for d in cur.description]
    return [dict(zip(names, r)) for r in cur.fetchall()]


def as_compute(case: dict, rows: list[dict]) -> dict:
    """The SQL's rows in compute's shape, with compute's refusals for the cases it refuses."""
    fn = case["function"]
    if fn == "growth":
        return {"function": "growth", "column": case["value"],
                "rows": [{"label": r["label"], "from": r["from_value"], "to": r["to_value"], "growth_pct": r["growth_pct"]} for r in rows]}
    (r,) = rows
    if fn == "change":
        if r["rows_base"] == 0 or r["rows_compared"] == 0 or r["rows_base"] != r["rows_compared"]:
            return {"refused": "periods of unequal length"}
        out = {"function": "change", "rows_each": r["rows_base"],
               "value": {"column": case["value"], "from_mean": r["from_mean"], "to_mean": r["to_mean"], "change_pct": r["change_pct"]}}
        if case.get("other"):
            if r["other_rows_base"] != r["rows_base"] or r["other_rows_compared"] != r["rows_compared"]:
                return {"refused": "the second series lacks a period"}
            out["other"] = {"column": case["other"], "from_mean": r["other_from_mean"], "to_mean": r["other_to_mean"], "change_pct": r["other_change_pct"]}
            if r["gap_pp"] is not None:
                out["gap_pp"] = r["gap_pp"]
        return out
    if fn == "correlation":
        if r["n"] < 3:
            return {"refused": "fewer than three matched periods"}
        if r["r"] is None:
            return {"refused": "a series does not vary"}
        return {"function": "correlation", "r": r["r"], "n": r["n"]}
    if not r["split_found"] or r["rows_before"] == 0:
        return {"refused": "the split is not a period with one before it"}
    out = {"function": "before_after", "rows_before": r["rows_before"], "rows_after": r["rows_after"],
           "treated": {"mean_before": r["mean_before"], "mean_after": r["mean_after"], "difference": r["difference"], "difference_pct": r["difference_pct"]}}
    if case.get("control"):
        if r["control_rows"] != r["n"]:
            return {"refused": "the control lacks a period"}
        out["control"] = {"mean_before": r["control_mean_before"], "mean_after": r["control_mean_after"],
                          "difference": r["control_difference"], "difference_pct": r["control_difference_pct"]}
        out["difference_in_differences"] = r["difference_in_differences"]
    return out


def run_compute(series: dict, case: dict) -> dict:
    """The same case through setup D's compute, on stored results holding the same series."""
    box = Toolbox(layer=None)
    labels = sorted(series[case["value"]])
    window = labels
    if case["function"] in ("growth", "correlation", "before_after"):
        window = [m for m in labels if case["from"] <= m <= case["to"]]
    # The value's own result holds every series with a value for each of its periods, as one
    # query_metrics or get_series result would; any other series is a second result.
    full = [case["value"], *(n for n in series if n != case["value"] and set(labels) <= set(series[n]))]
    box.results["r1"] = {"columns": ["label", *full], "rows": [[m, *(series[n][m] for n in full)] for m in window]}
    args = {"function": case["function"], "result_id": "r1", "value_column": case["value"]}
    for key in ("other", "control"):
        name = case.get(key)
        if name and name not in full:
            box.results["r2"] = {"columns": ["label", name], "rows": [[m, v] for m, v in sorted(series[name].items()) if m in window]}
            args["other_result_id"] = "r2"
        if name:
            args[{"other": "other_column", "control": "control_column"}[key]] = name
    if case["function"] == "change":
        args.update(from_label=case["base"][0], from_until=case["base"][1], to_label=case["compared"][0], to_until=case["compared"][1])
    if case["function"] == "before_after":
        args["split_label"] = case["split"]
    try:
        out = box.compute(args)
    except ToolError as e:
        return {"refused": str(e)}
    out.pop("note", None)
    out.pop("from", None) if case["function"] == "change" else None
    out.pop("to", None) if case["function"] == "change" else None
    out.pop("split_label", None)
    if "value" in out and isinstance(out["value"], dict):
        out["value"].pop("column", None)
        out.get("other", {}).pop("column", None)
    out.pop("column", None)
    return out


def same(a, b, path="") -> list[str]:
    """Differences between two results, numbers within TOLERANCE; a refusal matches any refusal."""
    if isinstance(a, dict) and "refused" in a or isinstance(b, dict) and "refused" in b:
        return [] if isinstance(a, dict) and isinstance(b, dict) and "refused" in a and "refused" in b else [f"{path}: one refused, the other did not"]
    if isinstance(a, dict) and isinstance(b, dict):
        out = [f"{path}.{k}: missing on one side" for k in set(a) ^ set(b) if k not in ("column",)]
        for k in set(a) & set(b):
            out += same(a[k], b[k], f"{path}.{k}")
        return out
    if isinstance(a, list) and isinstance(b, list):
        if len(a) != len(b):
            return [f"{path}: {len(a)} rows against {len(b)}"]
        return [d for i, (x, y) in enumerate(zip(a, b)) for d in same(x, y, f"{path}[{i}]")]
    if isinstance(a, (int, float)) and isinstance(b, (int, float)) and not isinstance(a, bool):
        return [] if math.isclose(a, b, rel_tol=0, abs_tol=TOLERANCE) else [f"{path}: {a} against {b}"]
    return [] if a == b else [f"{path}: {a!r} against {b!r}"]


class CalculationsTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.fixtures = json.loads(FIXTURES.read_text(encoding="utf-8"))
        cls.db = database(cls.fixtures["series"])

    def test_every_calculation_has_cases(self):
        self.assertEqual(set(SQL), {"growth", "change", "correlation", "before_after"})
        self.assertEqual({c["function"] for c in self.fixtures["cases"]}, set(SQL))
        for fn in SQL:
            self.assertTrue(any(c.get("refused") for c in self.fixtures["cases"] if c["function"] == fn) or fn == "growth", fn)

    def test_sql_gives_what_compute_gives(self):
        for case in self.fixtures["cases"]:
            with self.subTest(case["id"]):
                want = run_compute(self.fixtures["series"], case)
                got = as_compute(case, run_sql(self.db, case))
                self.assertEqual(same(got, want), [])
                self.assertEqual("refused" in want, bool(case.get("refused")), "the fixture says whether compute refuses it")

    def test_saved_answers_are_compute_answers(self):
        want = {c["id"]: run_compute(self.fixtures["series"], c) for c in self.fixtures["cases"]}
        self.assertEqual(sorted(self.fixtures["expected"]), sorted(want), "run test_calculations.py --write")
        for k, v in want.items():
            self.assertEqual(same(self.fixtures["expected"][k], v, k), [], "run test_calculations.py --write")

    def test_other_areas_and_hours_are_never_picked_up(self):
        case = {"function": "growth", "value": "a", "from": "2020-01", "to": "2020-12"}
        rows = run_sql(self.db, case)
        self.assertEqual(len(rows), 11)
        self.assertTrue(all(abs(r["to_value"]) < 1e6 for r in rows))


def write() -> None:
    doc = json.loads(FIXTURES.read_text(encoding="utf-8"))
    doc["expected"] = {c["id"]: run_compute(doc["series"], c) for c in doc["cases"]}
    FIXTURES.write_text(json.dumps(doc, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"wrote compute's answers for {len(doc['cases'])} cases to {FIXTURES.relative_to(REPO)}")


if __name__ == "__main__":
    if sys.argv[1:] == ["--write"]:
        write()
    else:
        unittest.main()
