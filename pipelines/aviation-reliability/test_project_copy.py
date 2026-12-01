"""The flight project in project/ is the published package's code, byte for byte, and nothing else,
apart from the changes listed in CHANGED_SINCE_V3.

Run from the repository root: python -m unittest discover -s pipelines/aviation-reliability
"""

import hashlib
import json
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
PROJECT = HERE / "project"
REPO = HERE.parents[1]
PUBLISHED = REPO / "data/aviation-reliability"

# Files of Kaggle Version 3 that source-code-checksums.json does not list: the pinned requirements,
# the dbt configuration and three documents. SHA-256 read from Version 3 on 30 November 2026.
PACKAGE_FILES = {
    "requirements.txt": "736e94234020b31c3e8c56b29b5c3f1e788ea59e3e6fe0048c81360b09a02bf1",
    "dbt/dbt_project.yml": "e70467603d42228c852a9fcdd32266f14143f975db0d3e44b644f4fa06f943c7",
    "dbt/profiles.yml": "39e5726ff7fd203ce216ee12a7c9a7b90a34eb0b28a0fc41ba16949b6a5e4061",
    "methodology.md": "e5a19f06b12e438faf271260c555f064663b381c2ff50a429a11e3a3b3627624",
    "data-sources.md": "06e26c2a173ec0312785764b4c24e7cab05f6d1641ab972c2e9c141850f7d417",
    "limitations.md": "a9e52cad7b69f1fd831a7cf7107cce4fdba6a3e09fe73f2b2a023e7e6b71c24b",
}
# Package files changed in this repository, with their SHA-256 now and what the change does. Every other
# file stays byte for byte Version 3's.
CHANGED_SINCE_V3 = {
    "scripts/export_analyze.py": (
        "9f8353f0e3d2f15774b71b4a55b2dff7609ca826f366dc79dc4d74889486b8b1",
        "checks and reports as many months as the run downloaded, so refresh.py can add new months",
    ),
}
# Written for this repository.
REPO_FILES = {"README.md", ".gitignore"}
# What a rebuild writes. .gitignore keeps these out of git, and the listing below skips them.
GENERATED_DIRS = ["data", "evidence", "embeds", "kaggle", "screenshots", "logs", "dbt/target", "dbt/logs", "dbt/docs"]
GENERATED_NAMES = {"__pycache__", ".pytest_cache"}
GENERATED_SUFFIXES = {".duckdb", ".wal"}


def sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def project_files() -> set[str]:
    out = set()
    for p in PROJECT.rglob("*"):
        rel = p.relative_to(PROJECT)
        if any(rel.as_posix() == d or rel.as_posix().startswith(d + "/") for d in GENERATED_DIRS):
            continue
        if set(rel.parts) & GENERATED_NAMES or p.suffix in GENERATED_SUFFIXES:
            continue
        if rel.parts[0] == "tableau" and p.suffix in {".csv", ".json"}:
            continue
        if p.is_file() or p.is_symlink():
            out.add(rel.as_posix())
    return out


class ProjectCopyTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.listed = {x["path"]: x["sha256"] for x in json.loads((PUBLISHED / "source-code-checksums.json").read_text())}

    def test_every_source_file_is_the_published_one(self):
        self.assertEqual(len(self.listed), 34)
        for rel, digest in self.listed.items():
            with self.subTest(file=rel):
                expected = CHANGED_SINCE_V3[rel][0] if rel in CHANGED_SINCE_V3 else digest
                self.assertEqual(sha256(PROJECT / rel), expected)

    def test_every_change_is_to_a_published_file_and_says_what_it_does(self):
        for rel, (digest, what) in CHANGED_SINCE_V3.items():
            with self.subTest(file=rel):
                self.assertIn(rel, self.listed)
                self.assertNotEqual(digest, self.listed[rel], "unchanged: remove it from CHANGED_SINCE_V3")
                self.assertTrue(what.strip())

    def test_the_configuration_and_documents_are_the_packages(self):
        for rel, digest in PACKAGE_FILES.items():
            with self.subTest(file=rel):
                self.assertEqual(sha256(PROJECT / rel), digest)

    def test_nothing_else_is_in_the_project(self):
        expected = set(self.listed) | set(PACKAGE_FILES) | REPO_FILES
        self.assertEqual(project_files() - expected, set(), "files with no entry here")
        self.assertEqual(expected - project_files(), set(), "files missing")

    def test_no_symbolic_links(self):
        self.assertEqual([p for p in PROJECT.rglob("*") if p.is_symlink()], [])

    def test_gitignore_keeps_rebuild_output_out(self):
        ignored = (PROJECT / ".gitignore").read_text().split()
        for d in GENERATED_DIRS:
            self.assertTrue(f"/{d}/" in ignored or f"/{d}/*" in ignored, d)

    def test_the_evidence_folder_exists_for_the_first_log(self):
        # reproduce.py opens evidence/<step>.log before any step creates the folder.
        self.assertTrue((PROJECT / "evidence/.gitkeep").is_file())
        self.assertIn("!/evidence/.gitkeep", (PROJECT / ".gitignore").read_text().split())

    def test_the_pages_code_copies_are_the_projects_files(self):
        # data/aviation-reliability/code/ holds seven files shown on the Lab page, named by their base name.
        by_name = {Path(rel).name: rel for rel in self.listed}
        self.assertEqual(len(by_name), len(self.listed), "base names are unique")
        copies = sorted(p for p in (PUBLISHED / "code").iterdir() if p.is_file())
        self.assertEqual(len(copies), 7)
        for copy in copies:
            with self.subTest(file=copy.name):
                self.assertEqual(copy.read_bytes(), (PROJECT / by_name[copy.name]).read_bytes())


if __name__ == "__main__":
    unittest.main()
