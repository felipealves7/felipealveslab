"""The January lab's tables as Parquet: DuckDB reads every one, each matches the file it was copied
from, and each states its source and licence in three places that must agree: the file's own
key-value metadata, manifest.json and the dbt source that reads it.

Run from the repository root: python -m unittest discover -s pipelines/semantic-layer
"""

import json
import sys
import unittest
from pathlib import Path

import duckdb
import yaml

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[1]
sys.path.insert(0, str(HERE))

import build_parquet  # noqa: E402

FOLDERS = {"power_lockdown": build_parquet.POWER, "reference": build_parquet.REFERENCE}
SOURCES_YML = {
    "power_lockdown": HERE / "models" / "power_lockdown" / "power_lockdown_sources.yml",
    "reference": HERE / "models" / "shared" / "reference_sources.yml",
}


def manifest(folder: Path) -> list[dict]:
    return json.loads(build_parquet.manifest_path(folder).read_text(encoding="utf-8"))["tables"]


def dbt_sources(path: Path) -> dict[str, dict]:
    [source] = yaml.safe_load(path.read_text(encoding="utf-8"))["sources"]
    return {t["name"]: t for t in source["tables"]}


def one_line(text: str) -> str:
    return " ".join(text.split())


class ParquetTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.con = duckdb.connect()

    def test_every_copy_matches_its_source(self):
        # Rows both ways, columns and types, the manifest and each file's metadata (build_parquet --check).
        self.assertEqual(build_parquet.problems(), [])

    def test_duckdb_reads_every_january_table(self):
        tables = 0
        for name, folder in FOLDERS.items():
            on_disk = sorted(p.name for p in (folder / "parquet").glob("*.parquet"))
            listed = manifest(folder)
            self.assertEqual(on_disk, sorted(e["file"] for e in listed), f"{name}: every Parquet file is in the manifest")
            for e in listed:
                with self.subTest(table=e["table"]):
                    path = str(folder / "parquet" / e["file"])
                    [(rows,)] = self.con.execute("select count(*) from read_parquet(?)", [path]).fetchall()
                    self.assertEqual(rows, e["rows"])
                    self.assertGreater(rows, 0)
                    columns = self.con.execute(
                        "select column_name, column_type from (describe select * from read_parquet(?))", [path]).fetchall()
                    self.assertEqual([list(c) for c in columns], e["columns"])
                    tables += 1
        self.assertEqual(tables, len(build_parquet.TABLES))

    def test_every_table_states_its_source_and_licence_the_same_way_everywhere(self):
        for name, folder in FOLDERS.items():
            declared = dbt_sources(SOURCES_YML[name])
            self.assertEqual(sorted(declared), sorted(e["table"] for e in manifest(folder)), f"{name}: one dbt source per file")
            for e in manifest(folder):
                with self.subTest(table=e["table"]):
                    self.assertTrue(e["licence"].strip() and e["source"].strip())
                    meta = declared[e["table"]]["config"]["meta"]
                    self.assertEqual(one_line(meta["licence"]), one_line(e["licence"]))
                    self.assertEqual(one_line(meta["source"]), one_line(e["source"]))
                    path = str(folder / "parquet" / e["file"])
                    kv = {k.decode(): v.decode() for k, v in self.con.execute(
                        "select key, value from parquet_kv_metadata(?)", [path]).fetchall()}
                    self.assertEqual(kv["licence"], e["licence"])
                    self.assertEqual(kv["source"], e["source"])

    def test_the_raw_copies_come_from_the_recorded_downloads(self):
        recorded = {f["file"]: f["sha256"] for f in json.loads(
            (build_parquet.POWER / "sources.json").read_text(encoding="utf-8"))["files"]}
        raw = [s for e in manifest(build_parquet.POWER) for s in e["from"] if s["file"].startswith("raw/")]
        self.assertEqual(len(raw), len(recorded), "every recorded download has a Parquet copy")
        for s in raw:
            self.assertEqual(s["sha256"], recorded[s["file"].removeprefix("raw/")], s["file"])

    def test_the_hours_are_the_ones_the_node_pipeline_counted(self):
        results = json.loads((build_parquet.POWER / "results.json").read_text(encoding="utf-8"))
        hourly = next(e for e in manifest(build_parquet.POWER) if e["table"] == "ons_load_hourly")
        self.assertEqual(hourly["rows"], results["rows"]["hourly"])

    def test_no_value_changed_on_the_way_to_parquet(self):
        # Every number in the hourly files, read as text, equals the Parquet value: nothing rounded.
        files = [str(build_parquet.POWER / "raw" / "ons" / f"CURVA_CARGA_{y}.csv") for y in (2018, 2019, 2020, 2021)]
        parquet = str(build_parquet.POWER / "parquet" / "ons_load_hourly.parquet")
        [(different,)] = self.con.execute(
            "select count(*) from read_csv(?, delim = ';', header = true, all_varchar = true) as c "
            "join read_parquet(?) as p on p.id_subsistema = c.id_subsistema "
            "and p.din_instante = cast(c.din_instante as timestamp) "
            "where p.val_cargaenergiahomwmed is distinct from cast(c.val_cargaenergiahomwmed as double)",
            [files, parquet]).fetchall()
        self.assertEqual(different, 0)


if __name__ == "__main__":
    unittest.main()
