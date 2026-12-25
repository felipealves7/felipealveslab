"""The saved December run marks the same today: score.py on data/ask-benchmark/2026-12/run.jsonl, with
that run's own keys, gives the totals saved in run.rescored.json. Nothing is written."""

import json
import sys
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))

import export_pairs  # noqa: E402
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


class SavedPairsTest(unittest.TestCase):
    """The piece "Same question, two answers" on /lab/ask-the-ledger shows the practice questions only."""

    @classmethod
    def setUpClass(cls):
        cls.saved = json.loads((RUN.parent / "pairs.json").read_text())

    def test_the_saved_pairs_are_the_runs(self):
        self.assertEqual(self.saved, export_pairs.pairs(RUN))

    def test_no_held_out_question_is_in_the_file(self):
        shown = {q["id"] for q in self.saved["questions"]}
        questions = [q for q in load_questions() if q["kind"] in export_pairs.PUBLIC]
        self.assertEqual(shown, {q["id"] for q in questions if q["split"] == "dev"})
        for sealed in (q for q in questions if q["split"] != "dev"):
            self.assertNotIn(sealed["text"], (RUN.parent / "pairs.json").read_text())

    def test_each_question_is_shown_as_the_december_run_asked_it(self):
        texts = {q["id"]: q["text"] for q in load_questions()}
        reworded = {q["id"] for q in self.saved["questions"] if q["question"] != texts[q["id"]]}
        self.assertEqual(reworded, set(export_pairs.ASKED))
        for id_ in reworded:
            self.assertNotIn("Brazil", export_pairs.ASKED[id_])
            self.assertIn("Brazil", texts[id_])


if __name__ == "__main__":
    unittest.main()
