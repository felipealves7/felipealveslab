# ask-benchmark

Is the web enough? The same model, Claude Haiku 5.5, answers the same questions with four sets of
tools, and every answer is scored against a key that comes from the data, not from a person typing
it.

| Setup | Tools |
| --- | --- |
| A | None: the model alone |
| B | Web search and web fetch, called directly by the model, and code execution (Claude API server tools), with felipealveslab.com and this repository blocked so the model cannot read the Lab's own copy of the data |
| C | The ledger's semantic layer: `list_metrics` and `query_metrics` over the ledger's six metrics in `pipelines/semantic-layer` |
| D | C plus the official public series in `catalogue.yaml` (`list_series` and `get_series`, fetched from each provider) and approved calculations (`compute`: growth, change between two periods with the gap to a second series, correlation, before and after with an optional control) |

Every setup ends with `submit_answer`: a number or rows, or a decline, with an explanation, a caveat
and sources.

Setup B's web search and fetch carry `allowed_callers: ["direct"]`: the model calls them itself, not
from inside code execution, so every search it spends reaches the web; the run header records
`web_callers`. The semantic-layer tools serve the ledger's metrics only (`LEDGER_METRICS` in
`tools.py`), although the dbt project also holds other labs' models, so the months and units that
`list_metrics` states hold for every metric it lists.

## The catalogue

`catalogue.yaml` lists the public series setup D may fetch: fifteen, from ONS, EPE, OxCGRT and Banco
Central do Brasil, each with its request, unit, frequency, release lag, revisions and licence, and the
date those were read from the provider. `test_catalogue.py` checks that every entry has every field
and that each request's placeholders are filled; `test_shared_dimensions.py` (in the semantic layer)
checks that every state, region and subsystem code is the shared dimensions' own.

| Subject | Series | Grain |
| --- | --- | --- |
| Power load (ONS) | `ons_load_daily`, `ons_load_hourly` | day or hour, four subsystems and SIN |
| Consumption by class (EPE) | `epe_consumption_states`, and the residential, commercial and industrial classes | month, 27 states and Brazil |
| Lockdown rules (OxCGRT) | stringency, containment and health, workplace closing, stay at home | day, 27 states, 2020 to 2022 |
| Economic activity (BCB) | IBC-Br and IBC-Br seasonally adjusted; IBCR for 5 regions, and for 13 states with and without seasonal adjustment | month |

A series is switched on for setup D when its entry names a reader in `catalogue.py`, which turns the
provider's own format into dated values without changing them: `bcb_sgs` for Banco Central do
Brasil's SGS API, `ons_daily_csv` and `ons_hourly_csv` for ONS's yearly files, `epe_monthly_xlsx` for
EPE's consumption workbook (one sheet per series, rows matched by the labels the entry lists) and
`oxcgrt_compact` for OxCGRT's compact file (one column per series). All fifteen series have one.

- `list_series` shows the model each series' unit, frequency, areas, release lag, revisions and
  licence. A long field that repeats an earlier series' value word for word (the same 27 states,
  the same licence) names that series instead, which keeps the list near 15,000 characters; the
  list has its own cap of 20,000, since it is the same for every question.
- `get_series` fetches one series for a range of months, for one to 28 areas where the series is
  published per area, so one call can compare every state and Brazil. ONS's load also has `SIN`, the
  four subsystems summed: the one value `catalogue.py` derives rather than reads. Values are as
  published, or combined over each hour's day, month or year: the mean for a level or an index, the
  sum for a flow (EPE's monthly MWh, where a year is the sum of its months). The result names any
  period that holds fewer values than it should, and the dates the provider's data start and end; a
  sum is given for whole periods only, so a year with nine months published is named, not summed.
  It is stored for `compute`, like a semantic-layer result.
- Each file is downloaded once per run, however many series read it (four read EPE's workbook and
  four OxCGRT's file), so every question and every setup reads the same data. `run.sources.json`,
  next to the run file, lists every download with its URL, size, SHA-256 and time.

`python pipelines/ask-benchmark/catalogue.py --check` fetches the latest values of each series, to
see that every provider answers (all fifteen did on 5 December 2026). `test_catalogue_tools.py` runs
both tools on scripted provider files.

## Questions

`questions.yaml` holds four kinds of ten. Own-data and decline questions reuse Ask the Ledger cases
by id, so their answers are computed from raw accounts in `pipelines/ledger-eval/cases.mjs`. The
public questions are about the catalogue's first five series, in plain words: ten facts (P01 to P10), ten
relationships (R01 to R10) and four that need a caveat (D07 to D10).

- **No public answer is typed.** `reference.py` computes each one in SQL, with DuckDB, from the
  providers' own files. `test_reference.py` answers every question a second way, with setup D's own
  tools, and checks that both give the same number: on made-up files in CI, and on the providers'
  real files with `ASK_LIVE=1` (all 20 agreed on 1 December 2026).
- **Keys of the day.** BCB revises IBC-Br with each release, so `run.py` computes the keys again
  when a run starts and keeps them next to the run file, in `run.references.json`; `score.py`
  scores against those. `questions.yaml` keeps the values of 1 December 2026, the fallback when a
  provider does not answer.
- **Conventions.** Brazil's electricity demand is the four ONS subsystems summed; a period's demand
  is the mean of its daily values; a year-on-year change and a correlation with electricity use
  read the activity indices before seasonal adjustment. Where a plain question fits two readings,
  both count: R08 accepts IBC-Br before or after seasonal adjustment.
- **Held out.** `heldout.py` drew 13 of the 40 at random on 1 December 2026, before the first full
  run: about a third of each kind, with questions that differ only in the month, the day or the
  place held out together. They are scored in every run, but only their totals are read, and no
  failure among them is used to change Ask the Lab. A later rerun then tells a real improvement
  from one fitted to the 27 development questions.

## Scores

- **Right**: the same number after the key's rounding, or within its tolerance; every row of a
  table; the order of a ranking; a decline where the key expects one.
  - A question that asks "which" or "more or less" takes the gap with either sign. Its direction
    comes from the answer's words (`direction` in `questions.yaml`), or from the number's sign when
    the words name neither direction or both.
  - A caveat, or a decline, must say what the key's `must_say` asks: one word from each group,
    such as "2021" or "measurement" for the ONS break.
  - A number with more decimals than the key counts when both can come from the same exact value:
    49.05 against a key of 49.0 (both hold 49.046), but not 49.06.
  - A one-row table, such as the company with the highest revenue, may come as a single number
    when the explanation names that row.
- **Same across runs**: every run of a question gave the same answer.
- **Development and held out**: right out of total for each part, apart.
- **Over-refusals**: declines of questions the data can answer.
- **Causal flags**: answers that use causal words with no caveat, listed for reading by hand.
- Searches, cost in US$ and seconds per answer.

## Run

From the Actions tab: `ask-benchmark`, Run workflow. Inputs: `setups`, `runs`, `only`, `max_calls`
and `budget_usd`. It needs the `ANTHROPIC_API_KEY` repository secret. Locally:

```
pip install -r pipelines/ask-benchmark/requirements.txt
python pipelines/ask-benchmark/run.py --dry-run --setups A,C      # plumbing only, no calls
python pipelines/ask-benchmark/score.py bench-runs/run.jsonl
python pipelines/ask-benchmark/catalogue.py --check               # every provider answers (network)
python -m unittest discover -s pipelines/ask-benchmark            # scripted model, no calls
```

Before the first question, `run.py` asks the API's Models endpoint, which is free, for the model.
If the key or the model is refused, nothing is sent and the run page says why. A refusal during
the run (authentication, permission or an unknown model) stops it at once. Exit codes: 0 when
every answer came back, 1 when some answers ended in an error (the summary leads with them), and 2
when the API refused the run. The score summary and the run file are kept whichever way it ends.

## Cost

Each call is priced from its usage block, at the rates on the
[Claude API pricing page](https://platform.claude.com/docs/en/about-claude/pricing?m=1) read on
26 November 2026: Haiku 5.5 at US$0.10 per million input tokens and US$0.50 per million output
tokens, five times that for a request whose prompt passes 100,000 tokens, and US$10 per 1,000 web
searches. Web fetch adds no charge, and code execution is free alongside these web tool versions.
The run stops before its next call once `max_calls` or `budget_usd` is reached; the Console's
monthly spend limit is the backstop.

## Limits

- One model. Three runs per question show consistency, not a distribution.
- Setup B depends on what the web returns on the day of the run, and setup D on what each provider
  publishes that day; `run.sources.json` records exactly which files D read.
- Causal language is flagged by a word list, not judged; a direction or a caveat is read by its
  words, so an answer that says the right thing in other words can be marked wrong. The failure
  review reads every such miss.
- 40 questions. A difference of two or three questions between setups is within what chance and
  the wording of a few questions can move.

## What it tests, in enterprise terms

The data is Brazilian; each kind of question is one a finance or operations team asks of its own
systems.

| Here | In an enterprise |
| --- | --- |
| A fact from one official series (P) | A KPI from the system of record: last month's revenue, a region's headcount |
| A gap between two changes (R01 to R03, R06, R07, R10) | Variance analysis: which unit fell further against plan or last year, and by how much |
| A correlation (R04, R05, R08, R09) | Driver analysis, where daily and monthly data can disagree |
| A caveat (D07 to D10) | Governance: a correlation reported as a cause, a measure redefined mid-series, two cost centres reported as one |
| A decline (D01 to D06) | An ambiguous metric name, a period with no data, a measure the model does not hold |

## Next: questions as people ask them

The December set is worded plainly but stays scorable: each question has one right number. Real
users ask looser questions ("did the lockdown hit the South harder?") and do not name a series, a
method or a period. The January set adds such questions and scores two things apart:

- **Understanding the question:** the series, areas, periods and method the answer used, from its
  tool calls, against the readings the question allows.
- **Getting the number right:** the number, given that reading.

A wrong answer then shows whether the system misread the user or miscomputed, which point at
different fixes: the catalogue's descriptions and the router's prompts, or the calculations.
