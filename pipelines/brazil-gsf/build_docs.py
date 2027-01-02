"""Build this lab's dbt docs as one static page and copy it to the site.

    python pipelines/brazil-gsf/build_docs.py

Runs dbt build (every model and data test) and dbt docs generate --static with relative paths, so no path from the
machine that built it reaches the page. Writes public/lab-docs/brazil-gsf/index.html, which the lab's page embeds.
"""
import os
import re
import shutil
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent / "dbt"
OUT = Path(__file__).resolve().parents[2] / "public" / "lab-docs" / "brazil-gsf" / "index.html"


def main() -> int:
    os.chdir(HERE)
    (HERE / "target").mkdir(exist_ok=True)
    os.environ.update({"GSF_DB": "target/brazil_gsf.duckdb", "DBT_SEND_ANONYMOUS_USAGE_STATS": "false", "DO_NOT_TRACK": "1"})
    from dbt.cli.main import dbtRunner  # noqa: PLC0415

    runner = dbtRunner()
    for args in (["build"], ["docs", "generate", "--static"]):
        result = runner.invoke([*args, "--project-dir", ".", "--profiles-dir", ".", "--quiet"])
        if not result.success:
            print(f"dbt {' '.join(args)} failed: {result.exception or result.result}")
            return 1
    page = (HERE / "target" / "static_index.html").read_text(encoding="utf-8")
    leaked = sorted(set(re.findall(r"/(?:home|Users|tmp|root)/[\w./-]+", page)))
    if leaked:
        print("The docs carry local paths: " + ", ".join(leaked[:5]))
        return 1
    OUT.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(HERE / "target" / "static_index.html", OUT)
    print(f"wrote {OUT.name} ({OUT.stat().st_size:,} bytes)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
