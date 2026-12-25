# Ask the Ledger benchmark: saved runs

The benchmark behind the December result on `/lab/ask-the-ledger`: one model, Claude Haiku 5.5, answers
40 questions three times each with four sets of tools (`pipelines/ask-benchmark/`).

## 2026-12

- **Source:** GitHub Actions, workflow `ask-benchmark`, 4 December 2026. Setups A, C and D from runs 5
  to 8 (one batch of ten questions each); setup B from runs 10 and 11, after pull request #112 made its
  web search and fetch direct calls. The run file's header records each batch, its caps and the keys
  used. Setup B's first answers, from runs 5 to 8, are not in this file.
- **Data in the answers:** the synthetic ledger (`data/ask-the-ledger/`) and five official Brazilian
  series named in `pipelines/ask-benchmark/catalogue.yaml`, with their licences: ONS daily load
  (Creative Commons Attribution), the Oxford COVID-19 Government Response Tracker's state indices
  (CC BY 4.0) and Banco Central do Brasil's IBC-Br and IBCR (ODbL 1.0). The keys in
  `run.references.json` are computed from those files by `reference.py`; its BCB-derived values carry
  ODbL.
- **Licence of the files:** the answers, scores and code are this repository's (MIT), apart from the
  ODbL values above.
- **Synthetic:** the ledger is; the public series are real.
- **Cadence:** one saved folder per run of the whole set. A rerun adds its own.

## Files

- `run.jsonl`: 480 answers, one per line, after a header line. Includes the answers to the 13 sealed
  questions, so the scores can be recomputed; agents working on fixes read only their totals.
  Each answer line has `question`, `setup` (A to D), `run` (1 to 3), `kind`, `split` (`dev` or
  `heldout`), `answer` (`outcome`, `value` and `unit`, or `rows`, with `explanation` and `caveat`),
  `calls`, `input_tokens`, `output_tokens`, `cost_usd` (US$ at the list prices in the header),
  `searches`, `tool_calls` (each tool and its input), `seconds`, `stop` and `error`.
- `run.references.json`: the keys of the day, computed at 09:54 and 10:08 UTC, and again at 16:56 UTC
  for setup B's rerun; all three are identical.
- `run.scores.json`: the scores as marked on 4 December 2026, with the word lists then in
  `questions.yaml`. The page reports these.
- `run.rescored.json`: the same answers marked with the D07 and D09 word lists from pull request #114.
  `pipelines/ask-benchmark/test_saved_runs.py` marks the answers again and checks these totals.
- `pairs.json`: the 13 practice questions on public numbers with what setups B and D answered, each three
  times, for "Same question, two answers" on the page. Written by `pipelines/ask-benchmark/export_pairs.py`,
  which leaves the sealed questions out. The right answers come from `run.references.json` and carry its
  licences.

To mark the answers again, copy `run.jsonl` and `run.references.json` to another folder first:
`score.py` writes `run.scores.json` next to the file it reads.
