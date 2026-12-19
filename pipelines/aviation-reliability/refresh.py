"""Monthly refresh of the flight project: every month from January 2025 to the latest one BTS publishes.

Runs the project's own steps (pipelines/aviation-reliability/project/) with the end month passed through,
checks the result, and stages the files the flight-runs branch publishes:

    python pipelines/aviation-reliability/refresh.py                  # through the latest month BTS publishes
    python pipelines/aviation-reliability/refresh.py --end 2026-09    # through a given month
    python pipelines/aviation-reliability/refresh.py --stage DIR      # also copy the files to publish into DIR
    python pipelines/aviation-reliability/refresh.py --latest         # only print the latest month BTS publishes

Checks, on top of the project's own (its export step asserts every month's raw-CSV totals equal dbt's):
- every dbt model built and every data test passed;
- the months the Lab page publishes, January 2025 to August 2026, against data/aviation-reliability/mart_month.csv.
  A month that differs is reported by name as a BTS revision and fails the run, so nothing revised is
  published unseen.

Exit codes: 0 passed; 1 a check failed; 2 a step failed (its log is in project/evidence/).
"""

from __future__ import annotations

import argparse
import csv
import datetime as dt
import http.client
import json
import os
import re
import shutil
import subprocess
import sys
import time
import tempfile
import time
import urllib.error
import urllib.request
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[1]
PROJECT = HERE / "project"
PUBLISHED = REPO / "data/aviation-reliability"
START = "2025-01"
ARCHIVE = "https://transtats.bts.gov/PREZIP/On_Time_Reporting_Carrier_On_Time_Performance_1987_present_{y}_{m}.zip"

# Staged for the flight-runs branch: file in the project -> name on the branch.
STAGED = [
    ("tableau/aviation-reliability-route-month.csv", "aviation-reliability-route-month.csv"),
    ("data/curated/mart_month.csv", "mart_month.csv"),
    ("data/curated/mart_airport_month.csv", "mart_airport_month.csv"),
    ("data/curated/delay_histogram.csv", "delay_histogram.csv"),
    ("evidence/source-manifest.json", "source-manifest.json"),
]


class StepFailed(Exception):
    pass


def month_label(year: int, month: int) -> str:
    return f"{year}-{month:02d}"


def previous(year: int, month: int) -> tuple[int, int]:
    return (year, month - 1) if month > 1 else (year - 1, 12)


def months(start: str, end: str) -> list[str]:
    """Every month from start to end, both included, as YYYY-MM."""
    y, m = map(int, start.split("-"))
    ey, em = map(int, end.split("-"))
    out = []
    while (y, m) <= (ey, em):
        out.append(month_label(y, m))
        y, m = (y, m + 1) if m < 12 else (y + 1, 1)
    return out


def archive_exists(url: str, attempts: int = 3, pause: float = 5.0) -> bool:
    """True when BTS serves the archive, False when it answers 404. Anything else is an error.

    A dropped connection is tried again, up to `attempts` times; an HTTP error status is not."""
    request = urllib.request.Request(url, method="HEAD")
    for attempt in range(1, attempts + 1):
        try:
            with urllib.request.urlopen(request, timeout=60) as response:
                return response.status == 200
        except urllib.error.HTTPError as e:
            if e.code == 404:
                return False
            raise
        except (http.client.HTTPException, OSError):
            if attempt == attempts:
                raise
            time.sleep(pause * attempt)
    return False


def latest_month(today: dt.date, exists=None, look_back: int = 6) -> str:
    """The newest month whose archive BTS publishes, looking back from today's month."""
    exists = exists or archive_exists
    y, m = today.year, today.month
    for _ in range(look_back):
        if exists(ARCHIVE.format(y=y, m=m)):
            return month_label(y, m)
        y, m = previous(y, m)
    raise StepFailed(f"no BTS archive found in the {look_back} months up to {month_label(today.year, today.month)}")


def run_step(name: str, args: list[str], env: dict | None = None) -> dict:
    """One project step, logged to project/evidence/<name>.log as reproduce.py does."""
    started = time.monotonic()
    (PROJECT / "evidence").mkdir(exist_ok=True)
    with (PROJECT / "evidence" / f"{name}.log").open("w") as log:
        proc = subprocess.run([sys.executable, *args], cwd=PROJECT, env=env, stdout=log, stderr=subprocess.STDOUT)
    step = {"step": name, "exit_code": proc.returncode, "seconds": round(time.monotonic() - started, 1)}
    print(name, proc.returncode, flush=True)
    if proc.returncode:
        raise StepFailed(f"{name} failed; see pipelines/aviation-reliability/project/evidence/{name}.log")
    return step


def build(end: str) -> list[dict]:
    """The project's own steps, January 2025 to `end`, in a temporary DuckDB database."""
    steps = [run_step("download", ["scripts/download.py", "--start", START, "--end", end]),
             run_step("ingestion", ["scripts/ingest.py"])]
    with tempfile.TemporaryDirectory(prefix="aviation-refresh-") as tmp:
        env = os.environ.copy()
        env["AVIATION_DB"] = str(Path(tmp) / "aviation.duckdb")
        steps += [run_step("dbt-build", ["scripts/dbt_run.py", "build", "--full-refresh"], env),
                  run_step("analysis-run", ["scripts/export_analyze.py"], env),
                  run_step("pytest", ["-m", "pytest", "tests", "-q"], env),
                  run_step("incremental-validation", ["scripts/test_incremental.py"], env),
                  run_step("tableau", ["tableau/prepare_upload.py"], env)]
    return steps


def read_rows(path: Path) -> dict[str, list[str]]:
    with path.open(newline="", encoding="utf-8") as f:
        reader = csv.reader(f)
        header = next(reader)
        key = header.index("source_period")
        return {"__header__": header, **{row[key]: row for row in reader}}


def check(project: Path, published: Path, end: str) -> dict:
    """The refresh's own checks, reading files only."""
    report: dict = {"end": end, "months": months(START, end)}
    run = json.loads((project / "dbt/target/run_results.json").read_text())
    tests = [r for r in run["results"] if r["unique_id"].startswith("test.")]
    models = [r for r in run["results"] if r["unique_id"].startswith("model.")]
    expected = json.loads((published / "validation-summary.json").read_text())
    report["dbt"] = {"tests_passed": sum(r["status"] == "pass" for r in tests), "tests_expected": expected["dbt_data_tests"],
                     "models_built": sum(r["status"] == "success" for r in models), "models_expected": expected["dbt_models"],
                     "failed": [r["unique_id"] for r in tests + models if r["status"] not in ("pass", "success")]}
    report["dbt"]["passed"] = (run.get("args", {}).get("which") == "build" and not report["dbt"]["failed"]
                               and report["dbt"]["tests_passed"] == expected["dbt_data_tests"]
                               and report["dbt"]["models_built"] == expected["dbt_models"])
    new = read_rows(project / "data/curated/mart_month.csv")
    old = read_rows(published / "mart_month.csv")
    same_header = new["__header__"] == old["__header__"]
    revised = [p for p in old if p != "__header__" and new.get(p) != old[p]]
    covered = sorted(p for p in new if p != "__header__")
    report["months_found"] = covered
    report["published_months"] = {"checked": len(old) - 1, "unchanged": len(old) - 1 - len(revised), "revised": revised,
                                  "same_columns": same_header}
    scheduled = new["__header__"].index("scheduled")
    report["flights"] = {p: int(float(new[p][scheduled])) for p in covered}
    report["passed"] = (report["dbt"]["passed"] and same_header and not revised and covered == report["months"])
    return report


def stage(project: Path, out: Path, report: dict) -> list[str]:
    """Copies the files to publish into `out`: latest/ and runs/<end>/ (the run record only)."""
    latest, record = out / "latest", out / "runs" / report["end"]
    latest.mkdir(parents=True, exist_ok=True)
    record.mkdir(parents=True, exist_ok=True)
    for src, name in STAGED:
        shutil.copyfile(project / src, latest / name)
    text = json.dumps(report, indent=2) + "\n"
    (latest / "refresh.json").write_text(text)
    (record / "refresh.json").write_text(text)
    shutil.copyfile(project / "data/curated/mart_month.csv", record / "mart_month.csv")
    return sorted(str(p.relative_to(out)) for p in out.rglob("*") if p.is_file())


def mark(ok: bool) -> str:
    return "✅" if ok else "❌"


def summary(report: dict) -> str:
    d, p = report["dbt"], report["published_months"]
    new_months = [m for m in report["months_found"] if m > "2026-08"]
    lines = [f"### Flight refresh through {report['end']}", "",
             f"- {mark(report['months_found'] == report['months'])} Months: {len(report['months_found'])} of "
             f"{len(report['months'])}, January 2025 to {report['end']}"
             + (f"; new since the page's data: {', '.join(new_months)}" if new_months else "") + ".",
             f"- {mark(d['passed'])} dbt build: {d['models_built']} of {d['models_expected']} models built, "
             f"{d['tests_passed']} of {d['tests_expected']} data tests passed."]
    lines += [f"  - failed: `{u}`" for u in d["failed"]]
    lines.append(f"- {mark(not p['revised'] and p['same_columns'])} Months already published: {p['unchanged']} of "
                 f"{p['checked']} unchanged since 30 October 2026.")
    lines += [f"  - revised at BTS: {m}" for m in p["revised"]]
    for m in new_months:
        lines.append(f"- {m}: {report['flights'][m]:,} scheduled flights.")
    lines += ["", "Passed: ready to publish." if report["passed"] else "Not published: see above.", ""]
    return "\n".join(lines)


def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    p.add_argument("--end", help="last month to include, YYYY-MM (default: the latest BTS publishes)")
    p.add_argument("--stage", type=Path, help="copy the files to publish into this folder")
    p.add_argument("--summary", type=Path, help="append the Markdown summary to this file")
    p.add_argument("--github-output", type=Path, help="write end=YYYY-MM to this file")
    p.add_argument("--latest", action="store_true", help="only print the latest month BTS publishes")
    p.add_argument("--today", type=dt.date.fromisoformat, default=dt.date.today(), help=argparse.SUPPRESS)
    a = p.parse_args(argv)
    try:
        if a.latest:
            print(latest_month(a.today))
            return 0
        end = a.end or latest_month(a.today)
        if not re.fullmatch(r"20\d\d-(0[1-9]|1[0-2])", end) or end < "2026-08":
            raise StepFailed(f"--end must be a month from 2026-08 on, as YYYY-MM; got {end}")
        print(f"Refreshing January 2025 to {end}.", flush=True)
        steps = build(end)
    except StepFailed as e:
        print(e, file=sys.stderr)
        return 2
    report = check(PROJECT, PUBLISHED, end)
    report["steps"] = steps
    report["refreshed_at"] = dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds")
    text = summary(report)
    print(text)
    if a.summary:
        with a.summary.open("a", encoding="utf-8") as f:
            f.write(text)
    if a.github_output:
        with a.github_output.open("a", encoding="utf-8") as f:
            f.write(f"end={end}\n")
    if not report["passed"]:
        return 1
    if a.stage:
        for name in stage(PROJECT, a.stage, report):
            print("staged", name)
    return 0


if __name__ == "__main__":
    sys.exit(main())
