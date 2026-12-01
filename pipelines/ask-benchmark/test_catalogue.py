"""Checks on catalogue.yaml, the public series setup D may fetch. It reads the file only: no call leaves CI.

Run from the repository root: python -m unittest discover -s pipelines/ask-benchmark
"""

import datetime as dt
import re
import string
import sys
import unittest
from pathlib import Path

import yaml

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))

import catalogue  # noqa: E402

FIELDS = ["id", "name", "provider", "api", "unit", "frequency", "release_lag", "revisions", "licence", "docs", "checked"]
OPTIONAL = {"codes", "reader", "areas"}
FREQUENCIES = {"daily", "monthly", "quarterly", "annual"}
PLACEHOLDERS = {"year", "code", "dd/MM/yyyy"}


def load(path: Path = HERE / "catalogue.yaml") -> list[dict]:
    return yaml.safe_load(path.read_text(encoding="utf-8"))["series"]


def placeholders(template: str) -> set[str]:
    return {name for _, name, _, _ in string.Formatter().parse(template) if name}


class CatalogueTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.series = load()

    def test_every_entry_has_every_field_and_nothing_else(self):
        self.assertTrue(self.series, "the catalogue lists at least one series")
        for s in self.series:
            with self.subTest(series=s.get("id")):
                self.assertEqual([k for k in FIELDS if k not in s], [], "missing fields")
                self.assertEqual(set(s) - set(FIELDS) - OPTIONAL, set(), "unknown fields")
                for k in FIELDS:
                    self.assertNotIn(s[k], (None, ""), k)

    def test_ids_are_unique_snake_case(self):
        ids = [s["id"] for s in self.series]
        self.assertEqual(len(ids), len(set(ids)))
        for i in ids:
            self.assertRegex(i, r"^[a-z][a-z0-9]*(_[a-z0-9]+)*$")

    def test_frequency_and_checked_date(self):
        for s in self.series:
            with self.subTest(series=s["id"]):
                self.assertIn(s["frequency"], FREQUENCIES)
                self.assertIsInstance(s["checked"], dt.date)

    def test_each_request_is_https_with_known_placeholders(self):
        for s in self.series:
            with self.subTest(series=s["id"]):
                self.assertTrue(s["api"].startswith("https://"), s["api"])
                self.assertLessEqual(placeholders(s["api"]), PLACEHOLDERS)

    def test_codes_fill_the_code_placeholder_and_nothing_else_needs_them(self):
        for s in self.series:
            with self.subTest(series=s["id"]):
                needs = "code" in placeholders(s["api"])
                self.assertEqual("codes" in s, needs)
                if needs:
                    self.assertTrue(s["codes"])
                    for area, code in s["codes"].items():
                        self.assertIsInstance(area, str)
                        self.assertIsInstance(code, int)
                    self.assertEqual(len(set(s["codes"].values())), len(s["codes"]), "one code per area")

    def test_licence_and_docs_carry_links(self):
        for s in self.series:
            with self.subTest(series=s["id"]):
                self.assertRegex(s["licence"], r"https://\S+")
                self.assertTrue(s["docs"].startswith("https://"), s["docs"])

    def test_the_regional_series_name_five_regions(self):
        regions = next(s for s in self.series if s["id"] == "bcb_ibcr_regions")
        self.assertEqual(sorted(regions["codes"]), ["CO", "N", "NE", "S", "SE"])

    def test_a_reader_is_one_catalogue_py_knows_for_a_frequency_it_reads(self):
        for s in self.series:
            if "reader" in s:
                with self.subTest(series=s["id"]):
                    self.assertIn(s["reader"], catalogue.READERS)
                    self.assertIn(s["frequency"], catalogue.PERIODS)

    def test_a_series_published_per_area_names_each_area_once(self):
        for s in self.series:
            with self.subTest(series=s["id"]):
                per_area = s.get("reader") in catalogue.PER_AREA or "codes" in s
                self.assertEqual("areas" in s, per_area)
                if per_area:
                    self.assertTrue(s["areas"])
                    for code, name in s["areas"].items():
                        self.assertRegex(code, r"^[A-Z]{1,3}$")
                        self.assertIsInstance(name, str)
                if "codes" in s:
                    self.assertEqual(list(s["areas"]), list(s["codes"]), "the same areas, in the same order")

    def test_no_secrets_in_any_request(self):
        for s in self.series:
            self.assertIsNone(re.search(r"(?i)(api[_-]?key|token|secret|password)=", s["api"]), s["id"])


if __name__ == "__main__":
    unittest.main()
