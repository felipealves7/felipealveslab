"""Tests for compare_rebuild.py, on small made-up files: no network, no dbt.

Run from the repository root: python -m unittest discover -s pipelines/aviation-reliability
"""

import json
import sys
import tempfile
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))

import compare_rebuild as cr  # noqa: E402

ARCHIVES = [
    {"period": "2025-01", "sha256": "a" * 64, "bytes": 10, "last_modified": "Thu, 08 May 2025 14:59:27 GMT"},
    {"period": "2025-02", "sha256": "b" * 64, "bytes": 20, "last_modified": "Thu, 08 May 2025 14:59:27 GMT"},
]
TOTALS = [{"period": "2025-01", "scheduled": 3, "cancelled": 1}, {"period": "2025-02", "scheduled": 4, "cancelled": 0}]
MART = "source_period,year,month,scheduled\n2025-01,2025,1,3\n2025-02,2025,2,4\n"
RUN = {
    "args": {"which": "build"},
    "results": [
        {"unique_id": "model.aviation_reliability.mart_month", "status": "success"},
        {"unique_id": "test.aviation_reliability.not_null_mart_month_year", "status": "pass"},
        {"unique_id": "test.aviation_reliability.mart_reconciliation", "status": "pass"},
        {"unique_id": "exposure.aviation_reliability.dashboard", "status": "no-op"},
    ],
}


def write(path: Path, content) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(content if isinstance(content, str) else json.dumps(content, indent=2) + "\n", encoding="utf-8")


class CompareRebuildTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        root = Path(self.tmp.name)
        self.published, self.project = root / "published", root / "project"
        p, q = self.published, self.project
        write(p / "source-manifest.json", ARCHIVES)
        write(p / "validation-summary.json", {"dbt_data_tests": 2, "dbt_models": 1})
        write(p / "mart_month.csv", MART)
        write(p / "delay_histogram.csv", "bin_start,flights\n0,5\n")
        write(p / "independent-raw-totals.json", TOTALS)
        write(p / "analysis-results.json", {"jan_aug_2026": {"arrival_otp": 0.76441}})
        # A rebuild that matches: archives downloaded again (new timestamps), same bytes everywhere.
        write(q / "evidence/source-manifest.json", [{**a, "retrieved_at": "2026-11-30T20:00:00+00:00"} for a in ARCHIVES])
        write(q / "evidence/selected-manifest.json", [{"period": "2025-01", "rows": 3}, {"period": "2025-02", "rows": 4}])
        for rebuilt, published in cr.SAME_BYTES:
            write(q / rebuilt, (p / published).read_text(encoding="utf-8"))
        write(q / "dbt/target/run_results.json", RUN)

    def tearDown(self):
        self.tmp.cleanup()

    def run_compare(self):
        return cr.compare(self.project, self.published)

    def test_a_matching_rebuild_passes(self):
        r = self.run_compare()
        self.assertTrue(r["passed"], r)
        self.assertEqual((r["archives"]["matched"], r["archives"]["archives"]), (2, 2))
        self.assertEqual((r["dbt"]["tests_passed"], r["dbt"]["models_built"]), (2, 1))
        self.assertEqual(r["rows"]["rows"], 7)
        text = cr.summary(r)
        self.assertIn("Archives: 2 of 2", text)
        self.assertIn("2 of 2 data tests passed", text)
        self.assertIn("Outputs: 4 of 4", text)
        self.assertIn("Rebuilt and published files match.", text)

    def test_a_changed_archive_is_named(self):
        m = json.loads((self.project / "evidence/source-manifest.json").read_text())
        m[1]["sha256"] = "c" * 64
        write(self.project / "evidence/source-manifest.json", m)
        r = self.run_compare()
        self.assertFalse(r["passed"])
        self.assertEqual([c["period"] for c in r["archives"]["changed"]], ["2025-02"])
        self.assertIn("2025-02: different file (recorded `bbbbbbbbbbbb`, now `cccccccccccc`", cr.summary(r))

    def test_a_missing_month_fails(self):
        m = json.loads((self.project / "evidence/source-manifest.json").read_text())[:1]
        write(self.project / "evidence/source-manifest.json", m)
        r = self.run_compare()
        self.assertEqual(r["archives"]["changed"], [{"period": "2025-02", "problem": "not downloaded"}])

    def test_a_failed_data_test_fails(self):
        run = json.loads(json.dumps(RUN))
        run["results"][2]["status"] = "fail"
        write(self.project / "dbt/target/run_results.json", run)
        r = self.run_compare()
        self.assertFalse(r["dbt"]["passed"])
        self.assertEqual(r["dbt"]["failed"], ["test.aviation_reliability.mart_reconciliation"])

    def test_fewer_tests_than_recorded_fails(self):
        run = json.loads(json.dumps(RUN))
        del run["results"][2]
        write(self.project / "dbt/target/run_results.json", run)
        self.assertFalse(self.run_compare()["dbt"]["passed"])

    def test_results_from_another_dbt_command_are_refused(self):
        write(self.project / "dbt/target/run_results.json", {**RUN, "args": {"which": "docs"}})
        r = self.run_compare()
        self.assertEqual(r["dbt"]["detail"], "dbt/target/run_results.json is not from dbt build")

    def test_a_different_output_shows_its_first_differing_line(self):
        write(self.project / "data/curated/mart_month.csv", MART.replace("2025-02,2025,2,4", "2025-02,2025,2,5"))
        r = self.run_compare()
        mart = next(f for f in r["outputs"]["files"] if f["file"] == "mart_month.csv")
        self.assertFalse(mart["passed"])
        self.assertEqual(mart["detail"], "line 3: rebuilt `2025-02,2025,2,5` against published `2025-02,2025,2,4`")

    def test_a_missing_output_is_reported(self):
        (self.project / "evidence/analysis-results.json").unlink()
        r = self.run_compare()
        f = next(f for f in r["outputs"]["files"] if f["file"] == "analysis-results.json")
        self.assertEqual(f["detail"], "the rebuild wrote no evidence/analysis-results.json")

    def test_a_different_row_count_fails(self):
        write(self.project / "evidence/selected-manifest.json", [{"period": "2025-01", "rows": 3}, {"period": "2025-02", "rows": 5}])
        r = self.run_compare()
        self.assertEqual(r["rows"]["differ"], [{"period": "2025-02", "rebuilt": 5, "recorded": 4}])

    def test_main_writes_the_summary_and_report_and_exits_on_the_result(self):
        out = Path(self.tmp.name)
        args = ["--project-dir", str(self.project), "--published-dir", str(self.published),
                "--summary", str(out / "summary.md"), "--report", str(out / "report.json")]
        self.assertEqual(cr.main(args), 0)
        self.assertIn("### Flight project rebuild", (out / "summary.md").read_text())
        self.assertTrue(json.loads((out / "report.json").read_text())["passed"])
        (self.project / "dbt/target/run_results.json").unlink()
        self.assertEqual(cr.main(args), 1)

    def test_the_real_files_are_where_the_comparison_looks(self):
        for _, published in cr.SAME_BYTES:
            self.assertTrue((cr.PUBLISHED / published).is_file(), published)
        self.assertTrue((cr.PUBLISHED / "source-manifest.json").is_file())
        self.assertEqual(json.loads((cr.PUBLISHED / "validation-summary.json").read_text())["dbt_data_tests"], 92)


if __name__ == "__main__":
    unittest.main()
