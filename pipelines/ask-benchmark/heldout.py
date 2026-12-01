"""The held-out questions: drawn once at random, before any failure was read, and never used to fix one.

Failures in the development questions are what Ask the Lab is improved on. The held-out questions
are scored in every run, but only their totals are read, so a later rerun can tell a real
improvement from one fitted to the questions it was fixed on.

The draw takes about a third of each kind of question (own data, decline, caveat, public fact,
relationship), by families: questions that differ only in the month, the day or the place share a
family and are held out together, so no held-out question has a twin among the development ones.

    python pipelines/ask-benchmark/heldout.py     # print the draw for questions.yaml
"""

from __future__ import annotations

import random
import sys
from collections import defaultdict
from pathlib import Path

import yaml

HERE = Path(__file__).resolve().parent
SEED = 20261201  # the day the draw was made, before the first full run


def stratum(q: dict) -> str:
    return "caveat" if q.get("expect") == "caveat" else q["kind"]


def draw(questions: list[dict], seed: int = SEED) -> list[str]:
    """The held-out ids: per stratum, families in a seeded random order, until a third is reached."""
    rng = random.Random(seed)
    families: dict[str, dict[str, list[str]]] = defaultdict(lambda: defaultdict(list))
    for q in questions:
        families[stratum(q)][q.get("family") or q["id"]].append(q["id"])
    held = []
    for name in sorted(families):
        groups = [families[name][f] for f in sorted(families[name])]
        target = round(sum(len(g) for g in groups) / 3)
        rng.shuffle(groups)
        taken = 0
        for g in groups:
            if taken >= target:
                break
            if taken + len(g) <= target + 1:
                held += g
                taken += len(g)
    return sorted(held)


def main() -> int:
    questions = yaml.safe_load((HERE / "questions.yaml").read_text())["questions"]
    print("heldout: [" + ", ".join(draw(questions)) + "]")
    return 0


if __name__ == "__main__":
    sys.exit(main())
