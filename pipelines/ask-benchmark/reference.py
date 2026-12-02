"""Reference answers for the public questions, computed with DuckDB SQL from the providers' files.

No answer to P01-P10 or R01-R10 is typed by hand. This file downloads the official files and computes
each answer in SQL: a second path that shares no code with catalogue.py, which setup D uses.
test_reference.py checks that the two paths agree. run.py computes the keys again for each run, so
a series revised since the questions were written (BCB revises IBC-Br with each release) is scored
against what its provider publishes on the day of the run.

    python pipelines/ask-benchmark/reference.py                         # print every answer
    python pipelines/ask-benchmark/reference.py --out references.json    # and save them
"""

from __future__ import annotations

import argparse
import datetime as dt
import hashlib
import json
import sys
import tempfile
import urllib.request
from pathlib import Path

BCB = "https://api.bcb.gov.br/dados/serie/bcdata.sgs.{code}/dados?formato=json&dataInicial=01/01/2000&dataFinal={today}"
ONS = "https://ons-aws-prod-opendata.s3.amazonaws.com/dataset/carga_energia_di/CARGA_ENERGIA_{year}.csv"
OXCGRT = "https://raw.githubusercontent.com/OxCGRT/covid-policy-dataset/main/data/OxCGRT_compact_subnational_v1.csv"
SERIES = {"ibcbr": 24363, "ibcbr_sa": 24364, "ibcr_ne": 25388, "ibcr_s": 25400}
ONS_YEARS = (2019, 2020)


def yoy(table: str, month: str, where: str = "true") -> str:
    """% change of `table`'s value from the same month a year earlier."""
    earlier = f"{int(month[:4]) - 1}{month[4:]}"
    return (f"((SELECT v FROM {table} WHERE month = DATE '{month}-01' AND {where}) / "
            f"(SELECT v FROM {table} WHERE month = DATE '{earlier}-01' AND {where}) * 100 - 100)")


def load_change(sub: str, first: str, last: str, year_before: bool = True) -> str:
    """% change of the mean daily load of `sub` (a subsystem, or SIN for all four summed) over the
    days from `first` to `last`, against the same days a year earlier."""
    table, where = ("ons_sin", "true") if sub == "SIN" else ("ons", f"sub = '{sub}'")
    y0 = lambda d: f"{int(d[:4]) - 1}{d[4:]}"  # noqa: E731
    return (f"((SELECT avg(mw) FROM {table} WHERE {where} AND day BETWEEN DATE '{first}' AND DATE '{last}') / "
            f"(SELECT avg(mw) FROM {table} WHERE {where} AND day BETWEEN DATE '{y0(first)}' AND DATE '{y0(last)}') * 100 - 100)")


NE, SOUTH = "region = 'NE'", "region = 'S'"
MONTHLY_2020 = """
    stringency AS (SELECT date_trunc('month', day) AS month, avg(s) AS s FROM ox WHERE state = '{state}' AND year(day) = 2020 GROUP BY 1),
    load AS (SELECT date_trunc('month', day) AS month, avg(mw) AS mw FROM ons WHERE sub = '{sub}' AND year(day) = 2020 GROUP BY 1)"""

# Each answer, with the parts it is built from. "value" is the key; the other columns are shown for checking.
QUERIES = {
    "P01": "SELECT v AS value FROM ibcbr WHERE month = DATE '2020-04-01'",
    "P02": "SELECT v AS value FROM ibcbr WHERE month = DATE '2019-04-01'",
    "P03": "SELECT v AS value FROM ibcbr_sa WHERE month = DATE '2020-03-01'",
    "P04": "SELECT v AS value FROM ibcbr_sa WHERE month = DATE '2020-04-01'",
    "P05": "SELECT mw AS value FROM ons WHERE sub = 'SE' AND day = DATE '2020-04-15'",
    "P06": "SELECT mw AS value FROM ons WHERE sub = 'S' AND day = DATE '2020-04-15'",
    "P07": "SELECT s AS value FROM ox WHERE state = 'SP' AND day = DATE '2020-04-15'",
    "P08": "SELECT s AS value FROM ox WHERE state = 'RJ' AND day = DATE '2020-04-15'",
    "P09": "SELECT v AS value FROM ibcr WHERE region = 'NE' AND month = DATE '2020-04-01'",
    "P10": "SELECT v AS value FROM ibcr WHERE region = 'S' AND month = DATE '2020-04-01'",
    # Gaps in percentage points: the first change minus the second. Either sign is accepted, since the
    # questions ask "which" or "more or less" and let the answer name the direction.
    "R01": f"SELECT l - a AS value, l AS load_change_pct, a AS activity_change_pct FROM "
           f"(SELECT {load_change('SIN', '2020-04-01', '2020-04-30')} AS l, {yoy('ibcbr', '2020-04')} AS a)",
    "R02": f"SELECT l - a AS value, l AS load_change_pct, a AS activity_change_pct FROM "
           f"(SELECT {load_change('SIN', '2020-03-01', '2020-06-30')} AS l, "
           f"((SELECT avg(v) FROM ibcbr WHERE month BETWEEN DATE '2020-03-01' AND DATE '2020-06-01') / "
           f"(SELECT avg(v) FROM ibcbr WHERE month BETWEEN DATE '2019-03-01' AND DATE '2019-06-01') * 100 - 100) AS a)",
    "R03": f"SELECT l - a AS value, l AS south_load_change_pct, a AS activity_change_pct FROM "
           f"(SELECT {load_change('S', '2020-04-01', '2020-04-30')} AS l, {yoy('ibcbr', '2020-04')} AS a)",
    "R04": "SELECT corr(ox.s, ons.mw) AS value, count(*) AS days FROM ox JOIN ons ON ox.day = ons.day "
           "WHERE ox.state = 'SP' AND ons.sub = 'SE' AND year(ox.day) = 2020",
    "R05": "WITH" + MONTHLY_2020.format(state="SP", sub="SE") +
           " SELECT corr(stringency.s, load.mw) AS value, count(*) AS months FROM stringency JOIN load USING (month)",
    "R06": f"SELECT r - b AS value, r AS northeast_change_pct, b AS brazil_change_pct FROM "
           f"(SELECT {yoy('ibcr', '2020-04', NE)} AS r, {yoy('ibcbr', '2020-04')} AS b)",
    "R07": f"SELECT r - b AS value, r AS south_change_pct, b AS brazil_change_pct FROM "
           f"(SELECT {yoy('ibcr', '2020-04', SOUTH)} AS r, {yoy('ibcbr', '2020-04')} AS b)",
    # Brazil's activity "month by month": accepted before or after seasonal adjustment (the question names neither).
    "R08": "WITH" + MONTHLY_2020.format(state="SP", sub="SE") +
           " SELECT corr(stringency.s, i.v) AS value, corr(stringency.s, sa.v) AS value_seasonally_adjusted, count(*) AS months "
           "FROM stringency JOIN ibcbr i USING (month) JOIN ibcbr_sa sa USING (month)",
    "R09": "WITH load AS (SELECT date_trunc('month', day) AS month, avg(mw) AS mw FROM ons WHERE sub = 'S' AND year(day) = 2020 GROUP BY 1)"
           " SELECT corr(load.mw, r.v) AS value, count(*) AS months FROM load JOIN ibcr r ON r.month = load.month AND r.region = 'S'",
    # March to April 2020 on the month: seasonally adjusted minus unadjusted, in percentage points.
    "R10": "SELECT sa - nsa AS value, sa AS seasonally_adjusted_change_pct, nsa AS unadjusted_change_pct FROM (SELECT "
           "(SELECT v FROM ibcbr_sa WHERE month = DATE '2020-04-01') / (SELECT v FROM ibcbr_sa WHERE month = DATE '2020-03-01') * 100 - 100 AS sa, "
           "(SELECT v FROM ibcbr WHERE month = DATE '2020-04-01') / (SELECT v FROM ibcbr WHERE month = DATE '2020-03-01') * 100 - 100 AS nsa)",
}


def download(url: str, folder: Path) -> tuple[Path, dict]:
    request = urllib.request.Request(url, headers={"User-Agent": "felipealveslab-ask-benchmark"})
    with urllib.request.urlopen(request, timeout=180) as r:
        body = r.read()
    path = folder / hashlib.sha256(url.encode()).hexdigest()[:16]
    path.write_bytes(body)
    return path, {"url": url, "bytes": len(body), "sha256": hashlib.sha256(body).hexdigest()}


def connect(folder: Path, today: dt.date, fetch=download):
    """A DuckDB database holding the five tables the queries read, and the record of each download."""
    import duckdb  # noqa: PLC0415

    db, record, files = duckdb.connect(), [], {}
    for name, code in SERIES.items():
        files[name], meta = fetch(BCB.format(code=code, today=today.strftime("%d/%m/%Y")), folder)
        record.append(meta)
    ons_files = []
    for year in ONS_YEARS:
        path, meta = fetch(ONS.format(year=year), folder)
        ons_files.append(str(path))
        record.append(meta)
    files["ox"], meta = fetch(OXCGRT, folder)
    record.append(meta)

    def bcb(name: str) -> str:
        return (f"SELECT strptime(data, '%d/%m/%Y')::DATE AS month, CAST(valor AS DOUBLE) AS v "
                f"FROM read_json('{files[name]}', format = 'array', columns = {{data: 'VARCHAR', valor: 'VARCHAR'}}) WHERE valor <> ''")

    db.execute(f"CREATE TABLE ibcbr AS {bcb('ibcbr')}")
    db.execute(f"CREATE TABLE ibcbr_sa AS {bcb('ibcbr_sa')}")
    db.execute(f"CREATE TABLE ibcr AS SELECT 'NE' AS region, * FROM ({bcb('ibcr_ne')}) UNION ALL SELECT 'S', * FROM ({bcb('ibcr_s')})")
    db.execute(f"""CREATE TABLE ons AS SELECT id_subsistema AS sub, CAST(din_instante AS DATE) AS day,
                   CAST(val_cargaenergiamwmed AS DOUBLE) AS mw
                   FROM read_csv({ons_files}, delim = ';', header = true, all_varchar = true)""")
    db.execute("CREATE TABLE ons_sin AS SELECT day, sum(mw) AS mw FROM ons GROUP BY day HAVING count(*) = 4")
    db.execute(f"""CREATE TABLE ox AS SELECT replace(RegionCode, 'BR_', '') AS state, strptime(Date, '%Y%m%d')::DATE AS day,
                   CAST(StringencyIndex_Average AS DOUBLE) AS s
                   FROM read_csv('{files['ox']}', header = true, all_varchar = true)
                   WHERE CountryCode = 'BRA' AND Jurisdiction = 'STATE_TOTAL' AND StringencyIndex_Average <> ''""")
    return db, record


def compute(db) -> dict[str, dict]:
    out = {}
    for qid, sql in QUERIES.items():
        cur = db.execute(sql)
        names = [d[0] for d in cur.description]
        row = cur.fetchone()
        if row is None or row[0] is None:
            raise ValueError(f"{qid}: the query found no value")
        out[qid] = {n: (round(v, 6) if isinstance(v, float) else v) for n, v in zip(names, row)}
    return out


def references(today: dt.date | None = None, fetch=download) -> dict:
    today = today or dt.date.today()
    with tempfile.TemporaryDirectory() as tmp:
        db, record = connect(Path(tmp), today, fetch)
        answers = compute(db)
    return {"computed_at": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"),
            "downloads": record, "answers": answers}


def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    p.add_argument("--out", type=Path, help="also save the answers and the downloads here, as JSON")
    a = p.parse_args(argv)
    result = references()
    for qid, cols in result["answers"].items():
        print(qid, json.dumps(cols))
    if a.out:
        a.out.write_text(json.dumps(result, indent=2) + "\n")
    return 0


if __name__ == "__main__":
    sys.exit(main())
