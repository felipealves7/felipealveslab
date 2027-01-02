# brazil-gsf

The numbers behind `/lab/brazil-gsf`: how much of the GSF's gap is drought, where the rest of the water went, and how
much of its guarantee a dam should sell.

1. `extract.py <raw ONS folder> ../../data/brazil-gsf` cuts the grid operator's hourly files to small monthly tables, the
   2021 hours of the 32 large dams to one average each, and the 2021 water levels of 16 dams on one river to another.
2. `dbt/`: 11 staging and mart models on DuckDB, with 33 data tests. `GSF_DB` names the database file.
3. `model.py <duckdb file> ../../data/brazil-gsf` finds the share to sell, with a bootstrap, a leave-one-year-out check
   and a held-out period, works one month by hand, and writes `story.json` and `results.json`.
4. `build_docs.py` runs every model and test again and writes the dbt docs the page embeds.

Install `requirements.txt`, then, from this folder:

    (cd dbt && GSF_DB=/tmp/brazil_gsf.duckdb dbt build --profiles-dir .)
    python model.py /tmp/brazil_gsf.duckdb ../../data/brazil-gsf
    python build_docs.py

`node --test scripts/gsf-page.test.mjs` holds the page to the saved results.
