# Ask the Lab: saved test run and page panel

- **Source:** `pipelines/ask-the-lab/`, answering from the Lab's governed metrics. The figures come from ONS (power load, Creative Commons Attribution), Banco Central do Brasil (IBC-Br, ODbL) and OxCGRT (lockdown stringency, CC BY 4.0), as downloaded on 28 November 2026, and from the Lab's synthetic ledger. Each answer names its source.
- **Synthetic:** the ledger questions only (ids starting with O, and D01 to D06). Everything on Brazil is public data.
- **Date:** test run of 24 December 2026, [on GitHub Actions](https://github.com/felipealves7/felipealveslab/actions/runs/51540632042).
- **Update cadence:** none. A new test run replaces both files.

| File | What it holds |
| --- | --- |
| `test-run.json` | The 27 development questions, three runs each: the request the model wrote, the outcome, and whether it scored right |
| `panel.json` | The five answers shown on `/lab/brazil-lockdown-power-load`, written by `node pipelines/ask-the-lab/panel.mjs` from the requests in the test run. `--check` exits 1 if it is stale |
