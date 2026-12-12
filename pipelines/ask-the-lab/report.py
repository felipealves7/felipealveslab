"""Ask the Lab v1's test-run report: right out of total by kind, consistency, and every miss with its cause.

    python pipelines/ask-benchmark/score.py lab-runs/run.jsonl
    python pipelines/ask-benchmark/score.py lab-runs/oracle.jsonl
    python pipelines/ask-the-lab/report.py lab-runs
    python pipelines/ask-the-lab/report.py lab-runs --check-oracle   # CI: exit 1 unless every oracle miss is by design

Reads the scores score.py wrote next to each run file, the run files themselves (each answer keeps the
request the model built) and dev_requests.json (the request written by hand for each question). A miss
is put down to one cause:

- the router: the model's request differs from the hand-written one, or could not be read, or named
  something outside the published lists (it was refused);
- the policy: v1 answered an ambiguous question with one stated assumption, as decided, and showed the
  other reading; December's scorer still expects a decline there;
- the data: the question needs a series that is not a governed metric yet, so v1 declines it;
- the answer: the request was right and the answer still missed (none, if the oracle run is clean).
"""

from __future__ import annotations

import json
import sys
from collections import defaultdict
from pathlib import Path

HERE = Path(__file__).resolve().parent
KINDS = ["own_data", "public_fact", "relationship", "decline"]
# The series each data miss would need, for the list of candidates for the next metrics.
NEEDS = {
    "P09": "IBC-R for the Northeast region (BCB SGS 25388)",
    "P10": "IBC-R for the South region (BCB SGS 25400)",
}


def records(path: Path) -> list[dict]:
    return [r for r in map(json.loads, path.read_text(encoding="utf-8").splitlines()) if r.get("type") == "answer"]


def plain(req) -> dict:
    """A request without its empty fields, for comparing two requests."""
    if not isinstance(req, dict):
        return {}
    out = {}
    for k, v in req.items():
        if v in (None, "", [], {}):
            continue
        out[k] = plain(v) if isinstance(v, dict) else v
    out.setdefault("kind", "figure")
    return out


def differences(got: dict, want: dict) -> list[str]:
    g, w = plain(got), plain(want)
    out = []
    for k in sorted(set(g) | set(w)):
        if g.get(k) != w.get(k):
            out.append(f"{k} {json.dumps(g.get(k), ensure_ascii=False)} (hand-written: {json.dumps(w.get(k), ensure_ascii=False)})")
    return out


def cause(rec: dict, why: str, gold: dict, oracle_right: bool | None) -> tuple[str, str]:
    """(kind of cause, what happened) for one missed answer."""
    a = rec.get("answer") or {}
    if rec.get("error"):
        return "router", f"no answer: {rec['error']}"
    if a.get("outcome") == "decline" and str(a.get("explanation", "")).startswith("Ask the Lab could not answer that from its published lists"):
        msg = a["explanation"].split("published lists. ", 1)[-1].split(" Definition:")[0]
        return "router", f"request refused: {msg}"
    want = gold.get(rec["question"])
    diff = differences(rec.get("request"), want) if want is not None else []
    if a.get("assumption") and "should decline" in why:
        return "policy", "answered with one stated assumption and the other reading's figure, as decided; December's scorer expects a decline"
    if want is not None and plain(want).get("kind") == "decline" and "could answer" in why and not diff:
        need = NEEDS.get(rec["question"], "a series that is not a governed metric yet")
        return "data", f"declined: it needs {need}, which is not a governed metric yet"
    if diff:
        return "router", "; ".join(diff)
    if oracle_right is False:
        return "answer", f"the hand-written request misses too: {why}"
    return "answer", f"the request matches the hand-written one: {why}"


def check_oracle(folder: Path, gold: dict) -> int:
    """The hand-written requests through the answer code: every miss must be by design (policy or data)."""
    scores = json.loads((folder / "oracle.scores.json").read_text(encoding="utf-8"))
    runs = {(r["question"], r.get("run")): r for r in records(folder / "oracle.jsonl")}
    s = scores["setups"]["v1"]
    bad = []
    for d in scores["details"]:
        if not d["right"]:
            kind, what = cause(runs[(d["question"], d.get("run"))], d["why"], gold, None)
            print(f"- {d['question']}: {kind}: {what}")
            if kind not in ("policy", "data"):
                bad.append(d["question"])
    print(f"Oracle: {int(s['right'])} of {int(s['answers'])} right; misses not by design: {', '.join(bad) or 'none'}.")
    return 1 if bad else 0


def main(argv: list[str] | None = None) -> int:
    argv = argv if argv is not None else sys.argv[1:]
    folder = Path(argv[0] if argv else "lab-runs")
    gold = json.loads((HERE / "dev_requests.json").read_text(encoding="utf-8"))["requests"]
    if "--check-oracle" in argv:
        return check_oracle(folder, gold)
    scores = json.loads((folder / "run.scores.json").read_text(encoding="utf-8"))
    header = scores.get("header") or {}
    runs = {(r["question"], r.get("run")): r for r in records(folder / "run.jsonl")}
    usage = json.loads((folder / "run.usage.json").read_text(encoding="utf-8")) if (folder / "run.usage.json").exists() else {}
    oracle = {}
    if (folder / "oracle.scores.json").exists():
        o = json.loads((folder / "oracle.scores.json").read_text(encoding="utf-8"))
        oracle = {d["question"]: d["right"] for d in o["details"]}

    s = (scores.get("setups") or {}).get("v1", {})
    n = int(s.get("answers", 0))
    lines = [f"### Ask the Lab v1: test run, build {header.get('build', '?')}", ""]
    lines.append(f"{header.get('model', '')}, {header.get('runs', '?')} run(s) of {header.get('questions', '?')} development questions, "
                 f"started {header.get('started', '')}. Neurons used: {usage.get('neurons', 0):,.0f} of a budget of {usage.get('budget_neurons', 0):,}"
                 + (f"; stopped: {usage['stopped']}" if usage.get("stopped") else "") + ".")
    lines += ["", "| | Right | " + " | ".join(k.replace("_", " ") for k in KINDS) + " | Same across runs |",
              "| --- | --- | " + " | ".join("---" for _ in KINDS) + " | --- |"]
    cells = [f"{int(s.get('right_' + k, 0))} of {int(s.get('n_' + k, 0))}" if s.get("n_" + k) else "–" for k in KINDS]
    lines.append(f"| v1, the router | {int(s.get('right', 0))} of {n} | " + " | ".join(cells) + f" | {int(s.get('same_across_runs', 0))} of {int(s.get('questions', 0))} |")
    if oracle:
        o = json.loads((folder / "oracle.scores.json").read_text(encoding="utf-8"))["setups"]["v1"]
        oc = [f"{int(o.get('right_' + k, 0))} of {int(o.get('n_' + k, 0))}" if o.get("n_" + k) else "–" for k in KINDS]
        lines.append(f"| The hand-written requests, no model | {int(o.get('right', 0))} of {int(o.get('answers', 0))} | " + " | ".join(oc) + " | – |")

    by_q: dict[str, list] = defaultdict(list)
    for d in scores["details"]:
        by_q[d["question"]].append(d)
    misses, kinds = [], defaultdict(int)
    for q in sorted(by_q):
        for d in sorted(by_q[q], key=lambda d: d.get("run") or 0):
            if d["right"]:
                continue
            kind, what = cause(runs[(q, d.get("run"))], d["why"], gold, oracle.get(q))
            kinds[kind] += 1
            misses.append((q, d.get("run"), d["why"], kind, what))
    lines += ["", f"**Misses: {len(misses)} of {n}** ("
              + ", ".join(f"{v} {k}" for k, v in sorted(kinds.items())) + ")." if misses else "**No misses.**", ""]
    if misses:
        lines += ["| Question | Run | Scorer | Cause | What happened |", "| --- | --- | --- | --- | --- |"]
        for q, run, why, kind, what in misses:
            lines.append(f"| {q} | {run} | {why} | {kind} | {what.replace('|', '/')} |")
    varied = [q for q, ds in sorted(by_q.items()) if len({json.dumps(plain((runs.get((q, d.get('run'))) or {}).get('request')), sort_keys=True) for d in ds}) > 1]
    lines += ["", "Questions whose request changed between runs: " + (", ".join(varied) if varied else "none") + "."]
    data = sorted({q for q, *_ in misses if q in NEEDS})
    if data:
        lines += ["", "Candidates for the next metrics: " + "; ".join(f"{q} needs {NEEDS[q]}" for q in data) + "."]
    sys.stdout.write("\n".join(lines) + "\n")
    return 0


if __name__ == "__main__":
    sys.exit(main())
