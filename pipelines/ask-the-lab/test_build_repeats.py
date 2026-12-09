"""The governed build repeats on any machine only if DuckDB adds every sum in one order.

    python -m unittest discover -s pipelines/ask-the-lab
"""

from __future__ import annotations

import unittest
from pathlib import Path

import yaml

PROFILES = Path(__file__).resolve().parents[1] / "semantic-layer" / "profiles.yml"


class OneThread(unittest.TestCase):
    def test_duckdb_runs_on_one_thread(self):
        local = yaml.safe_load(PROFILES.read_text(encoding="utf-8"))["lab"]["outputs"]["local"]
        self.assertEqual(
            (local.get("settings") or {}).get("threads"),
            1,
            "DuckDB must run on one thread: on several, a sum's parts add in whatever order they finish, "
            "and build_governed.py --check fails on another machine.",
        )


if __name__ == "__main__":
    unittest.main()
