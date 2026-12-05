"""Setup D's catalogue tools: the public series in catalogue.yaml, fetched from their providers.

A series is switched on for setup D when its entry in catalogue.yaml names a `reader` this module
knows. Each reader turns one provider's format into dated values, without changing them:

- bcb_sgs: Banco Central do Brasil's SGS API (JSON); the whole series in one request, or one per area.
- ons_daily_csv and ons_hourly_csv: ONS's open-data files, one semicolon-separated CSV per year with
  every subsystem, by day or by hour. The one value a reader derives is SIN, Brazil's interconnected
  grid: the four subsystems summed, for each day or hour all four have.
- epe_monthly_xlsx: EPE's consumption workbook, one sheet per series, a column per month and a row
  per area, matched by the row labels the entry lists.
- oxcgrt_compact: OxCGRT's compact subnational CSV (43 MB), one column per series.

get_series returns a series as published, or the published values combined over each day, month or
year (the mean, or for a flow such as a month's consumption the sum), and says when a period holds
fewer values than it should. Each file is downloaded once per run, however many series read it, so
every question and every setup reads the same data, and each download is recorded with its URL, size,
SHA-256 and time.

    python pipelines/ask-benchmark/catalogue.py --check   # fetch each series' latest values
"""

from __future__ import annotations

import argparse
import calendar
import csv
import datetime as dt
import hashlib
import io
import json
import re
import sys
import urllib.error
import urllib.request
import zipfile
from pathlib import Path
from typing import Callable

import yaml

HERE = Path(__file__).resolve().parent
CATALOGUE = HERE / "catalogue.yaml"
READERS = ("bcb_sgs", "ons_daily_csv", "ons_hourly_csv", "epe_monthly_xlsx", "oxcgrt_compact")
PER_AREA = {"ons_daily_csv", "ons_hourly_csv", "epe_monthly_xlsx", "oxcgrt_compact"}  # bcb_sgs is per area when the entry has codes
PERIODS = {"hourly": ("hour", "day", "month", "year"), "daily": ("day", "month", "year"), "monthly": ("month", "year")}
OWN_PERIOD = {"hourly": "hour", "daily": "day", "monthly": "month"}
AGGREGATES = {"mean", "sum"}
MAX_AREAS = 28  # every state and Brazil, so one call can compare them all
MONTHS_PT = ("JAN", "FEV", "MAR", "ABR", "MAI", "JUN", "JUL", "AGO", "SET", "OUT", "NOV", "DEZ")
BCB_FROM = dt.date(2000, 1, 1)  # SGS returns a series from its first value when asked from earlier
MONTH = re.compile(r"^(19|20)\d\d-(0[1-9]|1[0-2])$")
USER_AGENT = "felipealveslab-ask-benchmark"


class CatalogueError(ValueError):
    """A request the catalogue refuses, or a provider that failed. The message goes back to the model."""


def load(path: Path = CATALOGUE) -> list[dict]:
    """Every series in catalogue.yaml."""
    return yaml.safe_load(path.read_text(encoding="utf-8"))["series"]


def switched_on(series: list[dict]) -> list[dict]:
    """The series setup D may fetch: those whose entry names a reader this module knows."""
    return [s for s in series if s.get("reader") in READERS]


def has_areas(entry: dict) -> bool:
    return entry["reader"] in PER_AREA or "codes" in entry


def http_get(url: str) -> bytes:
    request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(request, timeout=180) as response:
        return response.read()


class Sources:
    """Downloads each URL at most once per run and records every download. Each reading of a file (a
    sheet, a column) is parsed once too, so several series can share one file."""

    def __init__(self, fetch: Callable[[str], bytes] = http_get, today: dt.date | None = None,
                 now: Callable[[], str] | None = None) -> None:
        self.fetch = fetch
        self.today = today or dt.date.today()
        self.now = now or (lambda: dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"))
        self.bodies: dict[str, bytes] = {}
        self.tables: dict[tuple[str, str], dict] = {}
        self.record: list[dict] = []

    def body(self, url: str) -> bytes:
        if url not in self.bodies:
            try:
                body = self.fetch(url)
            except urllib.error.HTTPError as e:
                raise CatalogueError(f"The provider answered HTTP {e.code} for {url}.") from e
            except (urllib.error.URLError, TimeoutError, OSError) as e:
                raise CatalogueError(f"The provider could not be reached for {url}: {e}.") from e
            self.record.append({"url": url, "bytes": len(body), "sha256": hashlib.sha256(body).hexdigest(),
                                "retrieved_at": self.now()})
            self.bodies[url] = body
        return self.bodies[url]

    def table(self, url: str, parse: Callable[[bytes], dict], part: str = "") -> dict:
        """The file at url, read by parse; part names what parse reads when series share a file."""
        if (url, part) not in self.tables:
            body = self.body(url)
            try:
                self.tables[(url, part)] = parse(body)
            except (ValueError, KeyError, TypeError, csv.Error, zipfile.BadZipFile) as e:
                raise CatalogueError(f"The file from {url} could not be read: {e}.") from e
        return self.tables[(url, part)]


# Readers: each returns {area or None: {"YYYY-MM-DD": value}} --------------------------------------
def parse_bcb(body: bytes) -> dict:
    rows = json.loads(body)
    if not isinstance(rows, list):
        raise ValueError("expected a list of {data, valor}")
    out = {}
    for r in rows:
        if r.get("valor") in (None, ""):
            continue
        day, month, year = r["data"].split("/")
        out[f"{year}-{month}-{day}"] = float(r["valor"])
    return {None: out}


def _ons(body: bytes, column: str, key: Callable[[str], str]) -> dict:
    out: dict = {}
    for r in csv.DictReader(io.StringIO(body.decode("utf-8-sig", errors="replace")), delimiter=";"):
        if r[column] in (None, ""):
            continue
        out.setdefault(r["id_subsistema"].strip(), {})[key(r["din_instante"])] = float(r[column])
    subsystems = [out[k] for k in ("N", "NE", "S", "SE") if k in out]
    if len(subsystems) == 4:  # SIN: the four summed, on the days (or hours) all four have
        when = set.intersection(*(set(s) for s in subsystems))
        if when:
            out["SIN"] = {d: sum(s[d] for s in subsystems) for d in sorted(when)}
    return out


def parse_ons(body: bytes) -> dict:
    """ONS daily load: {subsystem: {"YYYY-MM-DD": MWmed}}."""
    return _ons(body, "val_cargaenergiamwmed", lambda t: t[:10])


def parse_ons_hourly(body: bytes) -> dict:
    """ONS hourly load: {subsystem: {"YYYY-MM-DD HH:00": MWmed}}."""
    return _ons(body, "val_cargaenergiahomwmed", lambda t: t[:13] + ":00")


def parse_epe(body: bytes, sheet: str) -> dict:
    """One sheet of EPE's consumption workbook: {row label: {"YYYY-MM-01": value}}. The years row
    ("2026*" while preliminary) sits right above the months row (JAN to DEZ); each area is a row."""
    from openpyxl import load_workbook  # noqa: PLC0415 (only the EPE series need it)

    book = load_workbook(io.BytesIO(body), read_only=True, data_only=True)
    if sheet not in book.sheetnames:
        raise ValueError(f"no sheet {sheet!r}")
    rows = [list(r) for r in book[sheet].iter_rows(values_only=True)]
    book.close()
    header = next((i for i, r in enumerate(rows) if i and [str(c).strip() for c in r[1:13]] == list(MONTHS_PT)), None)
    if header is None:
        raise ValueError(f"no row of months JAN to DEZ in {sheet!r}")
    years, months = rows[header - 1], rows[header]
    columns = {}
    for c in range(1, len(months)):
        month, year = str(months[c] or "").strip(), str(years[c] or "").strip().rstrip("*")
        if month in MONTHS_PT and re.fullmatch(r"(19|20)\d\d", year):
            columns[c] = f"{year}-{MONTHS_PT.index(month) + 1:02d}-01"
    out: dict = {}
    for r in rows[header + 1:]:
        label = str(r[0] or "").strip()
        values = {d: float(r[c]) for c, d in columns.items() if c < len(r) and isinstance(r[c], (int, float))}
        if label and values:
            out[label] = values
    return out


def parse_oxcgrt(body: bytes, column: str = "StringencyIndex_Average") -> dict:
    """One column of OxCGRT's compact file for Brazil's state totals: {state: {"YYYY-MM-DD": value}}."""
    out: dict = {}
    for r in csv.DictReader(io.StringIO(body.decode("utf-8-sig", errors="replace"))):
        if r["CountryCode"] != "BRA" or r["Jurisdiction"] != "STATE_TOTAL" or r[column] in (None, ""):
            continue
        d = r["Date"]
        out.setdefault(r["RegionCode"].removeprefix("BR_"), {})[f"{d[:4]}-{d[4:6]}-{d[6:]}"] = float(r[column])
    return out


def bcb_url(template: str, code: int | None, start: dt.date, end: dt.date) -> str:
    url = template.replace("{code}", str(code)) if code is not None else template
    url = url.replace("{dd/MM/yyyy}", start.strftime("%d/%m/%Y"), 1).replace("{dd/MM/yyyy}", end.strftime("%d/%m/%Y"), 1)
    if "{" in url:
        raise CatalogueError(f"Unfilled placeholder in {url}.")
    return url


def fetch(entry: dict, areas: list[str], start: dt.date, end: dt.date, sources: Sources) -> tuple[dict, list[str], list[str]]:
    """The values of each area from start to end, the URLs they came from, and the first and last
    dates the provider's files hold for those areas."""
    reader, urls, out = entry["reader"], [], {}
    if reader == "bcb_sgs":
        for area in areas or [None]:
            url = bcb_url(entry["api"], entry["codes"][area] if area else None, BCB_FROM, sources.today)
            out[area] = sources.table(url, parse_bcb)[None]
            urls.append(url)
    elif reader in ("ons_daily_csv", "ons_hourly_csv"):
        parse = parse_ons if reader == "ons_daily_csv" else parse_ons_hourly
        out = {area: {} for area in areas}
        for year in range(start.year, min(end.year, sources.today.year) + 1):  # one file per year, none ahead
            url = entry["api"].replace("{year}", str(year))
            table = sources.table(url, parse)
            for area in areas:
                out[area].update(table.get(area, {}))
            urls.append(url)
    elif reader == "epe_monthly_xlsx":
        sheet = entry["sheet"]
        table = sources.table(entry["api"], lambda body: parse_epe(body, sheet), part=sheet)
        out = {area: table.get(entry["labels"][area], {}) for area in areas}
        urls.append(entry["api"])
    elif reader == "oxcgrt_compact":
        column = entry["column"]
        table = sources.table(entry["api"], lambda body: parse_oxcgrt(body, column), part=column)
        out = {area: table.get(area, {}) for area in areas}
        urls.append(entry["api"])
    else:
        raise CatalogueError(f"No reader for {entry['id']}.")
    held = sorted(d for values in out.values() for d in values)
    lo, hi = start.isoformat(), end.isoformat()
    return {area: {d: v for d, v in values.items() if lo <= d[:10] <= hi} for area, values in out.items()}, urls, held[:1] + held[-1:]


# The two tools -------------------------------------------------------------------------------
def aggregate(entry: dict) -> str:
    return entry.get("aggregate", "mean")


SHARED = ("provider", "unit", "areas", "release_lag", "revisions", "licence", "docs")  # often the same across series


def describe(entries: list[dict]) -> dict:
    """What list_series returns. A long field that repeats an earlier series' value word for word (the
    same provider, areas or licence) says so by that series' id instead, to keep the list short."""
    first: dict[tuple[str, str], str] = {}
    series = []
    for e in entries:
        full = {"id": e["id"], "name": e["name"], "provider": e["provider"], "unit": e["unit"],
                "frequency": e["frequency"], "periods": list(PERIODS[e["frequency"]]),
                "longer_periods": f"{aggregate(e)} of the published values"
                                  + (", whole periods only" if aggregate(e) == "sum" else ""),
                **({"areas": e["areas"]} if has_areas(e) else {}),
                "release_lag": e["release_lag"], "revisions": e["revisions"], "licence": e["licence"], "docs": e["docs"]}
        out = {}
        for k, v in full.items():
            key = (k, json.dumps(v, ensure_ascii=False))
            out[k] = f"the same as {first[key]}" if k in SHARED and key in first else v
            first.setdefault(key, e["id"])
        series.append(out)
    return {
        "series": series,
        "note": ("get_series fetches a series from its provider. Values are as published, or with a longer period "
                 "the published values combined as longer_periods says: the mean for levels and indices, the sum "
                 "for a flow such as a month's consumption. A field that reads 'the same as' another series "
                 "repeats that series' value."),
    }


def _label(key: str, period: str) -> str:
    """The period a dated value belongs to: keys are YYYY-MM-DD, or YYYY-MM-DD HH:00 for an hour."""
    return {"hour": key, "day": key[:10], "month": key[:7], "year": key[:4]}[period]


def _expected(label: str, frequency: str, period: str) -> int:
    """How many published values a complete period holds."""
    if period == OWN_PERIOD[frequency]:
        return 1
    if frequency == "monthly":
        return 12
    per_day = 24 if frequency == "hourly" else 1
    if period == "day":
        return per_day
    year = int(label[:4])
    days = calendar.monthrange(year, int(label[5:7]))[1] if period == "month" else 366 if calendar.isleap(year) else 365
    return days * per_day


def query(entries: dict[str, dict], sources: Sources, args: dict) -> tuple[dict, dict]:
    """get_series: (the result to store for compute, what to send back to the model)."""
    sid = args.get("series_id")
    if sid not in entries:
        raise CatalogueError(f"No series {sid!r}. Series: {', '.join(entries)}.")
    e = entries[sid]
    period = args.get("period") or OWN_PERIOD[e["frequency"]]
    if period not in PERIODS[e["frequency"]]:
        raise CatalogueError(f"{sid} is {e['frequency']}: period can be {', '.join(PERIODS[e['frequency']])}.")
    given = args.get("areas") or []
    areas = list(dict.fromkeys([given] if isinstance(given, str) else given))
    if has_areas(e):
        unknown = [a for a in areas if a not in e["areas"]]
        if not areas or unknown or len(areas) > MAX_AREAS:
            raise CatalogueError(f"{sid} is published per area: name 1 to {MAX_AREAS} of {', '.join(e['areas'])}"
                                 + (f"; unknown: {', '.join(unknown)}." if unknown else "."))
    elif areas:
        raise CatalogueError(f"{sid} is one national series: leave areas out.")
    first, last = args.get("start_month") or "", args.get("end_month") or ""
    if not MONTH.match(first) or not MONTH.match(last):
        raise CatalogueError("start_month and end_month must be 'YYYY-MM'.")
    start = dt.date(int(first[:4]), int(first[5:]), 1)
    end = dt.date(int(last[:4]), int(last[5:]), calendar.monthrange(int(last[:4]), int(last[5:]))[1])
    if end < start:
        raise CatalogueError("end_month is before start_month.")
    if start > sources.today:
        raise CatalogueError(f"{first} is after today, {sources.today.isoformat()}: nothing is published for it yet.")

    values, urls, held = fetch(e, areas, start, end, sources)
    columns = areas or ["value"]
    by_period: dict[str, dict] = {}
    for area, series in values.items():
        for day, v in series.items():
            by_period.setdefault(_label(day, period), {}).setdefault(area, []).append(v)
    combine = (lambda xs: sum(xs)) if aggregate(e) == "sum" else (lambda xs: sum(xs) / len(xs))
    rows, notes, partial = [], [], False
    for label in sorted(by_period):
        cells = by_period[label]
        missing = [a or "the series" for a in (areas or [None]) if a not in cells]
        if missing:
            notes.append(f"{label}: no value for {', '.join(missing)}, so the period is left out.")
            continue
        want = _expected(label, e["frequency"], period)
        short = sorted({len(cells[a]) for a in (areas or [None]) if len(cells[a]) < want})
        if short and aggregate(e) == "sum":  # a mean over part of a period still compares; a sum does not
            notes.append(f"{label} holds {short[0]} of {want} published values, so the period is left out: "
                         "a sum over part of it would not compare with the others.")
            partial = True
            continue
        rows.append([label, *(round(combine(cells[a]), 6) for a in (areas or [None]))])
        if short:
            notes.append(f"{label} holds {short[0]} of {want} published values.")
    if not rows and partial:
        raise CatalogueError(f"{sid} has no whole {period} from {first} to {last}. {' '.join(notes)} "
                             f"Ask with period '{OWN_PERIOD[e['frequency']]}' for the values published.")
    if not rows:
        raise CatalogueError(f"{sid} has no published values from {first} to {last}.")
    edge = "day" if e["frequency"] == "hourly" else OWN_PERIOD[e["frequency"]]  # the range is asked in whole days
    if _label(held[0], edge) > _label(start.isoformat(), edge):
        notes.insert(0, f"The values start on {held[0]}: nothing is published before it.")
    if _label(held[-1], edge) < _label(end.isoformat(), edge):
        notes.append(f"The provider publishes to {held[-1]}: nothing later yet.")
    stored = {"columns": ["period", *columns], "rows": rows}
    sent = {
        "series": sid, "provider": e["provider"], "unit": e["unit"], "period": period,
        "values": "as published" if period == OWN_PERIOD[e["frequency"]] else f"{aggregate(e)} of the published {e['frequency']} values in each {period}",
        "published_to": held[-1],
        "columns": stored["columns"], "rows": rows, "rows_stored": len(rows),
        **({"notes": notes} if notes else {}),
        "revisions": e["revisions"], "licence": e["licence"], "source": urls,
    }
    return stored, sent


def fit(sent: dict, limit: int) -> dict:
    """Shortens the rows sent to the model when the whole result would pass `limit` characters."""
    if len(json.dumps(sent, default=str)) <= limit:
        return sent
    rows = sent["rows"]
    short = {**sent, "rows": rows[:5] + rows[-5:], "rows_shown": "the first 5 and the last 5",
             "note": (f"All {len(rows)} rows are stored as {sent.get('result_id', 'this result')}: run compute on "
                      "them, or ask for a shorter range or a longer period to see every row.")}
    if "notes" in short and len(short["notes"]) > 10:
        short["notes"] = short["notes"][:10] + [f"... and {len(sent['notes']) - 10} more"]
    return short


def check(entries: list[dict], sources: Sources) -> list[dict]:
    """Fetches the last three months of each series: what --check prints."""
    end = sources.today.replace(day=1) - dt.timedelta(days=1)
    start = (end.replace(day=1) - dt.timedelta(days=60)).replace(day=1)
    out = []
    for e in entries:
        areas = list(e["areas"])[:1] if has_areas(e) else []
        args = {"series_id": e["id"], "start_month": start.strftime("%Y-%m"), "end_month": end.strftime("%Y-%m"),
                "areas": areas, "period": "month"}
        if e["reader"] == "oxcgrt_compact":  # complete in 2022 and no longer updated
            args.update(start_month="2022-10", end_month="2022-12")
        try:
            _, sent = query({e["id"]: e}, sources, args)
            out.append({"series": e["id"], "areas": areas, "last": sent["rows"][-1], "published_to": sent["published_to"]})
        except CatalogueError as err:
            out.append({"series": e["id"], "error": str(err)})
    return out


def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    p.add_argument("--check", action="store_true", help="fetch each switched-on series and print its latest values")
    a = p.parse_args(argv)
    if not a.check:
        p.print_help()
        return 0
    sources = Sources()
    results = check(switched_on(load()), sources)
    print(json.dumps({"checked": results, "downloads": sources.record}, indent=2))
    return 1 if any("error" in r for r in results) else 0


if __name__ == "__main__":
    sys.exit(main())
