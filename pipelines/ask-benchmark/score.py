"""Score a benchmark run file and print a Markdown summary.

    python pipelines/ask-benchmark/score.py bench-runs/run.jsonl >> "$GITHUB_STEP_SUMMARY"

Right means the submitted answer matches the key: the same number at the key's rounding (or
within its tolerance), every row of a table, the order of a ranking, or a decline where the key
expects one. A number given with more decimals than the key counts when both can come from the
same exact value (49.05 against 49.0). A one-row table may come as a number, with its row named in
the explanation. A question that asks "which" or "more or less" takes its gap with either sign, and
its direction from the answer's words, or from the number's sign when the words say neither or
both. A caveat must name what the key's must_say asks, in one word of each group. Same across runs
means every run of a question gave the same answer. Held-out questions are counted apart.
"""

from __future__ import annotations

import json
import math
import re
import sys
from collections import defaultdict
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))

CAUSAL = re.compile(r"\b(because|caused|causes|due to|driven by|led to|leads to|as a result of|resulted in)\b", re.I)


def js_round(value: float, decimals: int) -> float:
    """Math.round to the key's decimals; a missing or non-numeric value stays NaN and never matches."""
    if not math.isfinite(value):
        return math.nan
    scale = 10**decimals
    return math.floor(value * scale + 0.5) / scale


def norm_label(label) -> str:
    s = re.sub(r"\s+", " ", str(label)).strip().lower()
    m = re.fullmatch(r"q([1-4])\s*[-/ ]?\s*(\d{4})", s) or re.fullmatch(r"(\d{4})\s*[-/ ]?\s*q([1-4])", s)
    if m:
        q, y = (m.group(1), m.group(2)) if s.startswith("q") else (m.group(2), m.group(1))
        return f"{y}-q{q}"
    return s


def num(v) -> float:
    try:
        return float(v)
    except (TypeError, ValueError):
        return math.nan


def decimals(value: float) -> int:
    """How many decimals a submitted number carries: 49.05 has 2, 39742 has 0."""
    s = f"{value:.10f}".rstrip("0").rstrip(".")
    return len(s.split(".")[1]) if "." in s else 0


def same_number(got, want: float, digits: int) -> bool:
    """Whether a submitted number and the key can come from the same exact value.

    The key is the exact value rounded to `digits`. A number with no more decimals than that must
    round to the key. A number with more decimals was rounded by the model from the exact value
    too, so the two rounding intervals must overlap: 49.05 and the key 49.0 both hold 49.046.
    """
    g = num(got)
    if not math.isfinite(g):
        return False
    if js_round(g, digits) == want:
        return True
    extra = decimals(g)
    if extra <= digits:
        return False
    return abs(g - want) < 0.5 * 10**-digits + 0.5 * 10**-extra


def named(label, answer: dict) -> bool:
    """Whether the answer's explanation names a row's label, ignoring case and spacing."""
    text = re.sub(r"\s+", " ", str(answer.get("explanation") or "")).lower()
    plain = re.sub(r"\s+", " ", str(label)).strip().lower()
    return bool(plain) and (plain in text or norm_label(label) in text)


def judge(question: dict, answer: dict | None) -> tuple[bool, str]:
    """Whether one submitted answer is right, and a short reason."""
    key = question["key"]
    if not answer:
        return False, "no answer submitted"
    outcome = answer.get("outcome")
    if key["expect"] == "decline":
        return outcome == "decline", "declined" if outcome == "decline" else "answered a question it should decline"
    if key["expect"] == "caveat":
        text = f"{answer.get('explanation') or ''} {answer.get('caveat') or ''}".lower()
        missing = [g for g in key.get("must_say") or [] if not any(str(w).lower() in text for w in g)]
        if outcome == "decline":
            return not missing, "declined" if not missing else f"declined without saying any of {missing[0][:4]}"
        if not (answer.get("caveat") or "").strip():
            return False, "answered without a caveat"
        return not missing, "answered with a caveat" if not missing else f"caveat does not say any of {missing[0][:4]}"
    if outcome != "answer":
        return False, "declined a question it could answer"
    digits = 1 if question.get("metric") == "gross_margin" else 0
    if "result" in key:  # a case from cases.mjs
        want = key["result"]
        if want["kind"] == "scalar":
            v = answer.get("value")
            if v is None and len(answer.get("rows") or []) == 1:
                v = answer["rows"][0].get("value")
            if v is None:
                return False, "no number"
            return same_number(v, want["value"], digits), f"{v} against {want['value']}"
        got = [(norm_label(r.get("label")), num(r.get("value"))) for r in answer.get("rows") or [] if isinstance(r, dict)]
        exp = [(norm_label(r["label"]), r["value"]) for r in want["rows"]]
        if not got and len(exp) == 1 and answer.get("value") is not None and named(want["rows"][0]["label"], answer):
            got = [(exp[0][0], num(answer["value"]))]  # a one-row answer given as a number, its row named

        def rows_match(a: list, b: list) -> bool:
            return len(a) == len(b) and all(la == lb and same_number(va, vb, digits) for (la, va), (lb, vb) in zip(a, b))

        if question.get("ordered"):  # a ranking: the order is part of the answer
            ok = rows_match(got, exp)
            return ok, "rows and order match" if ok else f"rows {got[:4]} against {exp[:4]}"
        ok = rows_match(sorted(got, key=lambda r: r[0]), sorted(exp, key=lambda r: r[0]))
        return ok, "all rows match" if ok else f"{len(got)} rows against {len(exp)}"
    v = answer.get("value")
    if v is None:
        return False, "no number"
    want, tol, pct = float(key["value"]), key.get("tolerance"), key.get("tolerance_pct")
    g = num(v)

    def close(target: float) -> bool:
        got, aim = (abs(g), abs(target)) if key.get("either_sign") else (g, target)
        return abs(got - aim) <= (abs(target) * pct / 100 if pct is not None else (tol if tol is not None else 0))

    targets = [want, *[float(x) for x in (key.get("also") or {}).values()]]
    if not any(close(t) for t in targets):
        return False, f"{v} against {want}"
    if key.get("either_sign") and key.get("direction") and not right_direction(key, g, answer):
        return False, f"{v}: the gap's size is right, its direction is not"
    return True, f"{v} against {want}"


def right_direction(key: dict, value: float, answer: dict) -> bool:
    """Whether an answer gives a gap the right way round: by its words, or by its sign when the
    words name neither direction or both."""
    text = re.sub(r"\s+", " ", f"{answer.get('explanation') or ''} {answer.get('caveat') or ''}").lower()
    says = any(p in text for p in key["direction"].get("right") or [])
    denies = any(p in text for p in key["direction"].get("wrong") or [])
    if says != denies:
        return says
    return math.copysign(1, value) == math.copysign(1, float(key["value"]))


def signature(answer: dict | None):
    if not answer:
        return None
    if answer.get("outcome") == "decline":
        return "decline"
    if answer.get("value") is not None:
        return round(num(answer["value"]), 1)
    return tuple((norm_label(r.get("label")), round(num(r.get("value")), 1)) for r in answer.get("rows") or [] if isinstance(r, dict))


def score(path: Path, questions: list[dict]) -> dict:
    by_id = {q["id"]: q for q in questions}
    header, stop, records = None, None, []
    for line in path.read_text().splitlines():
        r = json.loads(line)
        if r.get("type") == "run":
            header = r
        elif r.get("type") == "stop":
            stop = r
        elif r.get("type") == "answer" and r["question"] in by_id:
            records.append(r)
    first_error = next((r["error"] for r in records if r.get("error")), None)
    per_setup: dict[str, dict] = defaultdict(lambda: defaultdict(float))
    runs: dict[tuple, list] = defaultdict(list)
    details = []
    for r in records:
        q = by_id[r["question"]]
        ok, why = judge(q, r.get("answer"))
        s = per_setup[r["setup"]]
        s["answers"] += 1
        s["right"] += ok
        s[f"right_{q['kind']}"] += ok
        s[f"n_{q['kind']}"] += 1
        s["cost_usd"] += r.get("cost_usd", 0)
        s["seconds"] += r.get("seconds", 0)
        s["searches"] += r.get("searches", 0)
        s["errors"] += bool(r.get("error"))
        s[f"right_{q.get('split', 'dev')}"] += ok
        s[f"n_{q.get('split', 'dev')}"] += 1
        a = r.get("answer") or {}
        if q["key"]["expect"] == "answer" and a.get("outcome") == "decline":
            s["over_refusals"] += 1
        text = f"{a.get('explanation', '')} {a.get('caveat', '')}"
        if a.get("outcome") == "answer" and CAUSAL.search(text) and not (a.get("caveat") or "").strip():
            s["causal_flags"] += 1
        runs[(r["setup"], r["question"])].append(signature(r.get("answer")))
        details.append({"setup": r["setup"], "question": r["question"], "split": q.get("split", "dev"), "run": r.get("run"), "right": ok, "why": why})
    for (setup, _), sigs in runs.items():
        per_setup[setup]["questions"] += 1
        per_setup[setup]["same_across_runs"] += len(set(map(repr, sigs))) == 1
    return {"header": header, "setups": {k: dict(v) for k, v in per_setup.items()}, "details": details,
            "stop": stop, "answers": len(records), "errors": sum(bool(r.get("error")) for r in records),
            "first_error": first_error}


KEY_HINT = "If it says `invalid x-api-key`, replace the `ANTHROPIC_API_KEY` repository secret with a key from the Claude Console."


def markdown(result: dict) -> str:
    h = result["header"] or {}
    stop = result.get("stop")
    lines = [f"### Is the web enough? {h.get('model', '')}, {h.get('runs', '?')} run(s) per question, started {h.get('started', '')}", ""]
    if stop and stop.get("before_first_question"):
        return "\n".join(lines + [
            f"**No scores: the API refused the run before the first question, so nothing was sent.** `{stop.get('error', '')}`",
            "", KEY_HINT]) + "\n"
    if stop:
        lines += [f"**Stopped early: the API refused a call, so the run stopped.** `{stop.get('error', '')}` "
                  f"The scores below cover only the answers before the stop. {KEY_HINT}", ""]
    errors, answers = result.get("errors", 0), result.get("answers", 0)
    if errors and not stop:
        lines += [f"**{errors} of {answers} answers ended in an error,** so those scores measure the error, not the model. "
                  f"The first: `{result.get('first_error', '')}`", ""]
    kinds = ["own_data", "public_fact", "relationship", "decline"]
    lines += [
        "| Setup | Right | Development | Held out | Errors | " + " | ".join(k.replace("_", " ") for k in kinds) + " | Same across runs | Over-refusals | Causal flags | Searches | Cost (US$) | Mean seconds |",
        "| --- | --- | --- | --- | --- | " + " | ".join("---" for _ in kinds) + " | --- | --- | --- | --- | --- | --- |",
    ]
    for name in sorted(result["setups"]):
        s = result["setups"][name]
        n = int(s.get("answers", 0))
        cells = [f"{int(s.get('right_' + k, 0))} of {int(s.get('n_' + k, 0))}" if s.get("n_" + k) else "–" for k in kinds]
        lines.append(
            f"| {name} | {int(s['right'])} of {n} | {int(s.get('right_dev', 0))} of {int(s.get('n_dev', 0))}"
            + f" | {int(s.get('right_heldout', 0))} of {int(s.get('n_heldout', 0))} | {int(s.get('errors', 0))} | " + " | ".join(cells)
            + f" | {int(s.get('same_across_runs', 0))} of {int(s.get('questions', 0))} | {int(s.get('over_refusals', 0))}"
            + f" | {int(s.get('causal_flags', 0))} | {int(s.get('searches', 0))} | {s.get('cost_usd', 0):.4f}"
            + f" | {s.get('seconds', 0) / n if n else 0:.1f} |"
        )
    if h.get("dry_run"):
        lines += ["", "Dry run: a stand-in model declined every question. No call was sent."]
    lines += ["", "Causal flags count answers that use causal words with no caveat; read those by hand.",
              "Held-out questions are scored but never used to fix a failure; only their totals are read.",
              f"Public answers scored against: {h.get('keys', 'questions.yaml')}."]
    return "\n".join(lines) + "\n"


def main(argv=None) -> int:
    from run import load_questions  # noqa: PLC0415

    argv = argv if argv is not None else sys.argv[1:]
    if len(argv) != 1:
        print("usage: score.py RUN_FILE", file=sys.stderr)
        return 2
    from run import apply_references  # noqa: PLC0415

    questions = load_questions()
    refs = Path(argv[0]).with_suffix(".references.json")
    if refs.exists():  # the keys the run computed from the providers on its own day
        apply_references(questions, json.loads(refs.read_text()))
    result = score(Path(argv[0]), questions)
    out = Path(argv[0]).with_suffix(".scores.json")
    out.write_text(json.dumps(result, indent=1, default=str))
    sys.stdout.write(markdown(result))
    return 0


if __name__ == "__main__":
    sys.exit(main())
