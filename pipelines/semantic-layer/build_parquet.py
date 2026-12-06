"""The January lab's tables as Parquet, kept in the repository.

Every file the lockdown and power-load lab reads (data/power-lockdown/) and the shared dimensions'
reference tables (data/reference/) are written as typed Parquet copies to a parquet/ folder beside
them. dbt reads the copies; the Node pipeline and the page keep reading the files they came from.

    python pipelines/semantic-layer/build_parquet.py           # write the Parquet files
    python pipelines/semantic-layer/build_parquet.py --check   # exit 1 if a copy is missing or stale

A copy changes no value. Each column gets a declared type (a measure is a DOUBLE, a date a DATE or
TIMESTAMP, a code stays text), an empty field becomes NULL, and rows are sorted by their key. Each
file carries its source, its licence and the SHA-256 of the files it was read from as Parquet
key-value metadata, and manifest.json in each parquet/ folder lists every table with its rows and
columns.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import sys
from dataclasses import dataclass
from pathlib import Path

import duckdb

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[1]
POWER = REPO / "data" / "power-lockdown"
REFERENCE = REPO / "data" / "reference"
BUILT_BY = "pipelines/semantic-layer/build_parquet.py"

ONS = "Creative Commons Attribution, as stated on the ONS open data portal's record for the dataset"
OXCGRT = ("CC BY 4.0, as stated in the OxCGRT repository README. Credit: Oxford COVID-19 Government "
          "Response Tracker, Blavatnik School of Government, University of Oxford")
BCB = ("Open Data Commons Open Database License (ODbL) 1.0, as listed on BCB's open data pages for "
       "series 24363 and 24364; share-alike, so this table carries ODbL too")


@dataclass(frozen=True)
class Table:
    """One Parquet file: the query that reads its source files, and what to say about it."""

    name: str
    folder: Path
    sources: tuple[str, ...]  # paths relative to folder
    select: str  # {files}: the source files as a DuckDB list
    order_by: str
    description: str
    source: str
    licence: str

    @property
    def path(self) -> Path:
        return self.folder / "parquet" / f"{self.name}.parquet"


def _csv(delim: str = ",") -> str:
    return f"read_csv({{files}}, delim = '{delim}', header = true, all_varchar = true)"


TABLES: tuple[Table, ...] = (
    Table(
        "ons_load_hourly", POWER,
        tuple(f"raw/ons/CURVA_CARGA_{y}.csv" for y in (2018, 2019, 2020, 2021)),
        "select id_subsistema, nom_subsistema, cast(din_instante as timestamp) as din_instante, "
        f"cast(val_cargaenergiahomwmed as double) as val_cargaenergiahomwmed from {_csv(';')}",
        "din_instante, id_subsistema",
        "ONS hourly load by subsystem, 2018 to 2021: MWmed, the mean power over the hour, so also the "
        "hour's energy in MWh. The hour clocks skipped on 4 November 2018 is empty, or zero in the South.",
        "ONS, Curva de Carga Horária, https://dados.ons.org.br/dataset/curva-carga", ONS,
    ),
    Table(
        "ons_substations", POWER, ("raw/ons/SUBESTACAO.csv",),
        "select id_subsistema, nom_subsistema, id_estado, nom_estado, nom_agente_principal, id_subestacao, "
        "nom_subestacao, cast(val_niveltensao as double) as val_niveltensao, id_estacao, num_barra, "
        f"cast(val_latitude as double) as val_latitude, cast(val_longitude as double) as val_longitude from {_csv(';')}",
        "id_subsistema, id_estado, id_subestacao, id_estacao, num_barra",
        "ONS operating-network substations, with state and subsystem: the state-to-subsystem bridge's input.",
        "ONS, Subestações da Rede de Operação, https://dados.ons.org.br/dataset/subestacao", ONS,
    ),
    Table(
        "ons_transformer_capacity", POWER, ("raw/ons/CAPACIDADE_TRANSFORMACAO.csv",),
        "select id_subsistema, nom_subsistema, id_estado, nom_estado, nom_tipotransformador, nom_agenteproprietario, "
        "nom_subestacao, nom_transformador, cod_equipamento, cast(dat_entradaoperacao as date) as dat_entradaoperacao, "
        "cast(dat_desativacao as date) as dat_desativacao, cast(val_tensaoprimario_kv as double) as val_tensaoprimario_kv, "
        "cast(val_tensaosecundario_kv as double) as val_tensaosecundario_kv, "
        "cast(val_tensaoterciario_kv as double) as val_tensaoterciario_kv, "
        "cast(val_potencianominal_mva as double) as val_potencianominal_mva, nom_tipoderede, num_barra_primario, "
        f"num_barra_secundario from {_csv(';')}",
        "id_subsistema, id_estado, nom_subestacao, cod_equipamento, dat_entradaoperacao, nom_transformador",
        "ONS basic-grid transformers with their capacity (MVA) and dates in service: the bridge's weights.",
        "ONS, Capacidade de Transformação da Rede Básica, https://dados.ons.org.br/dataset/capacidade-transformacao", ONS,
    ),
    Table(
        "oxcgrt_stringency_states", POWER, ("raw/oxcgrt/brazil-states-2020-2021.csv",),
        "select RegionName, RegionCode, Jurisdiction, strptime(Date, '%Y%m%d')::date as Date, "
        f"cast(StringencyIndex_Average as double) as StringencyIndex_Average from {_csv()}",
        "RegionCode, Date",
        "OxCGRT stringency index (0 to 100) for Brazil's 27 federative units, one row per state and day, 2020 and 2021.",
        "Oxford COVID-19 Government Response Tracker, compact subnational file v1, "
        "https://github.com/OxCGRT/covid-policy-dataset", OXCGRT,
    ),
    Table(
        "bcb_ibcbr", POWER, ("raw/bcb/ibcbr-24363.json", "raw/bcb/ibcbr-24364.json"),
        "select cast(regexp_extract(filename, 'ibcbr-([0-9]+)\\.json', 1) as integer) as sgs_code, "
        "strptime(data, '%d/%m/%Y')::date as data, cast(valor as double) as valor "
        "from read_json({files}, format = 'array', columns = {data: 'VARCHAR', valor: 'VARCHAR'}, filename = true)",
        "sgs_code, data",
        "IBC-Br as downloaded from the SGS API: series 24363 (not seasonally adjusted) and 24364 "
        "(seasonally adjusted), one row per series and month, January 2017 to December 2021. Index, 2022 = 100.",
        "Banco Central do Brasil, SGS series 24363 and 24364, "
        "https://dadosabertos.bcb.gov.br/dataset/24363-indice-de-atividade-economica-do-banco-central---ibc-br and "
        "https://dadosabertos.bcb.gov.br/dataset/24364-indice-de-atividade-economica-do-banco-central-ibc-br---com-ajuste-sazonal",
        BCB,
    ),
    Table(
        "daily_load", POWER, ("daily_load.csv",),
        f"select cast(date as date) as date, subsystem, cast(mwh as double) as mwh from {_csv()}",
        "date, subsystem",
        "Daily energy by subsystem, MWh: the sum of the day's 24 hourly values, written by "
        "pipelines/power-lockdown/analyse.mjs. Days with a missing or zero hour are absent.",
        "Derived from ONS, Curva de Carga Horária, by pipelines/power-lockdown/analyse.mjs",
        f"{ONS} (derived table)",
    ),
    Table(
        "bridge", POWER, ("bridge.csv",),
        "select state, subsystem, cast(substations as integer) as substations, "
        "cast(substations_elsewhere as integer) as substations_elsewhere, cast(mva as double) as mva, "
        f"cast(w_capacity as double) as w_capacity, cast(w_equal as double) as w_equal from {_csv()}",
        "subsystem, state",
        "The state-to-subsystem bridge from pipelines/power-lockdown/bridge.mjs: each state's subsystem, "
        "its substations there and elsewhere, its basic-grid transformer capacity in service on 1 March 2020 "
        "(MVA), and its capacity and equal weights, each summing to one within a subsystem.",
        "Derived from the two ONS network tables by pipelines/power-lockdown/bridge.mjs",
        f"{ONS} (derived table)",
    ),
    Table(
        "calendar", POWER, ("calendar.csv",),
        "select cast(date as date) as date, cast(weekday as integer) as weekday, week, month, quarter, holiday, "
        "cast(ref_a as date) as ref_a, cast(ref_b as date) as ref_b, cast(comparable as integer) as comparable "
        f"from {_csv()}",
        "date",
        "The lab's calendar from pipelines/power-lockdown/calendar.mjs, 2018 to 2021: weekday (0 = Sunday), "
        "ISO week, month, quarter, the holiday, bridge, Carnival or Easter day if any, the reference days "
        "364 and 728 days earlier, and comparable (1 when none of the three days is a holiday-type day).",
        "Computed by pipelines/power-lockdown/calendar.mjs from Brazil's national holiday rules",
        "MIT, this repository's licence",
    ),
    Table(
        "ibcbr", POWER, ("ibcbr.csv",),
        f"select month, cast(ibcbr as double) as ibcbr, cast(ibcbr_sa as double) as ibcbr_sa from {_csv()}",
        "month",
        "IBC-Br by month, written by pipelines/power-lockdown/analyse.mjs: ibcbr (series 24363) and ibcbr_sa "
        "(series 24364), January 2017 to December 2021. Index, 2022 = 100.",
        "Derived from Banco Central do Brasil, SGS series 24363 and 24364", BCB,
    ),
    Table(
        "states", REFERENCE, ("states.csv",),
        f"select state, state_name, ibge_code, iso_3166_2, region from {_csv()}",
        "state",
        "Brazil's 27 federative units: two-letter code, name, IBGE code, ISO 3166-2 code and IBGE region.",
        "IBGE Localidades API (names, codes, regions) and Debian iso-codes (ISO 3166-2), via pipelines/semantic-layer/reference.py",
        "IBGE: not verified (its terms page sits behind a browser check). ISO 3166-2 codes: LGPL-2.1-or-later, "
        "as stated in the Debian iso-codes project's REUSE.toml",
    ),
    Table(
        "regions", REFERENCE, ("regions.csv",),
        f"select region, region_name, region_name_pt, ibge_code from {_csv()}",
        "region",
        "IBGE's five regions, with English and Portuguese names and IBGE codes.",
        "IBGE Localidades API, via pipelines/semantic-layer/reference.py",
        "Not verified (IBGE's terms page sits behind a browser check)",
    ),
    Table(
        "subsystems", REFERENCE, ("subsystems.csv",),
        f"select subsystem_id, subsystem_name, name_pt from {_csv()}",
        "subsystem_id",
        "The four ONS subsystems of the national grid, with the name ONS and CCEE write in their files.",
        "Read from the ONS hourly load files by pipelines/semantic-layer/reference.py", ONS,
    ),
    Table(
        "currencies", REFERENCE, ("currencies.csv",),
        f"select currency_code, numeric_code, currency_name, cast(minor_units as integer) as minor_units from {_csv()}",
        "currency_code",
        "The currencies the Lab's data and costs come in, from ISO 4217 List One: AED, BRL and USD.",
        "ISO 4217 List One, published by SIX, via pipelines/semantic-layer/reference.py",
        "No licence stated by SIX, which publishes the list free of charge",
    ),
)


def _sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def _files(table: Table) -> str:
    return "[" + ", ".join("'" + str(table.folder / s).replace("'", "''") + "'" for s in table.sources) + "]"


def _query(table: Table) -> str:
    return f"{table.select.replace('{files}', _files(table))} order by {table.order_by}"


def _literal(text: str) -> str:
    return "'" + text.replace("'", "''") + "'"


def connect() -> duckdb.DuckDBPyConnection:
    con = duckdb.connect()
    con.execute("set threads = 1")
    con.execute("set preserve_insertion_order = true")
    return con


def metadata(table: Table) -> dict[str, str]:
    """The key-value metadata each file carries."""
    hashes = {s: _sha256(table.folder / s) for s in table.sources}
    return {"table": table.name, "description": table.description, "source": table.source,
            "licence": table.licence, "built_by": BUILT_BY, "sources_sha256": json.dumps(hashes, sort_keys=True)}


def write(table: Table, con: duckdb.DuckDBPyConnection) -> dict:
    """Writes one Parquet file and returns its manifest entry."""
    table.path.parent.mkdir(parents=True, exist_ok=True)
    kv = ", ".join(f'"{k}": {_literal(v)}' for k, v in metadata(table).items())
    con.execute(f"copy ({_query(table)}) to {_literal(str(table.path))} "
                f"(format parquet, compression zstd, kv_metadata {{{kv}}})")
    return entry(table, con)


def entry(table: Table, con: duckdb.DuckDBPyConnection) -> dict:
    """What manifest.json says about a written file."""
    rel = _literal(str(table.path))
    columns = con.execute(f"select column_name, column_type from (describe select * from read_parquet({rel}))").fetchall()
    [(rows,)] = con.execute(f"select count(*) from read_parquet({rel})").fetchall()
    return {
        "table": table.name, "file": table.path.name, "description": table.description,
        "from": [{"file": s, "sha256": _sha256(table.folder / s)} for s in table.sources],
        "rows": rows, "columns": [[c, t] for c, t in columns],
        "source": table.source, "licence": table.licence,
    }


def manifest_path(folder: Path) -> Path:
    return folder / "parquet" / "manifest.json"


def build() -> list[Path]:
    con = connect()
    written = []
    for folder in (POWER, REFERENCE):
        entries = [write(t, con) for t in TABLES if t.folder == folder]
        manifest = {"built_by": BUILT_BY, "tables": entries}
        manifest_path(folder).write_text(json.dumps(manifest, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
        written += [folder / "parquet" / e["file"] for e in entries] + [manifest_path(folder)]
    return written


def problems() -> list[str]:
    """Every way the Parquet files differ from what build() would write. Empty when they match."""
    con = connect()
    out = []
    for folder in (POWER, REFERENCE):
        path = manifest_path(folder)
        if not path.exists():
            out.append(f"{path.relative_to(REPO)} is missing")
            continue
        listed = {e["table"]: e for e in json.loads(path.read_text(encoding="utf-8"))["tables"]}
        tables = [t for t in TABLES if t.folder == folder]
        extra = sorted(set(listed) - {t.name for t in tables})
        if extra:
            out.append(f"{path.relative_to(REPO)} lists tables no longer built: {', '.join(extra)}")
        for t in tables:
            where = t.path.relative_to(REPO)
            if not t.path.exists():
                out.append(f"{where} is missing")
                continue
            if t.name not in listed:
                out.append(f"{where} is not in {path.name}")
                continue
            if listed[t.name] != entry(t, con):
                out.append(f"{where}: {path.name} differs from the file or its sources (a source changed?)")
            kv = {r[0].decode(): r[1].decode() for r in con.execute(
                f"select key, value from parquet_kv_metadata({_literal(str(t.path))})").fetchall()}
            if kv != metadata(t):
                out.append(f"{where}: its key-value metadata differs from the table's definition or its sources")
            source = f"({_query(t)})"
            parquet = f"(select * from read_parquet({_literal(str(t.path))}))"
            for a, b, what in ((source, parquet, "rows in the source but not the file"),
                               (parquet, source, "rows in the file but not the source")):
                [(n,)] = con.execute(f"select count(*) from ({a} except all {b})").fetchall()
                if n:
                    out.append(f"{where}: {n} {what}")
    return out


def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    p.add_argument("--check", action="store_true", help="exit 1 if a Parquet file is missing or differs from its source")
    a = p.parse_args(argv)
    if a.check:
        found = problems()
        for line in found:
            print(line)
        print(f"{len(TABLES)} tables checked: " + ("all match their sources" if not found else f"{len(found)} problems"))
        return 1 if found else 0
    for path in build():
        print(f"wrote {path.relative_to(REPO)} ({path.stat().st_size:,} bytes)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
