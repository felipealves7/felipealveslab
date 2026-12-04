"""The saved December run marks the same today: score.py on data/ask-benchmark/2026-12/run.jsonl, with
that run's own keys, gives the totals saved in run.rescored.json. Nothing is written."""

import json
import sys
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))

import score  # noqa: E402
from run import apply_references, load_questions  # noqa: E402

RUN = HERE.parents[1] / "data" / "ask-benchmark" / "2026-12" / "run.jsonl"
FIELDS = ("answers", "errors", "right", "right_dev", "right_heldout", "same_across_runs", "over_refusals")


class SavedRunTest(unittest.TestCase):
    def test_the_december_run_marks_as_saved(self):
        questions = load_questions()
        apply_references(questions, json.loads(RUN.with_suffix(".references.json").read_text()))
        result = score.score(RUN, questions)
        saved = json.loads((RUN.parent / "run.rescored.json").read_text())
        for setup in "ABCD":
            for field in FIELDS:
                self.assertEqual(result["setups"][setup].get(field, 0), saved["setups"][setup].get(field, 0), f"{setup} {field}")

    def test_the_two_markings_differ_only_on_d07_and_d09(self):
        first = json.loads((RUN.parent / "run.scores.json").read_text())
        again = json.loads((RUN.parent / "run.rescored.json").read_text())
        key = lambda d: (d["setup"], d["question"], d["run"])  # noqa: E731
        before = {key(d): d["right"] for d in first["details"]}
        after = {key(d): d["right"] for d in again["details"]}
        self.assertEqual(before.keys(), after.keys())
        changed = {k for k in before if before[k] != after[k]}
        self.assertTrue(changed)
        self.assertEqual({k[1] for k in changed}, {"D07", "D09"})
        self.assertTrue(all(before[k] and not after[k] for k in changed))


if __name__ == "__main__":
    unittest.main()
