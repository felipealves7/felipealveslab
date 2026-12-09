"""The benchmark's development questions for Ask the Lab's test run, as JSON.

    node pipelines/semantic-layer/export_cases.mjs > lab-runs/cases.json
    python pipelines/ask-the-lab/export_questions.py lab-runs/cases.json lab-runs/questions.json

Reads pipelines/ask-benchmark/questions.yaml with the benchmark's own loader, the case texts from the
cases file the first command writes, and keeps the development questions only: the 13 held out are
never written, so the test run cannot reach them.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / "ask-benchmark"))

from run import load_questions  # noqa: E402


def main(argv: list[str] | None = None) -> int:
    argv = argv if argv is not None else sys.argv[1:]
    if len(argv) != 2:
        print("usage: export_questions.py CASES_JSON OUT_JSON", file=sys.stderr)
        return 2
    cases = {c["id"]: c for c in json.loads(Path(argv[0]).read_text(encoding="utf-8"))}
    questions = [q for q in load_questions(cases=cases) if q["split"] == "dev"]
    out = [{"id": q["id"], "kind": q["kind"], "split": q["split"], "text": q["text"]} for q in questions]
    Path(argv[1]).parent.mkdir(parents=True, exist_ok=True)
    Path(argv[1]).write_text(json.dumps(out, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"{len(out)} development questions -> {argv[1]}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
