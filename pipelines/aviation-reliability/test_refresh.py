"""Tests for refresh.py, on small made-up files: no network, no dbt, no project run.

Run from the repository root: python -m unittest discover -s pipelines/aviation-reliability
"""

import contextlib
import csv
import datetime as dt
import io
import json
import sys
import tempfile
import unittest
import urllib.error
from pathlib import Path
from unittest import mock

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))

import refresh  # noqa: E402

HEADER = ["source_period", "year", "month", "scheduled", "cancelled"]
PUBLISHED_MONTHS = refresh.months("2025-01", "2026-08")


def row(period: str, scheduled: int = 500000) -> list:
    y, m = period.split("-")
    return [period, y, str(int(m)), str(scheduled), "1000"]


def write_csv(path: Path, rows: list, header: list = HEADER) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", newline="", encoding="utf-8") as f:
        writer = csv.writer(f)
        writer.writerow(header)
        writer.writerows(rows)


def run_results(test_status: str = "pass", which: str = "build") -> dict:
    return {"args": {"which": which}, "results": [
        {"unique_id": "model.aviation_reliability.mart_month", "status": "success"},
        {"unique_id": "test.aviation_reliability.not_null_mart_month_year", "status": "pass"},
        {"unique_id": "test.aviation_reliability.mart_reconciliation", "status": test_status},
        {"unique_id": "exposure.aviation_reliability.dashboard", "status": "no-op"},
    ]}


class Fixture(unittest.TestCase):
    """A made-up project after a refresh through September 2026, and the files the page publishes."""

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        root = Path(self.tmp.name)
        self.project, self.published = root / "project", root / "published"
        self.write_run(run_results())
        self.published.mkdir()
        (self.published / "validation-summary.json").write_text(json.dumps({"dbt_data_tests": 2, "dbt_models": 1}))
        write_csv(self.published / "mart_month.csv", [row(p) for p in PUBLISHED_MONTHS])
        self.write_mart([row(p) for p in PUBLISHED_MONTHS] + [row("2026-09", 570266)])

    def tearDown(self):
        self.tmp.cleanup()

    def write_run(self, results: dict) -> None:
        path = self.project / "dbt/target/run_results.json"
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(results))

    def write_mart(self, rows: list, header: list = HEADER) -> None:
        write_csv(self.project / "data/curated/mart_month.csv", rows, header)

    def check(self, end: str = "2026-09") -> dict:
        return refresh.check(self.project, self.published, end)


class MonthsTest(unittest.TestCase):
    def test_every_month_both_ends_included_across_a_new_year(self):
        self.assertEqual(refresh.months("2025-11", "2026-02"), ["2025-11", "2025-12", "2026-01", "2026-02"])

    def test_january_2025_to_september_2026_is_21_months(self):
        self.assertEqual(len(refresh.months(refresh.START, "2026-09")), 21)

    def test_the_page_publishes_20_months(self):
        self.assertEqual(len(PUBLISHED_MONTHS), 20)


def published_through(year: int, month: int):
    """A stand-in for archive_exists: BTS has published every month up to year-month."""
    asked = []

    def exists(url: str) -> bool:
        asked.append(url.rsplit("/", 1)[1])
        y, m = url.rsplit("_", 2)[1:]
        return (int(y), int(m.removesuffix(".zip"))) <= (year, month)

    return exists, asked


class LatestMonthTest(unittest.TestCase):
    def test_finds_the_newest_archive_looking_back_from_this_month(self):
        exists, asked = published_through(2026, 9)
        self.assertEqual(refresh.latest_month(dt.date(2026, 12, 1), exists), "2026-09")
        self.assertEqual([a.split("present_")[1] for a in asked],
                         ["2026_12.zip", "2026_11.zip", "2026_10.zip", "2026_9.zip"])

    def test_looks_back_across_a_new_year(self):
        exists, _ = published_through(2026, 11)
        self.assertEqual(refresh.latest_month(dt.date(2027, 1, 5), exists), "2026-11")

    def test_stops_when_nothing_is_published_in_the_look_back(self):
        with self.assertRaises(refresh.StepFailed):
            refresh.latest_month(dt.date(2026, 12, 1), lambda url: False, look_back=6)


class ArchiveExistsTest(unittest.TestCase):
    URL = refresh.ARCHIVE.format(y=2026, m=9)

    def answer(self, code: int):
        if code == 200:
            response = mock.MagicMock(status=200)
            response.__enter__.return_value = response
            return mock.patch("urllib.request.urlopen", return_value=response)
        error = urllib.error.HTTPError(self.URL, code, "status", {}, None)
        return mock.patch("urllib.request.urlopen", side_effect=error)

    def test_a_served_archive_exists(self):
        with self.answer(200):
            self.assertTrue(refresh.archive_exists(self.URL))

    def test_404_means_not_published_yet(self):
        with self.answer(404):
            self.assertFalse(refresh.archive_exists(self.URL))

    def test_any_other_error_stops_the_run(self):
        with self.answer(503), self.assertRaises(urllib.error.HTTPError):
            refresh.archive_exists(self.URL)

    def test_a_dropped_connection_is_tried_again(self):
        import http.client
        ok = mock.MagicMock(status=200)
        ok.__enter__.return_value = ok
        dropped = http.client.RemoteDisconnected("closed")
        with mock.patch("urllib.request.urlopen", side_effect=[dropped, ok]), mock.patch("time.sleep"):
            self.assertTrue(refresh.archive_exists(self.URL))

    def test_a_connection_that_keeps_dropping_stops_the_run(self):
        import http.client
        dropped = http.client.RemoteDisconnected("closed")
        with mock.patch("urllib.request.urlopen", side_effect=dropped) as op, mock.patch("time.sleep"):
            with self.assertRaises(http.client.RemoteDisconnected):
                refresh.archive_exists(self.URL)
        self.assertEqual(op.call_count, 3)


class CheckTest(Fixture):
    def test_a_clean_refresh_passes(self):
        report = self.check()
        self.assertTrue(report["passed"])
        self.assertEqual(report["months_found"], refresh.months("2025-01", "2026-09"))
        self.assertEqual(report["published_months"],
                         {"checked": 20, "unchanged": 20, "revised": [], "same_columns": True})
        self.assertEqual(report["dbt"], {"tests_passed": 2, "tests_expected": 2, "models_built": 1,
                                         "models_expected": 1, "failed": [], "passed": True})
        self.assertEqual(report["flights"]["2026-09"], 570266)

    def test_a_month_bts_revised_fails_the_run_and_is_named(self):
        rows = [row(p, 500001 if p == "2025-03" else 500000) for p in PUBLISHED_MONTHS] + [row("2026-09")]
        self.write_mart(rows)
        report = self.check()
        self.assertFalse(report["passed"])
        self.assertEqual(report["published_months"]["revised"], ["2025-03"])
        self.assertEqual(report["published_months"]["unchanged"], 19)

    def test_a_published_month_that_disappeared_counts_as_revised(self):
        self.write_mart([row(p) for p in PUBLISHED_MONTHS if p != "2026-02"] + [row("2026-09")])
        report = self.check()
        self.assertFalse(report["passed"])
        self.assertEqual(report["published_months"]["revised"], ["2026-02"])

    def test_a_missing_new_month_fails(self):
        self.write_mart([row(p) for p in PUBLISHED_MONTHS])
        report = self.check()
        self.assertFalse(report["passed"])
        self.assertEqual(report["published_months"]["revised"], [])

    def test_changed_columns_fail(self):
        self.write_mart([row(p) + ["0"] for p in PUBLISHED_MONTHS + ["2026-09"]], HEADER + ["extra"])
        report = self.check()
        self.assertFalse(report["passed"])
        self.assertFalse(report["published_months"]["same_columns"])

    def test_a_failed_data_test_fails_and_is_named(self):
        self.write_run(run_results(test_status="fail"))
        report = self.check()
        self.assertFalse(report["passed"])
        self.assertEqual(report["dbt"]["failed"], ["test.aviation_reliability.mart_reconciliation"])

    def test_fewer_data_tests_than_published_fail(self):
        (self.published / "validation-summary.json").write_text(json.dumps({"dbt_data_tests": 3, "dbt_models": 1}))
        self.assertFalse(self.check()["passed"])

    def test_a_dbt_run_without_its_tests_fails(self):
        self.write_run(run_results(which="run"))
        self.assertFalse(self.check()["passed"])


class StageTest(Fixture):
    def test_stages_the_files_to_publish_and_the_runs_record(self):
        for src, _ in refresh.STAGED:
            if src != "data/curated/mart_month.csv":
                (self.project / src).parent.mkdir(parents=True, exist_ok=True)
                (self.project / src).write_text(src)
        report = self.check()
        out = Path(self.tmp.name) / "out"
        staged = refresh.stage(self.project, out, report)
        self.assertEqual(staged, sorted(
            [f"latest/{name}" for _, name in refresh.STAGED] + ["latest/refresh.json"]
            + ["runs/2026-09/mart_month.csv", "runs/2026-09/refresh.json"]))
        for src, name in refresh.STAGED:
            self.assertEqual((out / "latest" / name).read_bytes(), (self.project / src).read_bytes())
        self.assertEqual(json.loads((out / "runs/2026-09/refresh.json").read_text())["end"], "2026-09")
        self.assertEqual((out / "latest/refresh.json").read_bytes(), (out / "runs/2026-09/refresh.json").read_bytes())

    def test_staged_names_are_unique(self):
        names = [name for _, name in refresh.STAGED]
        self.assertEqual(len(names), len(set(names)))


class SummaryTest(Fixture):
    def test_a_passed_run_reports_the_new_month(self):
        text = refresh.summary(self.check())
        self.assertIn("Months: 21 of 21, January 2025 to 2026-09; new since the page's data: 2026-09.", text)
        self.assertIn("2 of 2 data tests passed", text)
        self.assertIn("20 of 20 unchanged", text)
        self.assertIn("2026-09: 570,266 scheduled flights.", text)
        self.assertTrue(text.rstrip().endswith("Passed: ready to publish."))

    def test_a_failed_run_names_the_revised_month(self):
        self.write_mart([row(p, 1 if p == "2025-03" else 500000) for p in PUBLISHED_MONTHS] + [row("2026-09")])
        text = refresh.summary(self.check())
        self.assertIn("revised at BTS: 2025-03", text)
        self.assertTrue(text.rstrip().endswith("Not published: see above."))


class MainTest(Fixture):
    def main(self, *args: str) -> tuple[int, str]:
        out = io.StringIO()
        with contextlib.redirect_stdout(out), contextlib.redirect_stderr(io.StringIO()):
            code = refresh.main(list(args))
        return code, out.getvalue()

    def test_rejects_a_month_before_the_pages_last_or_a_malformed_one(self):
        with mock.patch.object(refresh, "build", side_effect=AssertionError("must not run")):
            for end in ["2026-07", "2026-13", "26-09", "2026-9", "latest"]:
                with self.subTest(end=end):
                    self.assertEqual(self.main("--end", end)[0], 2)

    def test_latest_only_prints_the_month(self):
        exists, _ = published_through(2026, 9)
        with mock.patch.object(refresh, "archive_exists", exists), \
             mock.patch.object(refresh, "build", side_effect=AssertionError("must not run")):
            self.assertEqual(self.main("--latest", "--today", "2026-12-01"), (0, "2026-09\n"))

    def test_a_failed_step_exits_2(self):
        with mock.patch.object(refresh, "build", side_effect=refresh.StepFailed("ingestion failed")):
            self.assertEqual(self.main("--end", "2026-09")[0], 2)

    def run_main(self, report: dict) -> tuple[int, Path, mock.MagicMock]:
        tmp = Path(self.tmp.name)
        with mock.patch.object(refresh, "build", return_value=[]), \
             mock.patch.object(refresh, "check", return_value=report), \
             mock.patch.object(refresh, "stage", return_value=[]) as stage:
            code, _ = self.main("--end", "2026-09", "--stage", str(tmp / "out"),
                                "--summary", str(tmp / "summary.md"), "--github-output", str(tmp / "output"))
        return code, tmp, stage

    def test_a_passed_run_is_staged_and_reported(self):
        code, tmp, stage = self.run_main(self.check())
        self.assertEqual(code, 0)
        stage.assert_called_once()
        self.assertIn("Passed: ready to publish.", (tmp / "summary.md").read_text())
        self.assertEqual((tmp / "output").read_text(), "end=2026-09\n")

    def test_a_failed_check_exits_1_and_stages_nothing(self):
        self.write_run(run_results(test_status="fail"))
        code, tmp, stage = self.run_main(self.check())
        self.assertEqual(code, 1)
        stage.assert_not_called()
        self.assertIn("Not published", (tmp / "summary.md").read_text())


if __name__ == "__main__":
    unittest.main()
