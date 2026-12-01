"""Compares a rebuild of the flight project with the published copies in data/aviation-reliability/.

Run it after the project's own reproduction, which downloads the 20 monthly BTS archives, ingests
them and builds and tests the dbt project:

    python pipelines/aviation-reliability/project/scripts/reproduce.py --download --skip-notebook
    python pipelines/aviation-reliability/compare_rebuild.py

It checks four things, reading files only:
- the archives: each month's ZIP has the SHA-256 and size recorded on 30 October 2026;
- the dbt build: every model built and every data test passed, as many as validation-summary.json records;
- the outputs: the rebuilt monthly table, delay bands, raw-CSV totals and analysis results are the
  published files, byte for byte;
- the selected rows: each month has the row count recorded in the independent raw-CSV totals.

Exit codes: 0 everything matched; 1 something differed or was missing.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
PROJECT = REPO / "pipelines/aviation-reliability/project"
PUBLISHED = REPO / "data/aviation-reliability"

# Rebuilt file in the project -> its published copy in data/aviation-reliability/.
SAME_BYTES = [
    ("data/curated/mart_month.csv", "mart_month.csv"),
    ("data/curated/delay_histogram.csv", "delay_histogram.csv"),
    ("evidence/independent-raw-totals.json", "independent-raw-totals.json"),
    ("evidence/analysis-results.json", "analysis-results.json"),
]


def sha256(path: Path) -> str:
    with path.open("rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()


def read_json(path: Path):
    return json.loads(path.read_text(encoding="utf-8"))


def first_difference(a: Path, b: Path) -> str:
    """The first line where two text files differ, for the report."""
    la = a.read_text(encoding="utf-8", errors="replace").splitlines()
    lb = b.read_text(encoding="utf-8", errors="replace").splitlines()
    for i, (x, y) in enumerate(zip(la, lb), start=1):
        if x != y:
            return f"line {i}: rebuilt `{x[:80]}` against published `{y[:80]}`"
    return f"rebuilt has {len(la)} lines, published has {len(lb)}"


def check_archives(project: Path, published: Path) -> dict:
    rebuilt_path = project / "evidence/source-manifest.json"
    if not rebuilt_path.is_file():
        return {"passed": False, "detail": "the rebuild wrote no evidence/source-manifest.json"}
    rebuilt = {a["period"]: a for a in read_json(rebuilt_path)}
    recorded = {a["period"]: a for a in read_json(published / "source-manifest.json")}
    changed = []
    for period, a in sorted(recorded.items()):
        b = rebuilt.get(period)
        if b is None:
            changed.append({"period": period, "problem": "not downloaded"})
        elif (b["sha256"], b["bytes"]) != (a["sha256"], a["bytes"]):
            changed.append({"period": period, "problem": "different file", "recorded_sha256": a["sha256"][:12],
                            "rebuilt_sha256": b["sha256"][:12], "rebuilt_last_modified": b.get("last_modified")})
    extra = sorted(set(rebuilt) - set(recorded))
    return {"passed": not changed and not extra, "archives": len(recorded),
            "matched": len(recorded) - len(changed), "changed": changed, "extra_periods": extra}


def check_dbt(project: Path, published: Path) -> dict:
    expected = read_json(published / "validation-summary.json")
    path = project / "dbt/target/run_results.json"
    if not path.is_file():
        return {"passed": False, "detail": "the rebuild wrote no dbt/target/run_results.json"}
    run = read_json(path)
    if run.get("args", {}).get("which") != "build":
        return {"passed": False, "detail": "dbt/target/run_results.json is not from dbt build"}
    tests = [r for r in run["results"] if r["unique_id"].startswith("test.")]
    models = [r for r in run["results"] if r["unique_id"].startswith("model.")]
    failed = [r["unique_id"] for r in tests if r["status"] != "pass"] + [r["unique_id"] for r in models if r["status"] != "success"]
    passed_tests = sum(r["status"] == "pass" for r in tests)
    built_models = sum(r["status"] == "success" for r in models)
    return {"passed": not failed and passed_tests == expected["dbt_data_tests"] and built_models == expected["dbt_models"],
            "tests_passed": passed_tests, "tests_expected": expected["dbt_data_tests"],
            "models_built": built_models, "models_expected": expected["dbt_models"], "failed": failed}


def check_files(project: Path, published: Path) -> dict:
    files = []
    for rebuilt_rel, published_rel in SAME_BYTES:
        a, b = project / rebuilt_rel, published / published_rel
        if not a.is_file():
            files.append({"file": published_rel, "passed": False, "detail": f"the rebuild wrote no {rebuilt_rel}"})
        elif sha256(a) != sha256(b):
            files.append({"file": published_rel, "passed": False, "detail": first_difference(a, b)})
        else:
            files.append({"file": published_rel, "passed": True, "sha256": sha256(a)[:12]})
    return {"passed": all(f["passed"] for f in files), "files": files}


def check_rows(project: Path, published: Path) -> dict:
    path = project / "evidence/selected-manifest.json"
    if not path.is_file():
        return {"passed": False, "detail": "the rebuild wrote no evidence/selected-manifest.json"}
    rows = {m["period"]: m["rows"] for m in read_json(path)}
    expected = {t["period"]: t["scheduled"] for t in read_json(published / "independent-raw-totals.json")}
    differ = [{"period": p, "rebuilt": rows.get(p), "recorded": n} for p, n in sorted(expected.items()) if rows.get(p) != n]
    return {"passed": not differ and set(rows) == set(expected), "months": len(expected),
            "rows": sum(rows.values()), "rows_expected": sum(expected.values()), "differ": differ}


def compare(project: Path = PROJECT, published: Path = PUBLISHED) -> dict:
    report = {"archives": check_archives(project, published), "dbt": check_dbt(project, published),
              "outputs": check_files(project, published), "rows": check_rows(project, published)}
    report["passed"] = all(part["passed"] for part in report.values())
    return report


def mark(ok: bool) -> str:
    return "✅" if ok else "❌"


def summary(report: dict) -> str:
    a, d, o, r = report["archives"], report["dbt"], report["outputs"], report["rows"]
    lines = ["### Flight project rebuild", ""]
    if "matched" in a:
        lines.append(f"- {mark(a['passed'])} Archives: {a['matched']} of {a['archives']} are the files recorded on 30 October 2026.")
        for c in a["changed"]:
            lines.append(f"  - {c['period']}: {c['problem']}"
                         + (f" (recorded `{c['recorded_sha256']}`, now `{c['rebuilt_sha256']}`, last modified {c['rebuilt_last_modified']})" if c["problem"] == "different file" else ""))
    else:
        lines.append(f"- {mark(False)} Archives: {a['detail']}.")
    if "tests_passed" in d:
        lines.append(f"- {mark(d['passed'])} dbt build: {d['models_built']} of {d['models_expected']} models built, "
                     f"{d['tests_passed']} of {d['tests_expected']} data tests passed.")
        lines += [f"  - failed: `{u}`" for u in d["failed"]]
    else:
        lines.append(f"- {mark(False)} dbt build: {d['detail']}.")
    if "rows" in r:
        lines.append(f"- {mark(r['passed'])} Rows: {r['rows']:,} of {r['rows_expected']:,} flights, in {r['months']} monthly files.")
        lines += [f"  - {x['period']}: {x['rebuilt']} rows, {x['recorded']} recorded" for x in r["differ"]]
    else:
        lines.append(f"- {mark(False)} Rows: {r['detail']}.")
    same = sum(f["passed"] for f in o["files"])
    lines.append(f"- {mark(o['passed'])} Outputs: {same} of {len(o['files'])} rebuilt files are the published ones, byte for byte.")
    for f in o["files"]:
        lines.append(f"  - {mark(f['passed'])} `{f['file']}`" + ("" if f["passed"] else f": {f['detail']}"))
    lines += ["", "Rebuilt and published files match." if report["passed"] else "The rebuild differs from the published files: see above.", ""]
    return "\n".join(lines)


def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    p.add_argument("--project-dir", type=Path, default=PROJECT)
    p.add_argument("--published-dir", type=Path, default=PUBLISHED)
    p.add_argument("--summary", type=Path, help="append the Markdown summary to this file")
    p.add_argument("--report", type=Path, help="write the full result as JSON to this file")
    a = p.parse_args(argv)
    report = compare(a.project_dir, a.published_dir)
    text = summary(report)
    print(text)
    if a.summary:
        with a.summary.open("a", encoding="utf-8") as f:
            f.write(text)
    if a.report:
        a.report.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    return 0 if report["passed"] else 1


if __name__ == "__main__":
    sys.exit(main())
