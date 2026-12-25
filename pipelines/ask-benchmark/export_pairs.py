"""The practice questions on public numbers, with what the web and the files answered: the "same question, two
answers" piece on /lab/ask-the-ledger.

    python pipelines/ask-benchmark/export_pairs.py     # writes data/ask-benchmark/2026-12/pairs.json

Only the practice questions are read. The held-out ones stay sealed: this script skips their answers before it
looks at them, and test_saved_runs.py checks that none is in the file. Every value, mark and sentence is the run's
own; the units are said in everyday words.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))

RUN = HERE.parents[1] / "data" / "ask-benchmark" / "2026-12" / "run.jsonl"
OUT = RUN.parent / "pairs.json"
PUBLIC = ("public_fact", "relationship")
SETUPS = {"B": "web", "D": "files"}
# Two of these questions were asked without naming the country; later runs name it (pull request #113).
ASKED = {
    "P06": "What was the average electricity demand in the Southern grid on 15 April 2020?",
    "R10": "By how many percentage points does seasonal adjustment change the measured economic growth rate between March and April 2020?",
}
UNITS = {
    "MWmed": ("{} average megawatts", 0),
    "index, 0 to 100": ("{} out of 100", 2),
    "index, 2022 = 100": ("{}, where 2022 is 100", 2),
    "percentage points": ("{} points", 2),
    "Pearson r": ("a correlation of {}", 2),
}


def say(value, unit: str) -> str:
    """A figure in the question's own unit, in everyday words: 1.386834 percentage points is "1.39 points"."""
    words, digits = UNITS[unit]
    figure = f"{abs(float(value)):,.{digits}f}"
    return words.format(f"\u2212{figure}" if float(value) < 0 else figure)


def key(id_: str, answer: dict, reference: dict) -> str:
    """The right answer in everyday words: which of the two, where the question asks it, and the seasonally adjusted
    figure too, where the marking takes either."""
    figure = say(answer["value"], answer["unit"])
    economy = reference.get("activity_change_pct")
    if id_ in ("R01", "R02"):
        return f"{'the economy' if economy < reference['load_change_pct'] else 'electricity'}, by {figure}"
    if id_ == "R03":
        return f"it fell {figure} {'less' if reference['south_load_change_pct'] > economy else 'more'}"
    adjusted = (answer.get("also") or {}).get("value_seasonally_adjusted")
    return figure if adjusted is None else f"{figure}, or \u2212{abs(adjusted):.2f} after seasonal adjustment"


def pairs(run: Path = RUN) -> dict:
    from run import apply_references, load_questions

    questions = load_questions()
    references = json.loads(run.with_suffix(".references.json").read_text())
    apply_references(questions, references)
    practice = {q["id"]: q for q in questions if q["kind"] in PUBLIC and q["split"] == "dev"}
    marks = {(d["setup"], d["question"], d["run"]): d["right"]
             for d in json.loads(run.with_suffix(".scores.json").read_text())["details"] if d["question"] in practice}
    answers: dict[tuple, dict] = {}
    for line in run.read_text().splitlines():
        row = json.loads(line)
        if row.get("question") in practice and row.get("setup") in SETUPS:
            answers[(row["setup"], row["question"], row["run"])] = row["answer"] or {}

    out = []
    for id_, q in practice.items():
        unit = q["answer"]["unit"]
        item = {"id": id_, "question": ASKED.get(id_, q["text"]), "right": key(id_, q["answer"], references["answers"][id_])}
        for setup, name in SETUPS.items():
            runs = [answers[(setup, id_, n)] for n in (1, 2, 3)]
            item[name] = {
                "said": [say(a["value"], unit) if a.get("value") is not None else "no number" for a in runs],
                "marks": [bool(marks[(setup, id_, n)]) for n in (1, 2, 3)],
                # The reason that came with the first of the three answers that gave one.
                "words": next(a["explanation"] for a in runs if a.get("explanation")),
            }
        out.append(item)
    # The question the page tells is the first one shown.
    out.sort(key=lambda item: (item["id"] != "R01", item["id"][0] != "R", item["id"]))
    return {"model": "Claude Haiku 5.5", "day": "2026-12-04", "questions": out}


if __name__ == "__main__":
    data = pairs()
    OUT.write_text(json.dumps(data, ensure_ascii=False, indent=1) + "\n")
    right = {name: sum(sum(q[name]["marks"]) for q in data["questions"]) for name in SETUPS.values()}
    print(f"{len(data['questions'])} practice questions saved: right with the web {right['web']}, with the files {right['files']}, of {3 * len(data['questions'])}")
