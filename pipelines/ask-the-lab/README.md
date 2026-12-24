# ask-the-lab

Ask the Lab v1 answers questions about the synthetic ledger and the January lab's data through
governed definitions only. A model reads the question and picks from published lists; every number
comes from MetricFlow, or from SQL over the rows MetricFlow computed. The model never writes SQL and
never types a figure. On the benchmark's 27 development questions, asked three times each, v1 gave
69 of 81 right answers, and the same answer to each question every time. With requests written by
hand instead of the model's, the answer side gives 23 of 27, and each of the four misses is by design.
Visitors meet it as "Ask this lab" on `/lab/brazil-lockdown-power-load`: four starter questions, a state
picker, a live box, and five recorded answers to harder questions.

It is the live version of the benchmark's setup D (semantic layer plus approved calculations) on the
free path: GitHub Actions computes the governed answers, D1 serves them, and a Worker that cannot run
Python only looks them up and words them.

## How a question flows

```mermaid
flowchart LR
  Q([Question]) --> W[ledger-api /ask-the-lab<br/>origin check and caps]
  W --> M[Router model<br/>question + published lists]
  M -->|JSON request| C{Every name<br/>in the lists?}
  C -->|no| X([Refusal with the valid names])
  C -->|yes| D[(D1: this build's<br/>governed rows)]
  D --> K[Approved calculation's SQL,<br/>when one is asked for]
  D --> T([Answer from a template:<br/>figure, definition, period,<br/>source, what it cannot show])
  K --> T
```

1. A visitor sends a question to `POST /ask-the-lab` on the `ledger-api` Worker. The live Ask the
   Ledger box's origin check applies, with caps of 5 questions per visitor and 50 a day for everyone,
   counted apart under keys that start with `lab:`. A starter question, or a general question about a
   place ("How was Balneário Camboriú?"), is answered here from `overviews.json`: no model, nothing
   counted.
2. The Worker sends the question to the router model (Qwen 3.8 27B on Workers AI, switchable to Claude
   Haiku with `MODEL_PROVIDER`, as the live box is) with the published lists: the metrics, the areas,
   the periods and the approved calculations. To keep each call small, a question about the ledger
   gets the ledger's lists, a question about Brazil's data gets those, and anything else gets both. A
   city's name adds one line: the state and grid region that stand in for it.
3. The model returns a JSON request such as
   `{"metric":"average_load_mwmed","subsystem":"S","period":"2020-04-15"}`. The Worker checks every
   field against the lists and refuses anything else with the valid names, as
   `pipelines/semantic-layer/semantic_query.py` does.
4. The Worker reads the governed rows for that request from D1, or runs one of the four approved
   calculations' SQL over them.
5. The answer is written from a template: the figure, the definition used, the period, the source,
   and what the figure cannot show. A question that asks why gets the figure with the caveat that the
   data cannot prove the cause, naming another factor. A question that fits two readings ("profit")
   gets one stated reading and the other reading's figure. A question outside v1's data is declined,
   saying what v1 holds, with the overview of the place it named or questions to try next. An answer
   for a city says which state or region it is for.

## What is in it

| File | What it does |
| --- | --- |
| `lists.yaml` | The published lists: the 26 metrics on main, in plain words, with their areas, the levels of detail and years offered, and what each cannot show. Definitions are never written here; they come from the semantic layer. |
| `build_governed.py` | Asks MetricFlow for every metric at every area and period the lists allow (850 queries) and writes `governed.sql` and `published.json`. `--check` exits 1 if either differs from a fresh build. |
| `governed.sql` | 49,471 figures for D1: a table of metrics (label, definition, unit, source), a table of figures (metric, grain, area, period, value) and the view that joins them, so each row a visitor reads holds its metric, grain, labels, value, unit, definition and source. |
| `published.json` | The lists as the Worker reads them, with the periods each metric covers, the calculations' SQL and the build's hash. |
| `sql/*.sql` | The approved calculations, as SQL over the governed rows: growth, change (with the gap to a second series), correlation, and before and after (with a control). |
| `router.mjs` | The router's prompt, written from the published lists, and the check every request must pass. |
| `answer.mjs` | Reads the governed rows (or runs a calculation) and writes the answer from templates. |
| `places.mjs` | Finds the city, state or grid region in a question, and gives the answers that need no model. A city name shared by several states is asked about, never guessed. |
| `overview.mjs` | Writes `overviews.json` (2020 for Brazil, each state and each grid region, and the starter answers, from the governed rows) and `cities.json` (from `data/reference/cities.csv`). |
| `route.mjs` | The `/ask-the-lab` route, built with the live box's own helpers (`pipelines/ledger-api/worker.mjs`). |
| `load_d1.py` | Loads a build into D1, all of it or none of it. |
| `test_run.mjs`, `export_questions.py`, `report.py` | The test run: the development questions through the Worker's code, scored by the benchmark's `score.py`, with every miss put down to its cause. |
| `panel.mjs` | Writes the recorded answers the January lab's page shows, from the saved test run. |
| `dev_requests.json` | The request written by hand for each development question, for the oracle run and the miss report. |

**Python and SQL make the numbers; JavaScript shows them.** `build_governed.py` and MetricFlow compute
every figure, SQL computes every calculation, and the Worker's JavaScript only looks rows up and
words them. The two languages meet through files (`governed.sql`, `published.json`) and never run
each other.

## The governed rows

| Data | Metrics | Areas | Periods |
| --- | --- | --- | --- |
| Synthetic ledger | revenue, cost of sales, opex, gross profit, operating profit, gross margin | all companies, each company; every company but one and each account by calendar month, quarter and year | every run of whole months, January 2025 to September 2026 (231) |
| Power load (ONS) | average load, energy, full days, the three changes against normal, the hourly change and their building blocks | Brazil and the four subsystems | days and ISO weeks of 2020 and 2021; months, quarters and years from 2018; the 24 hours of the day for each quarter and year |
| Economic activity (BCB) | IBC-Br before and after seasonal adjustment, its two changes, the two gaps against load | Brazil | months, quarters and years, 2017 to 2021 as each metric allows |
| Lockdown stringency (OxCGRT) | stringency by subsystem (two weightings) and by state | Brazil, the four subsystems, the 27 states | days, months, quarters and years of 2020 and 2021 (weeks for subsystems) |

**Licences.** Each figure keeps the licence of the data it comes from, and its metric's `source`
names it. The figures built on IBC-Br (`ibcbr`, `ibcbr_sa`, the two activity changes and the two gaps
against load) form a database derived from the Banco Central do Brasil's series under the Open
Database License (ODbL) 1.0, which is share-alike, so in `governed.sql` and `published.json` they carry
ODbL too, with ONS credited for the load in the gaps. The power load figures carry ONS's Creative
Commons Attribution licence, the stringency figures OxCGRT's CC BY 4.0, and the synthetic ledger's
figures this repository's MIT licence. The January data was downloaded on 28 November 2026
(`data/power-lockdown/README.md`).

The file is 4.8 MB. Against D1's limits on the free plan:

| Limit (Cloudflare docs) | D1 allows | One build uses |
| --- | --- | --- |
| [Database size](https://developers.cloudflare.com/d1/platform/limits/) | 500 MB | 4 MB for each build kept, measured in SQLite: the current one and the one before it, and an older one until a day with room drops it |
| [Statement length](https://developers.cloudflare.com/d1/platform/limits/) | 100 KB | 47 KB, the longest of 128 statements |
| [Rows written a day](https://developers.cloudflare.com/d1/platform/pricing/) | 100,000 for the account; past that, D1 refuses every query until 00:00 UTC | about 49,500: one per figure, as the tables have no index beyond their key. The day's runs together stay under 90,000 |
| [Queries per Worker call](https://developers.cloudflare.com/d1/platform/limits/) | 50 | 2 or 3 per question |

A rebuild writes the same bytes on any machine. DuckDB runs on one thread (`settings` in
`pipelines/semantic-layer/profiles.yml`), so every sum adds its parts in the same order, and values
are kept to 12 significant digits. CI runs `build_governed.py --check`.

## The approved calculations

The four calculations are setup D's `compute` (`pipelines/ask-benchmark/tools.py`) written as SQL:
growth (each period against the one before), change (the mean of the base periods against the mean of
the compared ones, with the gap to a second series in percentage points), correlation (Pearson's r over
matched periods) and before and after (with a control, the difference in differences). D1 has the math
they need: [its SQLite carries the math functions](https://developers.cloudflare.com/d1/sql-api/sql-statements/),
and `sqrt` and window functions also ran in Wrangler's local D1.

`compute` is the test oracle. `test_calculations.py` runs the 18 cases in `calc_fixtures.json`
through the SQL and through `compute`, and both give the same numbers, to `compute`'s 6 decimals
(it rounds two changes before it takes their gap, so a gap can differ by up to 1.5 millionths), and
refuse the same 6 cases. The Worker's test runs the same cases through the Worker's own code.

`change` and `growth` take levels. A metric that is already a change (`load_yoy_pct`, the gaps)
is refused there, with the level metrics to use instead, so v1 never reports a change of a change.

## Loading D1

`governed.sql` names its tables and its view after the build's hash. `load_d1.py` creates the new
build's tables beside the one visitors read, inserts the figures, checks the count of every metric
against `published.json`, and only then creates the view, in one statement. The Worker reads only the
view of the build it was deployed with, so a visitor sees the old build or the whole new one, never
part of one. A load that stops half-way leaves tables nobody reads; the next run drops them and
starts again. A build already loaded is left as it is. The previous build is kept, for the minutes
when the previous Worker is still serving.

D1's free plan allows 100,000 rows written a day for the account, and past that it refuses every
query, the live box's included, until 00:00 UTC
([D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/)). So every run keeps a line in
the `lab_loads` table with the rows it has written, updated after each statement, and the day's runs
together stay under 90,000. A load that could pass that stops before writing a figure. Builds older
than the previous one are dropped while the day's writes leave room for them, counted at full size
(D1 does not say what a `DROP` costs), and for the run's own load; after a load, that usually means
the next day.

The `ask-the-lab-load` workflow runs when a merge changes `governed.sql`, daily at 00:41 UTC, and from
the Actions tab. The daily run loads a build the day's budget left waiting and drops old builds; with
nothing to do, it reads, writes nothing and stops. The 100,000 rows are the account's, and `lab_loads`
counts only this loader, so if writes from elsewhere use them up, D1 refuses the run and the run fails
saying so; the first run after 00:00 UTC picks up from there. Workers Builds' own token cannot write to D1:
[the token it creates](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/#api-token)
has Workers Scripts, KV and R2 permissions, and no D1 one. So the load uses a token that can edit D1
and nothing else, kept in the `d1-load` environment, which only `main` may use.

**One-time setup (Felipe).** The token is pasted only into GitHub's secret field.

1. Cloudflare dashboard: the **Account API tokens** page (https://dash.cloudflare.com/?to=/:account/api-tokens),
   then **Create Token**. Under **Custom token**, select **Create custom token > Get started**. Name it `ask-the-lab-d1-load`. Under **Permissions**,
   choose **Account**, **D1**, **Edit**, and nothing else. Select **Continue to summary > Create token**,
   and copy it ([Cloudflare's steps](https://developers.cloudflare.com/d1/tutorials/import-to-d1-with-rest-api/)).
2. GitHub: the repository's **Settings > Environments > New environment**. Name it `d1-load`, then
   **Configure environment**. Under **Deployment branches**, choose **Selected branches and tags**,
   then **Add deployment branch or tag rule**: **Ref type** Branch, name pattern `main`, **Add rule**.
   Under **Environment secrets**, **Add Secret**: name `CF_D1_TOKEN`, the token as its value,
   **Add secret** ([GitHub's steps](https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/manage-environments)).
3. After the merge: **Actions > ask-the-lab-load > Run workflow** on `main`, if the secret was added
   after the merge's own run. The run page says how many figures were loaded and checked.

Until the build is loaded, `/ask-the-lab` answers 503 ("being updated") without calling the model or
counting the question.

## The test run

`ask-the-lab-test` runs the benchmark's development questions through the Worker's own code: the
router through Workers AI's REST API, the governed rows from a local SQLite copy of `governed.sql`.
Of the benchmark's 40 questions, the 13 held out are never exported, so they cannot be run.

[Run of 24 December 2026](https://github.com/felipealves7/felipealveslab/actions/runs/51540632042),
Qwen 3.8 27B, 3 runs of 27 questions, 5,120 neurons of the free 10,000 a day. Each request and score
is saved in `data/ask-the-lab/test-run.json`:

| | Right | Own data | Public fact | Relationship | Decline | Same across runs |
| --- | --- | --- | --- | --- | --- | --- |
| v1, the model building the requests | 69 of 81 | 21 of 21 | 12 of 18 | 21 of 21 | 15 of 21 | 27 of 27 |
| The same code, requests written by hand | 23 of 27 | 7 of 7 | 4 of 6 | 7 of 7 | 5 of 7 | – |

Every miss, with its cause:

| Questions | Misses | Cause |
| --- | --- | --- |
| D01 ("profit"), D02 ("March") | 6 | **Policy.** v1 answers with one stated reading and gives the other reading's figure, as decided; December's scorer still expects a decline. |
| P09, P10 | 6 | **Data.** They need regional activity (IBC-R, BCB series 25388 and 25400), not a governed metric yet, so v1 declines: the candidates for the next metrics. |

The [run of 9 December 2026](https://github.com/felipealves7/felipealveslab/actions/runs/48224118129)
gave 60 of 81. Its other 9 misses were the router's: on R01 and R03 the model asked for a change of
the year-on-year metrics instead of a change of the levels, and on R10 it declined. The prompt now
names the metrics that change and growth take, and carries an example on seasonal adjustment; all
three questions come back right in every run, and no other question changed its score.

The prompt was changed with these 27 questions in view, so this is a development score. v1 has not met
the 13 held-out questions; only their totals will be read.

The workflow's artifact expires, so each request is also printed in the job's log. A log's requests,
written back as a run file, can be answered again with `test_run.mjs --replay` and scored.

## Run

```
pip install -r pipelines/ask-benchmark/requirements.txt
python pipelines/ask-the-lab/build_governed.py            # after any change to the metrics or lists.yaml
python pipelines/ask-the-lab/build_governed.py --check    # exit 1 if a file is stale
python -m unittest discover -s pipelines/ask-the-lab      # calculations against compute; the D1 load
node --test pipelines/ask-the-lab/ask-the-lab.test.mjs    # prompt, checks, answers, the route
node pipelines/ask-the-lab/panel.mjs                      # the page's recorded answers; --check exits 1 if stale
node pipelines/ask-the-lab/overview.mjs                   # the overviews and cities; --check exits 1 if stale
python pipelines/ask-the-lab/load_d1.py --dry-run         # the load plan, no network
```

The test run: Actions > `ask-the-lab-test` > Run workflow, with runs, questions and a neuron budget
(at most 6,000 of the day's free 10,000, which the live box shares).

## Limits

- One router model, at temperature 0: three runs show consistency, not a spread of answers.
- The published lists bound what v1 can answer. Daily figures for power load start in 2020; listing
  by account, or every company but one, is by calendar month, quarter or year; there is no single
  figure for an arbitrary run of power months (v1 lists the months instead).
- A word that selects the prompt's half of the lists can miss: a question with no clue gets both halves,
  at about twice the cost.
- One request per question: a question in two parts (where restrictions were strictest, and where load
  fell most) gets one part answered.
- 27 development questions. A difference of two or three between versions is within what the wording
  of a few questions can move; the held-out 13 tell a real improvement from one fitted to these.
