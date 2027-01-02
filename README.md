# felipealveslab

Source for [felipealveslab.com](https://felipealveslab.com): Felipe Alves's portfolio and Data & AI Lab.

Felipe directs the Lab: he sets the questions, the rules and the acceptance bar, and merges what
ships. Four Claude agents (Scout, Builder, Critic, Keeper) do the research, building, review and
maintenance under those rules, in public. The operating model and its record:
[How the Lab is built](https://felipealveslab.com/lab/how-its-built).

## Lab exhibits

Each exhibit is a page backed by code, saved output and tests in this repository.

| Exhibit | What it shows | Data |
| --- | --- | --- |
| [At lunch, Brazil throws power away. By dinner, it can cost 28 times more.](https://felipealveslab.com/lab/brazil-power-lunch-and-dinner) | Six years of Brazil's hourly power price beside what the country used, what the sun made and what was thrown away, told as a story in one picture you can drag | CCEE and ONS open data |
| [The rain came back. Brazil's dams still fell short.](https://felipealveslab.com/lab/brazil-gsf) | The GSF, the share of the power they may sell that Brazil's big dams deliver, explained from one dam up and told as a story in one picture you can drag; under it, twelve years of months through dbt and DuckDB, and how much of its guarantee a dam should sell | ONS and CCEE open data, Ministry of Mines and Energy, EPE |
| [In 2020, Brazil had a weekend that lasted 74 days.](https://felipealveslab.com/lab/brazil-lockdown-power-load) | Every day of 2020 named after the ordinary day its power use looked like, hour by hour, told as a story; under it, the load by region against 2018 and 2019, the lockdown rules of each state, and the semantic layer's docs | ONS, OxCGRT, BCB IBC-Br |
| [Every March, the US loses an hour. And about 30 lives.](https://felipealveslab.com/lab/spring-clock-change-road-deaths) | US road deaths in the work week after the spring clock change, piled up state by state until the pattern shows, and checked against springs without the change, Arizona and Hawaii and placebo dates | NHTSA FARS, IANA tz |
| [For 27 days, Brazil’s power prices had an extra zero. In the date.](https://felipealveslab.com/lab/brazil-power-price-contract) | A 13-check data contract on Brazil's hourly spot price, with month fingerprints to catch restated months | CCEE open data |
| [A cancelled flight is never late.](https://felipealveslab.com/lab/aviation-reliability) | Eight months of US flights standing on a ruler that balances at their average delay, told as a story in one picture you can drag; under it, 11.7 million flights through dbt and DuckDB with every figure checked against the raw counts, and the dashboard in Tableau | BTS on-time data |
| [Six of the world’s runways are zero feet long.](https://felipealveslab.com/lab/airport-data-contract) | A weekly pipeline that gates public reference data through a written contract of 19 rules, replayed step by step | OurAirports |
| [I gave an AI the whole internet. It got 6 answers out of 60.](https://felipealveslab.com/lab/ask-the-ledger) | An exam for AI answers on numbers: the whole web against five official files and a semantic layer, then a live, capped question box and a benchmark of four models on a company's ledger | ONS, OxCGRT, BCB; a synthetic ledger |

## How it is built

- Rules every agent follows: [`CLAUDE.md`](CLAUDE.md)
- What steers the research: [`interests.yml`](interests.yml); the tools the Lab adopts, trials and holds: [`stack-radar.yml`](stack-radar.yml)
- The agents' prompts: [`.claude/prompts/`](.claude/prompts/)

Stack: Astro, hosted on Cloudflare Pages. Lab pipelines run in plain Node; the flight-reliability
project runs in Python and dbt on DuckDB: its code is in `pipelines/aviation-reliability/project/`,
rebuilt in GitHub Actions from the BTS archives, and its saved outputs are in
`data/aviation-reliability/`. The Lab and case-study charts are made with Altair in Python, in one
site theme (`charts/`). The Ask the Ledger live box is a Cloudflare Worker on Workers AI and D1.
Tests and build checks run in GitHub Actions.

## Layout

- `src/pages/`: the home page, which lists every piece by subject, About, behind the scenes, eight case studies, 404, the operating-model page and the exhibit page template. `/work` and `/lab` lead to the home page's list.
- `src/content/lab/`: one Markdown page per exhibit; `src/content.config.ts` is their schema.
- `src/data/records.ts`: the hand-built pages (the case studies and sinalvo) as records; `src/lib/records.mjs` merges them with the Lab pages into one list of pieces. `src/data/home.ts`: the order the home page shows them in, by subject, with the professional line and the skills of each. `src/data/profile.ts`: the timeline of milestones on About.
- `src/lib/home/`: the home page's opening picture, drawn from data and lit by the reader's own hour (`land.mjs`, `hero.js`), the small drawing of every piece (`pictures.mjs`), and the two ways on that end every page (`subjects.mjs`).
- `public/assets/share/`: the picture a shared link shows, one per piece. `node scripts/share-images.mjs` makes them with Chrome from each piece's title, drawing and data; `scripts/share-images.test.mjs` checks that they are up to date.
- `src/layouts/Base.astro`, `src/layouts/CaseLayout.astro`, `src/components/`: shared page frame, header and footer, the short page every Work case is (title, picture, a few sentences, the facts, the rest folded), the rows of the home page's list, the exhibits' charts and explorers, and the worked examples inside the cases.
- `src/components/ShortPage.astro`, `src/lib/lab/short.mjs`: a Lab page on one short page (`format: short`), laid out like a Work case. sinalvo, the product test in `src/pages/case-studies/`, uses the same layout.
- `src/components/StoryPage.astro`, `src/lib/stories/`, `public/js/story.js` and `public/css/lab-story.css`: a Lab page told as a story (`format: story`): one picture on a canvas that the scroll moves, its still and data made at build time, then the reader's own handles. Each story adds its picture, such as `public/js/story-power.js`.
- `src/lib/`: build-time code behind the charts, the airport replay and the Work cases' examples. Those examples and the Work explainers use synthetic data, the same on every build; the sinalvo case study's charts (`src/lib/case-studies/`) read recorded results from `data/sinalvo/`.
- `src/lib/pictures/`: the picture under the title of each Work case and each short Lab page, drawn to SVG at build time from the data the page explains, once for a phone and once for a wide screen. `scripts/pictures.test.mjs` checks what each one says.
- `charts/`: charts made with Altair in Python, with the site's chart theme. `python3 charts/build.py` writes each chart's Vega-Lite spec to `src/charts/`; the build draws it to SVG (`src/lib/charts/`) and the page runs it with Vega.
- `pipelines/`: each exhibit's pipeline, with its tests next to it.
- `data/`: saved outputs and small datasets, each with a `README` stating source, licence and date.
- `public/`: stylesheets (`public/css/tokens.css` and `public/css/base.css` on every page, then at most two of the page's own: its world's, such as `public/css/lab.css`, and one for a page with pieces of its own; later files override earlier ones), the site's typeface, B612, and the CV's, Inter, with their licences (`public/fonts/`), page scripts, images, video, the CV and `_headers` (security headers and caching). Pages ask for stylesheets and scripts by their content (`src/lib/versioned.mjs`), so a browser can keep them and never pairs a page with an older file.
- `cv/`: the CV's source, `cv/felipe-alves-cv.html`, in the site's colours. `node scripts/cv-pdf.mjs` prints it with Chrome to `public/cv/felipe-alves-cv.pdf`, the file every CV link opens, and records both files' checksums; `scripts/cv.test.mjs` checks that the CV states the site's facts in the site's words and that the PDF was printed from the current source.
- `scripts/`: repository checks and page tests run by CI. `scripts/check-links.mjs` fails if any internal link, asset or stylesheet reference does not exist; `scripts/contrast.test.mjs` fails if a colour pair in `public/css/tokens.css` is under 4.5:1 for text or 3:1 for controls; `scripts/stylesheets.test.mjs` fails if a page loads more than four stylesheets, if no page loads one of them, or if one brings back the colours or variable names of an older design; `scripts/home.test.mjs` holds the home page's list to each piece's page and saved data.

```sh
npm install
npm run dev      # local site
npm run build    # production build; fails on a malformed Lab page
npm test         # repository checks, page tests and pipeline tests
```

Code is MIT licensed (see `LICENSE`). Written content on the site is not covered by that licence.
