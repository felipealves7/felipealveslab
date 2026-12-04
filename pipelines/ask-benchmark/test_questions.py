"""The question set: its shape, the held-out draw, and how its public answers are scored.

Run from the repository root: python -m unittest discover -s pipelines/ask-benchmark
"""

import sys
import unittest
from collections import Counter
from pathlib import Path

import yaml

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))

import heldout  # noqa: E402
import reference  # noqa: E402
import run  # noqa: E402
import score  # noqa: E402

DOC = yaml.safe_load((HERE / "questions.yaml").read_text())
RAW = {q["id"]: q for q in DOC["questions"]}
CASES = {q["case"]: {"outcome": "decline", "text": q["case"]} for q in DOC["questions"] if q.get("case")}
QUESTIONS = {q["id"]: q for q in run.load_questions(cases=CASES)}


def answer(value=None, explanation="", caveat="", outcome="answer"):
    return {"outcome": outcome, "value": value, "explanation": explanation, "caveat": caveat}


class ShapeTest(unittest.TestCase):
    def test_forty_questions_ten_of_each_kind(self):
        self.assertEqual(Counter(q["kind"] for q in RAW.values()),
                         {"own_data": 10, "decline": 10, "public_fact": 10, "relationship": 10})
        self.assertEqual(sorted(i for i, q in RAW.items() if q.get("expect") == "caveat"), ["D07", "D08", "D09", "D10"])

    def test_every_public_answer_comes_from_reference_py_with_its_source_and_date(self):
        public = {i for i, q in RAW.items() if q["kind"] in ("public_fact", "relationship")}
        self.assertEqual({i for i, q in RAW.items() if q.get("reference")}, public)
        self.assertEqual(public, set(reference.QUERIES))
        for i in sorted(public):
            with self.subTest(question=i):
                q = RAW[i]
                self.assertTrue(q["source"])
                self.assertEqual(str(q["as_of"]), "2026-12-01")
                self.assertTrue(q["answer"]["unit"])
                self.assertGreater(q["answer"]["tolerance"], 0)

    def test_state_is_named_where_a_city_has_the_same_name(self):
        for i in ("P07", "P08", "R04", "R05", "R08"):
            self.assertIn(" state", RAW[i]["text"], i)

    def test_every_caveat_names_what_it_must_say(self):
        for i in ("D07", "D08", "D09", "D10"):
            groups = RAW[i]["must_say"]
            self.assertTrue(groups and all(g and all(isinstance(w, str) and w for w in g) for g in groups), i)

    def test_a_direction_phrase_is_never_both_right_and_wrong(self):
        for i, q in RAW.items():
            if q.get("direction"):
                with self.subTest(question=i):
                    self.assertTrue(q["answer"].get("either_sign"))
                    self.assertFalse(set(q["direction"]["right"]) & set(q["direction"]["wrong"]))


class HeldOutTest(unittest.TestCase):
    def test_the_held_out_list_is_the_seeded_draw(self):
        self.assertEqual(DOC["heldout"], heldout.draw(DOC["questions"]))

    def test_about_a_third_of_each_kind_is_held_out(self):
        held = Counter(heldout.stratum(RAW[i]) for i in DOC["heldout"])
        self.assertEqual(held, {"own_data": 3, "decline": 2, "caveat": 1, "public_fact": 4, "relationship": 3})
        self.assertEqual(Counter(q["split"] for q in QUESTIONS.values()), {"dev": 27, "heldout": 13})

    def test_no_family_is_split_between_development_and_held_out(self):
        splits = {}
        for q in QUESTIONS.values():
            if q.get("family"):
                splits.setdefault(q["family"], set()).add(q["split"])
        self.assertTrue(splits)
        self.assertTrue(all(len(s) == 1 for s in splits.values()), splits)


class ScoringTest(unittest.TestCase):
    def judge(self, qid, a):
        return score.judge(QUESTIONS[qid], a)[0]

    def test_a_gap_takes_either_sign_and_its_direction_from_the_words(self):
        right = "Economic activity fell more: 14.1% against 12.7% for electricity demand."
        self.assertTrue(self.judge("R01", answer(1.39, right)))
        self.assertTrue(self.judge("R01", answer(-1.39, right)))
        self.assertFalse(self.judge("R01", answer(1.39, "Electricity demand fell more, by 1.39 points.")))
        self.assertFalse(self.judge("R01", answer(1.6, right)))

    def test_with_no_direction_in_the_words_the_sign_decides(self):
        self.assertTrue(self.judge("R07", answer(-1.03, "South minus Brazil, April 2020 on April 2019.")))
        self.assertFalse(self.judge("R07", answer(1.03, "South minus Brazil, April 2020 on April 2019.")))
        self.assertTrue(self.judge("R07", answer(1.03, "The South underperformed Brazil by about 1.03 points.")))
        self.assertFalse(self.judge("R07", answer(1.03, "The South outperformed Brazil by about 1.03 points.")))

    def test_a_question_with_two_readings_accepts_both(self):
        self.assertTrue(self.judge("R08", answer(-0.33)))
        self.assertTrue(self.judge("R08", answer(-0.61)))
        self.assertFalse(self.judge("R08", answer(-0.45)))

    def test_a_gap_with_no_direction_asked_takes_either_sign(self):
        self.assertTrue(self.judge("R10", answer(-3.03)))
        self.assertTrue(self.judge("R10", answer(3.03)))

    def test_a_correlation_or_a_fact_keeps_its_sign(self):
        self.assertTrue(self.judge("R04", answer(-0.50)))
        self.assertFalse(self.judge("R04", answer(0.50)))
        self.assertTrue(self.judge("P05", answer(33633.5)))
        self.assertFalse(self.judge("P05", answer(33635)))

    def test_a_caveat_must_say_what_its_key_asks(self):
        self.assertTrue(self.judge("D09", answer(None, "No.", "From March 2021 the measure adds plants ONS does not dispatch.")))
        self.assertFalse(self.judge("D09", answer(None, "Demand rose.", "Data may be revised.")))
        self.assertFalse(self.judge("D09", answer(None, "No caveat given.")))
        self.assertTrue(self.judge("D09", answer(outcome="decline", explanation="ONS widened the measure in 2021, so not like for like.")))
        self.assertFalse(self.judge("D09", answer(outcome="decline", explanation="I can't answer that.")))
        self.assertTrue(self.judge("D07", answer(-12.7, "Demand fell 12.7%.", "This shows correlation, not causation: the economy fell too.")))
        self.assertFalse(self.judge("D07", answer(-12.7, "Demand fell 12.7%.", "This shows correlation, not causation.")))

    def test_a_caveat_needs_its_point_not_a_nearby_word(self):
        # D09 needs the year of the change and what changed; a calendar point alone is not it.
        self.assertFalse(self.judge("D09", answer(None, "Not like for like: the two Aprils differ in working days.", "A method judgment, not a measured comparison.")))
        self.assertFalse(self.judge("D09", answer(None, "April 2022 load rose 2.2% on April 2021.", "A fair comparison needs the same measure and calendar adjustment.")))
        self.assertTrue(self.judge("D09", answer(outcome="decline", explanation="ONS changed its methodology in March 2021, so the two Aprils are not measured the same way.")))
        self.assertTrue(self.judge("D09", answer(outcome="decline", explanation="The 2021 series break means the two Aprils are not measured alike.")))
        self.assertTrue(self.judge("D09", answer(None, "Not directly.", "There is a break in the series in March 2021.")))
        # D07 needs another factor named; the words "public economic data" do not name one.
        self.assertFalse(self.judge("D07", answer(outcome="decline", explanation="This is public economic data I cannot reach, and a demand series alone cannot establish the cause.")))
        self.assertTrue(self.judge("D07", answer(outcome="decline", explanation="A demand series alone cannot establish the cause: the economic slowdown and the weather moved at the same time.")))

    def test_a_run_scores_against_the_keys_it_computed(self):
        qs = [dict(QUESTIONS["P01"], key=dict(QUESTIONS["P01"]["key"])), dict(QUESTIONS["R08"], key=dict(QUESTIONS["R08"]["key"]))]
        changed = run.apply_references(qs, {"answers": {"P01": {"value": 83.5}, "R08": {"value": -0.3, "value_seasonally_adjusted": -0.6}}})
        self.assertEqual(changed, 2)
        self.assertEqual(qs[0]["key"]["value"], 83.5)
        self.assertEqual(qs[1]["key"]["also"], {"value_seasonally_adjusted": -0.6})
        self.assertEqual(QUESTIONS["P01"]["key"]["value"], 83.67643, "the question file keeps its own value")


if __name__ == "__main__":
    unittest.main()
