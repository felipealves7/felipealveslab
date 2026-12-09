"""The D1 load, against an in-memory SQLite stand-in for D1's HTTP API.

The build becomes visible only when its view exists, the view is created only after every figure is
checked, a stopped load leaves nothing a visitor can read and the next run finishes it, a second run
changes nothing, and builds older than the previous one are dropped.

    python -m unittest discover -s pipelines/ask-the-lab
"""

from __future__ import annotations

import copy
import json
import sqlite3
import sys
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))

import load_d1  # noqa: E402

SQL = (HERE / "governed.sql").read_text(encoding="utf-8")
PUBLISHED = json.loads((HERE / "published.json").read_text(encoding="utf-8"))
BUILD = PUBLISHED["build"]


class FakeD1:
    """query(sql, params) on SQLite, counting rows written as D1 does for inserts and deletes."""

    def __init__(self, db: sqlite3.Connection | None = None, fail_after: int | None = None) -> None:
        self.db = db or sqlite3.connect(":memory:")
        self.db.row_factory = sqlite3.Row
        self.written = 0
        self.requests = 0
        self.fail_after = fail_after

    def query(self, sql: str, params=None):
        if self.fail_after is not None and self.requests >= self.fail_after:
            raise SystemExit("D1 could not be reached")
        before = self.db.total_changes
        rows = [dict(r) for r in self.db.execute(sql, params or [])]
        self.db.commit()
        self.written += self.db.total_changes - before
        self.requests += 1
        return rows


def visible(db: sqlite3.Connection, build: str = BUILD) -> bool:
    return bool(db.execute("SELECT 1 FROM sqlite_master WHERE type = 'view' AND name = ?", [f"lab_rows_{build}"]).fetchall())


class LoadTest(unittest.TestCase):
    def setUp(self):
        self.stmts = load_d1.statements(SQL)
        self.quiet = lambda *_: None

    def test_statements_fit_d1(self):
        self.assertTrue(self.stmts[-1].startswith(f"CREATE VIEW lab_rows_{BUILD} "))
        self.assertTrue(all(len(s.encode()) < 100_000 for s in self.stmts), "D1 takes statements up to 100 KB")

    def test_a_load_makes_the_whole_build_visible_and_a_second_changes_nothing(self):
        d1 = FakeD1()
        load_d1.load(d1, self.stmts, PUBLISHED, self.quiet)
        self.assertTrue(visible(d1.db))
        (n,) = d1.db.execute(f"SELECT COUNT(*) FROM lab_rows_{BUILD}").fetchone()
        self.assertEqual(n, PUBLISHED["figures"])
        self.assertLess(d1.written, 60_000, "one row written per figure, well under D1's 100,000 a day")
        again = FakeD1(d1.db)
        load_d1.load(again, self.stmts, PUBLISHED, self.quiet)
        self.assertEqual(again.written, 0)

    def test_a_stopped_load_shows_nothing_and_the_next_run_finishes_it(self):
        db = sqlite3.connect(":memory:")
        with self.assertRaises(SystemExit):
            load_d1.load(FakeD1(db, fail_after=40), self.stmts, PUBLISHED, self.quiet)
        self.assertFalse(visible(db))
        self.assertTrue(db.execute(f"SELECT name FROM sqlite_master WHERE name = 'lab_values_{BUILD}'").fetchall(), "half a build, unread")
        load_d1.load(FakeD1(db), self.stmts, PUBLISHED, self.quiet)
        self.assertTrue(visible(db))
        (n,) = db.execute(f"SELECT COUNT(*) FROM lab_values_{BUILD}").fetchone()
        self.assertEqual(n, PUBLISHED["figures"])

    def test_figures_that_do_not_match_keep_the_build_hidden(self):
        wrong = copy.deepcopy(PUBLISHED)
        wrong["by_metric"]["revenue"] += 1
        d1 = FakeD1()
        with self.assertRaises(SystemExit):
            load_d1.load(d1, self.stmts, wrong, self.quiet)
        self.assertFalse(visible(d1.db))

    def test_the_previous_build_stays_and_older_ones_go(self):
        db = sqlite3.connect(":memory:")
        db.execute("CREATE TABLE lab_builds (build TEXT PRIMARY KEY, loaded_at TEXT NOT NULL, figures INTEGER NOT NULL)")
        for b, when in (("aaaaaaaaaaaa", "2026-11-01T00:00:00Z"), ("bbbbbbbbbbbb", "2026-12-01T00:00:00Z")):
            db.execute(f"CREATE TABLE lab_values_{b} (x)")
            db.execute(f"CREATE TABLE lab_metrics_{b} (x)")
            db.execute(f"CREATE VIEW lab_rows_{b} AS SELECT * FROM lab_values_{b}")
            db.execute("INSERT INTO lab_builds VALUES (?, ?, 10)", [b, when])
        db.commit()
        load_d1.load(FakeD1(db), self.stmts, PUBLISHED, self.quiet)
        names = {r[0] for r in db.execute("SELECT name FROM sqlite_master WHERE name LIKE 'lab_%'")}
        self.assertFalse({"lab_rows_aaaaaaaaaaaa", "lab_values_aaaaaaaaaaaa", "lab_metrics_aaaaaaaaaaaa"} & names)
        self.assertTrue({"lab_rows_bbbbbbbbbbbb", f"lab_rows_{BUILD}"} <= names)


if __name__ == "__main__":
    unittest.main()
