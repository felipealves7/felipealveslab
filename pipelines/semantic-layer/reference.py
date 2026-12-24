"""Reference tables for the shared dimensions: Brazil's states, regions, cities and grid subsystems,
and the currencies the Lab's data comes in.

    python pipelines/semantic-layer/reference.py fetch   # download the sources into data/reference/raw/
    python pipelines/semantic-layer/reference.py fetch ibge-cities.json   # one source, the others kept
    python pipelines/semantic-layer/reference.py build   # write the tables from the saved sources

`fetch` saves each source as downloaded and records its address, date, size and SHA-256 in
data/reference/sources.json. The ISO 3166-2 file is reduced to Brazil's 27 entries; the hash of the
whole file is recorded too, and so for IBGE's cities, reduced to their codes and names. `build` needs
no network: it writes states.csv, regions.csv, cities.csv, subsystems.csv and currencies.csv from the saved files, and test_shared_dimensions.py checks that
the tables on disk are exactly what it writes.
"""

from __future__ import annotations

import csv
import datetime as dt
import hashlib
import io
import json
import sys
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[1]
OUT = REPO / "data" / "reference"
RAW = OUT / "raw"
ONS_RAW = REPO / "data" / "power-lockdown" / "raw" / "ons"

SOURCES = {
    "ibge-states.json": {
        "url": "https://servicodados.ibge.gov.br/api/v1/localidades/estados",
        "licence": "not verified",
    },
    "ibge-regions.json": {
        "url": "https://servicodados.ibge.gov.br/api/v1/localidades/regioes",
        "licence": "not verified",
    },
    "ibge-cities.json": {
        "url": "https://servicodados.ibge.gov.br/api/v1/localidades/municipios",
        "licence": "not verified",
        "note": "Each city's code and name from the whole file; whole_sha256 is the downloaded file's hash.",
    },
    "iso-3166-2-br.json": {
        "url": "https://salsa.debian.org/iso-codes-team/iso-codes/-/raw/main/data/iso_3166-2.json",
        "licence": "LGPL-2.1-or-later (Debian iso-codes)",
        "note": "Brazil's 27 entries of the whole file; whole_sha256 is the downloaded file's hash.",
    },
    "iso-4217-list-one.xml": {
        "url": "https://www.six-group.com/dam/download/financial-information/data-center/iso-currrency/lists/list-one.xml",
        "licence": "none stated; published free of charge by SIX, the ISO 4217 Maintenance Agency",
    },
}

# English names for IBGE's five regions, as the benchmark's catalogue writes them.
REGION_NAMES = {"N": "North", "NE": "Northeast", "SE": "Southeast", "S": "South", "CO": "Centre-West"}
# The four ONS subsystems, with the English names the Lab's pages use.
SUBSYSTEM_NAMES = {"N": "North", "NE": "Northeast", "S": "South", "SE": "Southeast/Centre-West"}
# The currencies the Lab's data and costs come in: the ledger (AED), CCEE prices (BRL), run costs (USD).
CURRENCIES = ("AED", "BRL", "USD")


def _download(url: str) -> bytes:
    request = urllib.request.Request(url, headers={"User-Agent": "felipealveslab-reference/1.0"})
    with urllib.request.urlopen(request, timeout=60) as response:  # noqa: S310 (fixed https addresses)
        return response.read()


def _sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def _reduced(name: str, data: bytes) -> bytes | None:
    """The part of a large source the tables use, or None when the whole file is kept."""
    if name == "iso-3166-2-br.json":
        entries = [e for e in json.loads(data)["3166-2"] if e["code"].startswith("BR-")]
        return (json.dumps({"3166-2": entries}, ensure_ascii=False, indent=2) + "\n").encode("utf-8")
    if name == "ibge-cities.json":
        cities = sorted(({"id": c["id"], "nome": c["nome"]} for c in json.loads(data)), key=lambda c: c["id"])
        return ("[\n" + ",\n".join(json.dumps(c, ensure_ascii=False) for c in cities) + "\n]\n").encode("utf-8")
    return None


def fetch(today: str | None = None, only: str | None = None) -> list[dict]:
    """Download every source (or one) into data/reference/raw/ and write sources.json."""
    if only and only not in SOURCES:
        raise ValueError(f"{only} is not a source; they are {', '.join(SOURCES)}")
    RAW.mkdir(parents=True, exist_ok=True)
    retrieved = today or dt.date.today().isoformat()
    saved = {r["file"]: r for r in json.loads((OUT / "sources.json").read_text(encoding="utf-8"))} if only else {}
    records = []
    for name, source in SOURCES.items():
        if only and name != only:
            records.append(saved[f"raw/{name}"])
            continue
        data = _download(source["url"])
        record = {"file": f"raw/{name}", "url": source["url"], "retrieved": retrieved, "licence": source["licence"]}
        reduced = _reduced(name, data)
        if reduced is not None:
            record["whole_bytes"], record["whole_sha256"] = len(data), _sha256(data)
            record["note"] = source["note"]
            data = reduced
        (RAW / name).write_bytes(data)
        record["bytes"], record["sha256"] = len(data), _sha256(data)
        records.append(record)
    (OUT / "sources.json").write_text(json.dumps(records, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return records


def _ons_subsystem_names() -> dict[str, str]:
    """Each subsystem's code and name as ONS writes them in the hourly load files."""
    names: dict[str, str] = {}
    for path in sorted(ONS_RAW.glob("CURVA_CARGA_20*.csv")):
        with path.open(encoding="utf-8", newline="") as fh:
            for row in csv.DictReader(fh, delimiter=";"):
                code, name = row["id_subsistema"], row["nom_subsistema"]
                if names.setdefault(code, name) != name:
                    raise ValueError(f"ONS names subsystem {code} both {names[code]} and {name}")
    return names


def build_tables(raw: Path = RAW) -> dict[str, list[list]]:
    """The five tables, header first, from the saved sources alone."""
    states = json.loads((raw / "ibge-states.json").read_text(encoding="utf-8"))
    regions = json.loads((raw / "ibge-regions.json").read_text(encoding="utf-8"))
    iso = {e["code"]: e for e in json.loads((raw / "iso-3166-2-br.json").read_text(encoding="utf-8"))["3166-2"]}

    state_rows = [["state", "state_name", "ibge_code", "iso_3166_2", "region"]]
    for s in sorted(states, key=lambda s: s["id"]):
        code = f"BR-{s['sigla']}"
        if code not in iso:
            raise ValueError(f"{code} is not in ISO 3166-2")
        state_rows.append([s["sigla"], s["nome"], s["id"], code, s["regiao"]["sigla"]])
    if len(state_rows) - 1 != len(iso):
        raise ValueError(f"IBGE lists {len(state_rows) - 1} states and ISO 3166-2 lists {len(iso)}")

    region_rows = [["region", "region_name", "region_name_pt", "ibge_code"]]
    for r in sorted(regions, key=lambda r: r["id"]):
        region_rows.append([r["sigla"], REGION_NAMES[r["sigla"]], r["nome"], r["id"]])

    # A city's code starts with its state's two digits.
    state_of = {s["id"]: s["sigla"] for s in states}
    city_rows = [["ibge_code", "city", "state"]]
    for c in sorted(json.loads((raw / "ibge-cities.json").read_text(encoding="utf-8")), key=lambda c: c["id"]):
        city_rows.append([c["id"], c["nome"], state_of[c["id"] // 100000]])

    ons = _ons_subsystem_names()
    if set(ons) != set(SUBSYSTEM_NAMES):
        raise ValueError(f"ONS subsystems {sorted(ons)} differ from {sorted(SUBSYSTEM_NAMES)}")
    subsystem_rows = [["subsystem_id", "subsystem_name", "name_pt"]]
    for code in sorted(SUBSYSTEM_NAMES):
        subsystem_rows.append([code, SUBSYSTEM_NAMES[code], ons[code]])

    root = ET.fromstring((raw / "iso-4217-list-one.xml").read_bytes())
    found: dict[str, tuple] = {}
    for entry in root.iter("CcyNtry"):
        fields = {child.tag: (child.text or "").strip() for child in entry}
        code = fields.get("Ccy")
        if code in CURRENCIES:
            row = (code, int(fields["CcyNbr"]), fields["CcyNm"], int(fields["CcyMnrUnts"]))
            if found.setdefault(code, row) != row:
                raise ValueError(f"ISO 4217 lists {code} two ways: {found[code]} and {row}")
    missing = [c for c in CURRENCIES if c not in found]
    if missing:
        raise ValueError(f"not in ISO 4217 List One: {', '.join(missing)}")
    currency_rows = [["currency_code", "numeric_code", "currency_name", "minor_units"]]
    currency_rows += [list(found[c]) for c in CURRENCIES]

    return {"states": state_rows, "regions": region_rows, "cities": city_rows, "subsystems": subsystem_rows, "currencies": currency_rows}


def to_csv(rows: list[list]) -> str:
    buffer = io.StringIO()
    csv.writer(buffer, lineterminator="\n").writerows(rows)
    return buffer.getvalue()


def build(raw: Path = RAW, out: Path = OUT) -> dict[str, int]:
    """Write the five tables; returns each one's row count, header excluded."""
    counts = {}
    for name, rows in build_tables(raw).items():
        (out / f"{name}.csv").write_text(to_csv(rows), encoding="utf-8")
        counts[name] = len(rows) - 1
    return counts


if __name__ == "__main__":
    command = sys.argv[1] if len(sys.argv) > 1 else ""
    if command == "fetch":
        for r in fetch(only=sys.argv[2] if len(sys.argv) > 2 else None):
            print(f"{r['file']}: {r['bytes']:,} bytes, sha256 {r['sha256'][:12]}")
    elif command == "build":
        print(", ".join(f"{name} {n}" for name, n in build().items()))
    else:
        print(__doc__)
        sys.exit(2)
