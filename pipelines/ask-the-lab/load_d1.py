"""Load Ask the Lab's governed rows into D1, all of a build or none of it.

    CF_ACCOUNT_ID=... CF_D1_TOKEN=... python pipelines/ask-the-lab/load_d1.py
    python pipelines/ask-the-lab/load_d1.py --dry-run     # the plan only: no network, no token

governed.sql names its two tables and its view after the build's hash, so a new build loads beside the
one visitors are reading, which nothing here touches. The loader creates the build's tables, inserts
the figures, checks them against published.json (the count of every metric), and only then creates
the view, in one statement. The Worker reads that view and nothing else, so a visitor sees the old
build or the whole new one, never part of one. A load that stops half-way leaves tables no one reads;
the next run drops them and starts again. A build that is already loaded is left as it is, so running
the loader twice changes nothing.

It runs on GitHub Actions (the ask-the-lab-load workflow), with an API token that can edit D1 and do
nothing else, kept as CF_D1_TOKEN in the d1-load environment, which only main may use. Workers Builds'
own token has no D1 permission (https://developers.cloudflare.com/workers/ci-cd/builds/configuration/#api-token).

D1's free plan allows 100,000 rows written a day, counted from 00:00 UTC, and past that it refuses
every query, the live box's included, until the count resets
(https://developers.cloudflare.com/d1/platform/pricing/). A build is about 49,500 rows, and the tables
have no index beyond their primary key, so each figure is one row written. Every run keeps a line in
lab_loads with the rows it has written, updated after each statement, so a run knows what the day's
earlier runs wrote, stopped ones included. A run loads its build only if the day's rows written stay
within SAFE_WRITES, and otherwise stops before writing a figure. The limit is the account's, and the
journal sees only this loader, so a day's writes from elsewhere show up as D1's own refusal, which the
run reports as such. A run first looks, with reads only: when the build is loaded and no old build
waits to be dropped, it writes nothing, not even its line in the journal. It drops builds older than the one
before it while the day's writes leave room for them, counted at full size, and for its own load.
The workflow also runs daily after 00:00 UTC: that run loads a build the day's budget left waiting
and drops the old builds a load left in place.
"""

from __future__ import annotations

import argparse
import json
import os
import re
import sys
import time
import tomllib
import urllib.error
import urllib.request
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[1]
GOVERNED = HERE / "governed.sql"
PUBLISHED = HERE / "published.json"
WRANGLER = REPO / "pipelines" / "ledger-api" / "wrangler.toml"
SAFE_WRITES = 90_000  # rows written in one UTC day by every run together, of D1's free 100,000
EXTRA_WRITES = 500  # beside the figures: the build's tables, its line in lab_builds, the day's journal
API = "https://api.cloudflare.com/client/v4/accounts/{account}/d1/database/{database}/query"
SETUP = (
    "Add CF_D1_TOKEN as a secret of the d1-load environment: a Cloudflare API token with one permission, "
    "Account > D1 > Edit, for this account only (pipelines/ask-the-lab/README.md has the clicks). Then run the ask-the-lab-load workflow again."
)


class DailyLimit(SystemExit):
    """D1 refused a statement because the account's rows written for the UTC day are used up."""


def is_daily_limit(text: str) -> bool:
    return "daily row write limit" in text.lower()


def statements(sql: str) -> list[str]:
    """governed.sql as statements: each ends with ';' at the end of a line, outside comments."""
    out, current = [], []
    for line in sql.splitlines():
        if not current and (not line.strip() or line.lstrip().startswith("--")):
            continue
        current.append(line)
        if line.rstrip().endswith(";") and not line.lstrip().startswith("--"):
            out.append("\n".join(current))
            current = []
    if current:
        raise SystemExit("governed.sql ends inside a statement")
    return out


class D1:
    """D1's HTTP API: one statement per request, with its rows written counted."""

    def __init__(self, account: str, database: str, token: str) -> None:
        self.url = API.format(account=account, database=database)
        self.token = token
        self.written = 0
        self.requests = 0

    def query(self, sql: str, params: list | None = None, retries: int = 3) -> list[dict]:
        body = json.dumps({"sql": sql, "params": params or []}).encode()
        for attempt in range(retries + 1):
            req = urllib.request.Request(self.url, data=body, method="POST",
                                         headers={"Authorization": f"Bearer {self.token}", "Content-Type": "application/json"})
            try:
                with urllib.request.urlopen(req, timeout=60) as res:
                    out = json.loads(res.read())
            except urllib.error.HTTPError as e:
                text = e.read().decode(errors="replace")[:400]
                if e.code in (429, 500, 502, 503, 504) and attempt < retries:
                    time.sleep(2 * (attempt + 1))
                    continue
                if e.code in (401, 403):
                    raise SystemExit(f"D1 refused the token (HTTP {e.code}). {SETUP}") from None
                if is_daily_limit(text):
                    raise DailyLimit(
                        "D1 refused the query: the Cloudflare account has used its free rows written for the UTC day. "
                        f"This run had written {self.written:,}. The build visitors read is unchanged, and the first "
                        f"run after 00:00 UTC picks up from here. D1 returned HTTP {e.code}: {text}"
                    ) from None
                raise SystemExit(f"D1 returned HTTP {e.code}: {text}") from None
            except (urllib.error.URLError, TimeoutError) as e:
                if attempt < retries:
                    time.sleep(2 * (attempt + 1))
                    continue
                raise SystemExit(f"D1 could not be reached: {e}") from None
            self.requests += 1
            if not out.get("success"):
                raise SystemExit(f"D1 refused a statement: {json.dumps(out.get('errors'))[:400]}")
            result = (out.get("result") or [{}])[0]
            self.written += int((result.get("meta") or {}).get("rows_written") or 0)
            return result.get("results") or []
        raise SystemExit("unreachable")


def old_builds(names: set[str], builds: list[str], build: str) -> tuple[set[str], list[str]]:
    """(kept, to drop): this build and the one before it stay; `builds` is newest first."""
    keep = {build, *[b for b in builds if b != build][:1]}
    found = {m.group(1) for n in names if (m := re.fullmatch(r"lab_(?:rows|values|metrics)_([0-9a-f]{12})", n))}
    return keep, sorted(found - keep)


def load(d1, stmts: list[str], published: dict, say=print) -> None:
    """Load one build through `d1` (anything with query(sql, params) and a `written` count)."""
    build = published["build"]
    values, metrics, view = f"lab_values_{build}", f"lab_metrics_{build}", f"lab_rows_{build}"

    def exists(kind: str, name: str) -> bool:
        return bool(d1.query("SELECT name FROM sqlite_master WHERE type = ?1 AND name = ?2", [kind, name]))

    def lab_names() -> set[str]:
        return {r["name"] for r in d1.query("SELECT name FROM sqlite_master WHERE name LIKE 'lab\\_%' ESCAPE '\\'")}

    def lab_builds() -> list[str]:
        return [r["build"] for r in d1.query("SELECT build FROM lab_builds ORDER BY loaded_at DESC, build")]

    started = time.monotonic()
    # Reads only, before anything is written: most days there is nothing to load and nothing to drop.
    names = lab_names()
    if view in names and "lab_builds" in names:
        keep, old = old_builds(names, lab_builds(), build)
        if not old:
            say(f"Build {build} is already loaded and visible, and no old build waits to be dropped. Nothing written.")
            return

    d1.query("CREATE TABLE IF NOT EXISTS lab_builds (build TEXT PRIMARY KEY, loaded_at TEXT NOT NULL, figures INTEGER NOT NULL)")
    d1.query("CREATE TABLE IF NOT EXISTS lab_loads (started_at TEXT PRIMARY KEY, day TEXT NOT NULL, build TEXT NOT NULL, written INTEGER NOT NULL)")
    (now,) = d1.query("SELECT strftime('%Y-%m-%dT%H:%M:%fZ', 'now') AS at, strftime('%Y-%m-%d', 'now') AS day")
    at, day = now["at"], now["day"]
    d1.query("DELETE FROM lab_loads WHERE day < date('now', '-7 days')")
    d1.query("INSERT INTO lab_loads (started_at, day, build, written) VALUES (?1, ?2, ?3, 0)", [at, day, build])

    def log() -> None:
        d1.query("UPDATE lab_loads SET written = ?1 WHERE started_at = ?2", [d1.written, at])

    def today() -> int:
        """Rows written in this UTC day by every run, this one included."""
        log()
        (row,) = d1.query("SELECT COALESCE(SUM(written), 0) AS n FROM lab_loads WHERE day = ?1", [day])
        return int(row["n"])

    # Builds older than the one before this one. Each is dropped only while the day's writes leave room
    # for it, counted at its full size, and for this run's load: D1 does not say what a DROP costs.
    keep, old = old_builds(lab_names(), lab_builds(), build)

    def drop_old(room_for: int) -> None:
        for b in list(old):
            rows = d1.query("SELECT COALESCE(MAX(figures), 0) AS n FROM lab_builds WHERE build = ?1", [b])
            if today() + int(rows[0]["n"] if rows else 0) + room_for > SAFE_WRITES:
                continue
            d1.query(f"DROP VIEW IF EXISTS lab_rows_{b}")
            d1.query(f"DROP TABLE IF EXISTS lab_values_{b}")
            d1.query(f"DROP TABLE IF EXISTS lab_metrics_{b}")
            d1.query("DELETE FROM lab_builds WHERE build = ?1", [b])
            old.remove(b)
            say(f"- Dropped build {b}.")

    loading = not exists("view", view)
    need = 0
    if loading:
        # What a stopped run left behind: tables no one reads, because the view does not exist yet.
        leftover = 0
        if exists("table", values):
            (row,) = d1.query(f"SELECT COUNT(*) AS n FROM {values}")
            leftover = int(row["n"])
        need = published["figures"] + len(published["metrics"]) + len(stmts) + EXTRA_WRITES + leftover
    drop_old(need)

    if not loading:
        say(f"Build {build} is already loaded and visible. Nothing to load.")
    else:
        written = today()
        if written + need > SAFE_WRITES:
            raise SystemExit(
                f"Build {build} was not loaded: runs on {day} (UTC) have written {written:,} rows to D1, and this load "
                f"writes about {need:,}. D1's free plan allows 100,000 a day and refuses every query past that, the live "
                "box's included. The build visitors read is unchanged; the daily run after 00:00 UTC loads this one."
            )
        d1.query(f"DROP TABLE IF EXISTS {values}")
        d1.query(f"DROP TABLE IF EXISTS {metrics}")
        for i, stmt in enumerate(stmts[:-1], 1):
            d1.query(stmt)
            log()
            if i % 25 == 0:
                say(f"- {i} of {len(stmts) - 1} statements, {d1.written:,} rows written")
        # Every figure arrived: the count of each metric, and the metrics themselves.
        got = {r["metric"]: r["n"] for r in d1.query(f"SELECT metric, COUNT(*) AS n FROM {values} GROUP BY metric")}
        if got != published["by_metric"]:
            wrong = sorted(m for m in set(got) | set(published["by_metric"]) if got.get(m) != published["by_metric"].get(m))
            raise SystemExit(f"The loaded figures do not match published.json for {', '.join(wrong)}; the build stays hidden.")
        (row,) = d1.query(f"SELECT COUNT(*) AS n FROM {metrics}")
        if row["n"] != len(published["metrics"]):
            raise SystemExit("The loaded metrics do not match published.json; the build stays hidden.")
        d1.query(stmts[-1])  # the view: one statement, and the build is visible
        d1.query("INSERT OR REPLACE INTO lab_builds (build, loaded_at, figures) VALUES (?1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), ?2)",
                 [build, published["figures"]])
        say(f"\nLoaded and checked {published['figures']:,} figures; the view {view} is live.")
        drop_old(0)

    for b in old:
        say(f"- Build {b} stays for now: dropping it could take the day's rows written past {SAFE_WRITES:,}. "
            "The daily run drops it on a day with room.")
    written = today()
    say(f"\n{getattr(d1, 'requests', 0)} requests, {d1.written:,} rows written (D1's own count; {written:,} today across runs), "
        f"{time.monotonic() - started:.0f} seconds. Builds kept: {', '.join(sorted(keep | set(old)))}.")


def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    p.add_argument("--dry-run", action="store_true", help="print the plan; send nothing")
    a = p.parse_args(argv)

    sql = GOVERNED.read_text(encoding="utf-8")
    published = json.loads(PUBLISHED.read_text(encoding="utf-8"))
    build = published["build"]
    head = re.search(r"^-- build: ([0-9a-f]{12})$", sql, re.M)
    if not head or head.group(1) != build:
        raise SystemExit("governed.sql and published.json are from different builds: run build_governed.py")
    stmts = statements(sql)
    if not stmts[-1].startswith(f"CREATE VIEW lab_rows_{build} "):
        raise SystemExit("governed.sql must end with the build's view")
    database = tomllib.loads(WRANGLER.read_text(encoding="utf-8"))["d1_databases"][0]["database_id"]
    plan = (f"Build {build}: {published['figures']:,} figures of {len(published['metrics'])} metrics in {len(stmts) - 1} statements, "
            f"then the view lab_rows_{build}, into D1 database {database}.")
    if a.dry_run:
        print(plan)
        return 0

    account, token = os.environ.get("CF_ACCOUNT_ID", ""), os.environ.get("CF_D1_TOKEN", "")
    if not account:
        raise SystemExit("CF_ACCOUNT_ID is not set: the repository secret ledger-benchmark uses.")
    if not token:
        raise SystemExit(f"CF_D1_TOKEN is not set, so nothing was loaded. {SETUP}")
    d1 = D1(account, database, token)
    print(f"### Ask the Lab: loading build {build} into D1\n\n{plan}\n")
    load(d1, stmts, published)
    return 0


if __name__ == "__main__":
    sys.exit(main())
