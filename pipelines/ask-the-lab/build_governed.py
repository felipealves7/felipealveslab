"""Ask the Lab v1: the governed answers, as one SQL file for D1.

Every metric v1 offers (lists.yaml: all 26 on main, the ledger's and the January lab's) is asked
through MetricFlow at every area and period the published lists allow. MetricFlow writes the SQL from
the definitions in pipelines/semantic-layer; this script only names metrics, groupings and periods, and
writes down what comes back. It computes no figure itself.

    python pipelines/ask-the-lab/build_governed.py           # write governed.sql and published.json
    python pipelines/ask-the-lab/build_governed.py --check   # exit 1 if either file is stale

Both files come out byte for byte the same on every rebuild:

- governed.sql: one table of metrics (label, definition, unit and source, once per metric), one table
  of figures (metric, grain, area and period, once per figure) and a view that joins them, so each row
  a visitor's answer reads holds its metric, grain, labels, value, unit, definition and source. Every
  name carries the build's hash, so loading a new build never touches the rows visitors are reading,
  and the view is created last: until it exists, the build is not there at all.
- published.json: the lists the Worker builds its prompt from and checks every request against, with
  the areas and periods the figures cover, the approved calculations' SQL (sql/*.sql) and the build's
  hash, so the Worker reads only the build it was deployed with.

A rebuild writes the same file on any machine: the semantic layer's DuckDB runs on one thread
(pipelines/semantic-layer/profiles.yml), so every sum adds its parts in the same order, and values
are written to 12 significant digits.
"""

from __future__ import annotations

import argparse
import calendar
import csv
import datetime as dt
import hashlib
import json
import sys
from collections import defaultdict
from decimal import Decimal
from pathlib import Path

import yaml

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[1]
LAYER = REPO / "pipelines" / "semantic-layer"
sys.path.insert(0, str(LAYER))

SQL_OUT = HERE / "governed.sql"
JSON_OUT = HERE / "published.json"
SCHEMA_VERSION = 1
CHUNK = 400  # rows per INSERT: about 40 KB, well under D1's 100 KB per statement
DIGITS = 12

# A figure, as written: metric, grain, dimension, label, period_start, period_end, period, hour, value.
Row = tuple[str, str, str, str, str, str, str, str, object]


# Periods ------------------------------------------------------------------------------------------
def month_add(month: str, n: int) -> str:
    y, m = int(month[:4]), int(month[5:7]) + n
    y, m = y + (m - 1) // 12, (m - 1) % 12 + 1
    return f"{y}-{m:02d}"


def month_list(first: str, last: str) -> list[str]:
    out, m = [], first
    while m <= last:
        out.append(m)
        m = month_add(m, 1)
    return out


def last_day(month: str) -> str:
    y, m = int(month[:4]), int(month[5:7])
    return f"{month}-{calendar.monthrange(y, m)[1]:02d}"


def ledger_period(first: str, last: str, coverage_end: str) -> tuple[str, str]:
    """A run of whole months as (grain, label): a month, a calendar quarter, a calendar year (the last
    one up to where the data ends), or any other run of months."""
    if first == last:
        return "month", first
    m1, m2 = int(first[5:7]), int(last[5:7])
    if first[:4] == last[:4]:
        if m1 % 3 == 1 and m2 == m1 + 2:
            return "quarter", f"{first[:4]}-Q{(m1 + 2) // 3}"
        if m1 == 1 and (m2 == 12 or last == coverage_end):
            return "year", first[:4]
    return "months", f"{first} to {last}"


def period_of(start: dt.date, grain: str) -> tuple[str, str, str]:
    """(first day, last day, label) of the calendar period of `grain` that starts on `start`."""
    if grain == "day":
        end = start
        label = start.isoformat()
    elif grain == "week":
        end = start + dt.timedelta(days=6)
        y, w, _ = start.isocalendar()
        label = f"{y}-W{w:02d}"
    elif grain == "month":
        end = dt.date(start.year, start.month, calendar.monthrange(start.year, start.month)[1])
        label = f"{start.year}-{start.month:02d}"
    elif grain == "quarter":
        last = start.month + 2
        end = dt.date(start.year, last, calendar.monthrange(start.year, last)[1])
        label = f"{start.year}-Q{(start.month + 2) // 3}"
    else:
        end = dt.date(start.year, 12, 31)
        label = str(start.year)
    return start.isoformat(), end.isoformat(), label


def plain(value) -> object:
    """A MetricFlow cell as a number written to DIGITS significant digits, or None."""
    if value is None:
        return None
    if isinstance(value, bool):
        raise TypeError("unexpected boolean")
    if isinstance(value, int):
        return value
    if isinstance(value, Decimal):
        value = float(value)
    if value != value:  # NaN
        return None
    v = float(f"{float(value):.{DIGITS}g}")
    return int(v) if v.is_integer() and abs(v) < 2**53 else v


def sql_text(s: str) -> str:
    return "'" + s.replace("'", "''") + "'"


def sql_value(v) -> str:
    if isinstance(v, int):
        return str(v)
    return repr(v)


# Asking MetricFlow --------------------------------------------------------------------------------
class Asker:
    """Named questions to MetricFlow, answered as rows of plain Python values."""

    def __init__(self, engine) -> None:
        self.engine = engine
        self.count = 0

    def __call__(self, metrics, group_by=(), start=None, end=None, where=None) -> list[list]:
        from metricflow.engine.metricflow_engine import MetricFlowQueryRequest  # noqa: PLC0415

        request = MetricFlowQueryRequest.create(
            metric_names=list(metrics),
            group_by_names=list(group_by),
            time_constraint_start=dt.datetime.fromisoformat(start) if start else None,
            time_constraint_end=dt.datetime.fromisoformat(end) if end else None,
            where_constraints=list(where) if where else None,
            order_by_names=list(group_by) or None,
        )
        table = self.engine.query(mf_request=request).result_df
        self.count += 1
        return [[table.get_cell_value(r, c) for c in range(table.column_count)] for r in range(table.row_count)]


def day_of(value) -> dt.date:
    return value.date() if isinstance(value, dt.datetime) else value


# The build ----------------------------------------------------------------------------------------
class Build:
    def __init__(self, lists: dict, layer) -> None:
        self.lists = lists
        self.layer = layer
        self.ask = Asker(layer._engine)
        self.rows: list[Row] = []
        self.described = {m["name"]: m for m in layer.describe_metrics()}
        missing = sorted(set(self.described) - set(lists["metrics"]))
        unknown = sorted(set(lists["metrics"]) - set(self.described))
        if missing or unknown:
            raise SystemExit(f"lists.yaml must offer every metric on main: missing {missing}, unknown {unknown}")

    def add(self, metric, grain, dimension, label, start, end, period, hour, value) -> None:
        v = plain(value)
        if v is not None:
            self.rows.append((metric, grain, dimension, str(label), start, end, period, hour, v))

    # The ledger: every run of whole months, for all companies and each company; the calendar
    # months, quarters and years for every company but one, and for each account.
    def ledger(self) -> None:
        ds = self.lists["datasets"]["ledger"]
        first, last = ds["months"]
        months = month_list(first, last)
        names = [m for m, spec in self.lists["metrics"].items() if spec["dataset"] == "ledger"]
        company = self.lists["areas"]["company"]
        companies = sorted(self.layer.dimension_values("company"))
        for i, a in enumerate(months):
            for b in months[i:]:
                grain, label = ledger_period(a, b, last)
                start, end = f"{a}-01", last_day(b)
                (row,) = self.ask(names, (), start, end)
                for name, value in zip(names, row):
                    self.add(name, grain, "all", company["all"], start, end, label, "", value)
                for r in self.ask(names, (company["group_by"],), start, end):
                    for name, value in zip(names, r[1:]):
                        if "company" in self.lists["metrics"][name]["areas"]:
                            self.add(name, grain, "company", r[0], start, end, label, "", value)
                if grain == "months":
                    continue
                for x in companies:
                    where = [f"{{{{ Dimension('{self.lists['areas']['except']['filter']}') }}}} != {sql_text(x)}"]
                    (row,) = self.ask(names, (), start, end, where)
                    for name, value in zip(names, row):
                        if "except" in self.lists["metrics"][name]["areas"]:
                            self.add(name, grain, "except", x, start, end, label, "", value)
                for name in names:
                    if "account" not in self.lists["metrics"][name]["areas"]:
                        continue
                    for acc, value in self.ask([name], (self.lists["areas"]["account"]["group_by"],), start, end):
                        if acc in self.accounts.get(name, ()):
                            self.add(name, grain, "account", acc, start, end, label, "", value)

    @property
    def accounts(self) -> dict[str, list[str]]:
        """Each simple ledger metric's own accounts, as MetricFlow lists them for that metric."""
        if not hasattr(self, "_accounts"):
            g = self.lists["areas"]["account"]["group_by"]
            self._accounts = {
                name: sorted(str(v) for v in self.layer._engine.get_dimension_values(metric_names=[name], get_group_by_values=g))
                for name, spec in self.lists["metrics"].items()
                if spec["dataset"] == "ledger" and "account" in spec["areas"]
            }
        return self._accounts

    # The power data: each metric at each grain for its years, for Brazil and by area, and by hour of
    # the day where the lists say so.
    def power(self) -> None:
        grains = self.lists["grains"]
        for name, spec in self.lists["metrics"].items():
            if spec["dataset"] != "power":
                continue
            hourly = bool(spec.get("hours"))
            for grain, (y0, y1) in spec["grains"].items():
                lo, hi = f"{y0}-01-01", f"{y1}-12-31"
                for dim in ["all", *spec["areas"]]:
                    group = [grains[grain]] + ([self.lists["areas"][dim]["group_by"]] if dim != "all" else [])
                    for hour in ([False, True] if grain in spec.get("hours", []) else [False]):
                        g = group + ([self.lists["hour_of_day"]] if hour else [])
                        if hourly:  # hourly metrics are bounded by whole days (pipelines/semantic-layer/README.md)
                            rows = self.ask([name], g, where=[f"{{{{ TimeDimension('metric_time', 'day') }}}} between '{lo}' and '{hi}'"])
                        else:
                            rows = self.ask([name], g, lo, hi)
                        for r in rows:
                            start, end, label = period_of(day_of(r[0]), grain)
                            if start < lo or end > hi:
                                continue  # a week that runs outside the years asked for
                            area = r[1] if dim != "all" else self.lists["areas"][spec["areas"][0]]["all"] if spec["areas"] else "Brazil"
                            h = f"{int(r[-2]):02d}" if hour else ""
                            self.add(name, grain, dim, area, start, end, label, h, r[-1])

    # Lineage: each metric's semantic models, their dbt models, and the sources those read --------
    def sources(self) -> dict[str, str]:
        manifest = json.loads((LAYER / "target" / "manifest.json").read_text(encoding="utf-8"))
        semantic = json.loads((LAYER / "target" / "semantic_manifest.json").read_text(encoding="utf-8"))
        nodes, sources = manifest["nodes"], manifest["sources"]
        by_alias = {n["alias"]: uid for uid, n in nodes.items() if uid.startswith("model.")}
        model_of = {s["name"]: by_alias[s["node_relation"]["alias"]] for s in semantic["semantic_models"]}
        metrics = {m["name"]: m for m in semantic["metrics"]}

        def models(name: str) -> set[str]:
            tp = metrics[name]["type_params"]
            if tp.get("metric_aggregation_params"):
                return {model_of[tp["metric_aggregation_params"]["semantic_model"]]}
            return set().union(*(models(i["name"]) for i in tp.get("metrics") or []))

        def upstream(uid: str, seen: set[str]) -> set[str]:
            for d in (nodes.get(uid) or {}).get("depends_on", {}).get("nodes", []):
                if d not in seen:
                    seen.add(d)
                    upstream(d, seen)
            return seen

        out = {}
        for name, spec in self.lists["metrics"].items():
            if spec["dataset"] == "ledger":
                out[name] = " ".join(self.lists["datasets"]["ledger"]["source"].split())
                continue
            found = sorted(s for m in models(name) for s in upstream(m, set()) if s.startswith("source."))
            parts = []
            for s in found:
                meta = sources[s]["meta"]
                licence = " ".join(meta["licence"].split()).split(",")[0].split(";")[0]
                parts.append(f"{' '.join(meta['source'].split())} ({licence})")
            # The providers first, then the tables this repository derives from them.
            parts.sort(key=lambda t: (t.startswith(("Computed by", "Derived from")), t))
            out[name] = "; ".join(parts)
        return out

    # Writing ------------------------------------------------------------------------------------
    def metric_table(self) -> list[tuple]:
        src = self.sources()
        out = []
        for name in sorted(self.lists["metrics"]):
            spec, d = self.lists["metrics"][name], self.described[name]
            synthetic = 1 if self.lists["datasets"][spec["dataset"]].get("synthetic") else 0
            out.append((name, " ".join(d["label"].split()), " ".join(d["description"].split()), spec["unit"], src[name], spec["dataset"], synthetic))
        return out

    def published(self, metrics: list[tuple], build: str) -> dict:
        lists = self.lists
        cover: dict = defaultdict(lambda: defaultdict(lambda: defaultdict(lambda: [None, None])))
        labels: dict = defaultdict(set)
        hours: dict = defaultdict(set)
        for m, grain, dim, label, start, end, _, hour, _v in self.rows:
            c = cover[m][dim][grain]
            c[0] = start if c[0] is None or start < c[0] else c[0]
            c[1] = end if c[1] is None or end > c[1] else c[1]
            labels[dim].add(label)
            if hour:
                hours[m].add(grain)

        def names(dim: str) -> dict[str, str]:
            spec = lists["areas"][dim]
            with open(REPO / spec["names"], encoding="utf-8") as f:
                table = {r[spec["id_column"]]: r[spec["name_column"]] for r in csv.DictReader(f)}
            return {code: table[code] for code in sorted(labels[dim])}

        areas = {
            "company": {"dataset": "ledger", "all": lists["areas"]["company"]["all"], "values": sorted(labels["company"])},
            "except": {"dataset": "ledger", "values": sorted(labels["except"])},
            "account": {"dataset": "ledger", "values": {a: m for m, accs in sorted(self.accounts.items()) for a in accs}},
            "subsystem": {"dataset": "power", "all": "Brazil", "values": names("subsystem")},
            "state": {"dataset": "power", "all": "Brazil", "values": names("state")},
        }
        table = {m[0]: m for m in metrics}
        out_metrics = {}
        for name, spec in lists["metrics"].items():
            _, label, definition, unit, source, dataset, synthetic = table[name]
            limits = list(spec.get("limits", []))
            if synthetic:
                limits = ["synthetic", *limits]
            out_metrics[name] = {
                "label": label, "definition": definition, "plain": spec["plain"], "say": spec["say"], "unit": unit,
                "family": spec.get("family", spec["dataset"]), "building_block": bool(spec.get("building_block")),
                "is_change": bool(spec.get("change")),
                "dataset": dataset, "synthetic": bool(synthetic), "source": source, "areas": spec["areas"],
                "coverage": {dim: {g: list(v) for g, v in sorted(gs.items())} for dim, gs in sorted(cover[name].items())},
                "hours": sorted(hours[name]),
                "limits": limits,
            }
        calcs = {}
        for path in sorted((HERE / "sql").glob("*.sql")):
            calcs[path.stem] = path.read_text(encoding="utf-8")
        return {
            "about": "Ask the Lab v1's published lists. Generated by pipelines/ask-the-lab/build_governed.py from lists.yaml and the semantic layer; do not edit.",
            "build": build,
            "view": f"lab_rows_{build}",
            "schema_version": SCHEMA_VERSION,
            "report_month": lists["report_month"],
            "datasets": {k: {"name": v["name"], "about": " ".join(v["about"].split()), "synthetic": bool(v.get("synthetic"))}
                         for k, v in lists["datasets"].items()},
            "areas": areas,
            "metrics": out_metrics,
            "limits": {k: {"text": " ".join(v["text"].split()), **({"from": v["from"]} if v.get("from") else {}),
                           **({"source": " ".join(v["source"].split())} if v.get("source") else {})}
                       for k, v in lists["limits"].items()},
            "other_factor": lists["other_factor"],
            "families": lists["families"],
            "calculations": calcs,
            "figures": len(self.rows),
        }


def render(lists: dict, layer) -> tuple[str, str, dict]:
    b = Build(lists, layer)
    b.ledger()
    b.power()
    b.rows.sort(key=lambda r: r[:6] + (r[7],))
    keys = [r[:6] + (r[7],) for r in b.rows]
    if len(set(keys)) != len(keys):
        raise SystemExit("two figures share a key")
    metrics = b.metric_table()

    digest = hashlib.sha256()
    digest.update(f"schema {SCHEMA_VERSION}\n".encode())
    for m in metrics:
        digest.update(json.dumps(m, ensure_ascii=False).encode() + b"\n")
    for r in b.rows:
        digest.update(json.dumps(r, ensure_ascii=False).encode() + b"\n")
    for path in sorted((HERE / "sql").glob("*.sql")):
        digest.update(path.read_bytes())
    build = digest.hexdigest()[:12]

    mt, vt, view = f"lab_metrics_{build}", f"lab_values_{build}", f"lab_rows_{build}"
    by_metric = defaultdict(int)
    for r in b.rows:
        by_metric[r[0]] += 1
    out = [
        "-- Ask the Lab v1: the governed answers. Generated by pipelines/ask-the-lab/build_governed.py; do not edit.",
        f"-- build: {build}",
        f"-- figures: {len(b.rows)}",
        f"-- metrics: {len(metrics)}",
        "-- Every value below was computed by MetricFlow from the metric definitions in pipelines/semantic-layer.",
        "-- The ledger's figures are synthetic data, built for the Lab. Load with pipelines/ask-the-lab/load_d1.py,",
        "-- which creates the view last, after checking that every figure arrived.",
        "-- Licences: each metric's source names its data's. The figures built on IBC-Br (Banco Central do",
        "-- Brasil) are a database derived from ODbL 1.0 data and carry ODbL 1.0; the power load figures carry",
        "-- ONS's Creative Commons Attribution licence, the stringency figures OxCGRT's CC BY 4.0, and the",
        "-- synthetic ledger's figures this repository's MIT licence. Download dates: data/power-lockdown/README.md.",
        "",
        f"CREATE TABLE {mt} (",
        "  metric TEXT PRIMARY KEY,",
        "  label TEXT NOT NULL,",
        "  definition TEXT NOT NULL,",
        "  unit TEXT NOT NULL,",
        "  source TEXT NOT NULL,",
        "  dataset TEXT NOT NULL,",
        "  synthetic INTEGER NOT NULL",
        ");",
        f"INSERT INTO {mt} (metric, label, definition, unit, source, dataset, synthetic) VALUES",
        ",\n".join("(" + ",".join([*(sql_text(x) for x in m[:6]), str(m[6])]) + ")" for m in metrics) + ";",
        "",
        f"CREATE TABLE {vt} (",
        "  metric TEXT NOT NULL,",
        "  grain TEXT NOT NULL,         -- day, week, month, quarter, year, or months: a run of whole months",
        "  dimension TEXT NOT NULL,     -- all, company, except (every company but this one), account, subsystem or state",
        "  label TEXT NOT NULL,         -- the company, account, subsystem or state; All companies or Brazil for all",
        "  period_start TEXT NOT NULL,  -- first day, YYYY-MM-DD",
        "  period_end TEXT NOT NULL,    -- last day, YYYY-MM-DD",
        "  period TEXT NOT NULL,        -- 2020-04-15, 2020-W16, 2020-04, 2020-Q2, 2020, or 2025-01 to 2025-06",
        "  hour TEXT NOT NULL,          -- 00 to 23 for one hour of the day across the period; empty for the whole period",
        "  value REAL NOT NULL,",
        "  PRIMARY KEY (metric, grain, dimension, label, period_start, period_end, hour)",
        ") WITHOUT ROWID;",
    ]
    for i in range(0, len(b.rows), CHUNK):
        chunk = b.rows[i:i + CHUNK]
        out.append(f"INSERT INTO {vt} (metric, grain, dimension, label, period_start, period_end, period, hour, value) VALUES")
        out.append(",\n".join("(" + ",".join([*(sql_text(x) for x in r[:8]), sql_value(r[8])]) + ")" for r in chunk) + ";")
    out += [
        "",
        f"CREATE VIEW {view} AS",
        "SELECT v.metric, m.label AS metric_label, v.grain, v.dimension, v.label, v.period, v.period_start, v.period_end, v.hour,",
        "       v.value, m.unit, m.definition, m.source, m.synthetic",
        f"FROM {vt} AS v JOIN {mt} AS m ON m.metric = v.metric;",
        "",
    ]
    sql = "\n".join(out)
    published = b.published(metrics, build)
    published["by_metric"] = dict(sorted(by_metric.items()))
    text = json.dumps(published, indent=1, ensure_ascii=False, sort_keys=True) + "\n"
    print(f"{len(b.rows)} figures from {b.ask.count} MetricFlow queries; build {build}", file=sys.stderr)
    return sql, text, published


def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    p.add_argument("--check", action="store_true", help="exit 1 if governed.sql or published.json differs from a fresh build")
    a = p.parse_args(argv)
    from semantic_query import SemanticLayer  # noqa: PLC0415

    lists = yaml.safe_load((HERE / "lists.yaml").read_text(encoding="utf-8"))
    sql, text, published = render(lists, SemanticLayer.open())
    if a.check:
        stale = [p.name for p, want in ((SQL_OUT, sql), (JSON_OUT, text)) if not p.exists() or p.read_text(encoding="utf-8") != want]
        if stale:
            print(f"Stale: {', '.join(stale)}. Run python pipelines/ask-the-lab/build_governed.py and commit the result.", file=sys.stderr)
            return 1
        print(f"governed.sql and published.json match a fresh build ({published['figures']} figures, build {published['build']}).")
        return 0
    SQL_OUT.write_text(sql, encoding="utf-8")
    JSON_OUT.write_text(text, encoding="utf-8")
    print(f"wrote {SQL_OUT.relative_to(REPO)} ({SQL_OUT.stat().st_size:,} bytes) and {JSON_OUT.relative_to(REPO)} ({JSON_OUT.stat().st_size:,} bytes)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
