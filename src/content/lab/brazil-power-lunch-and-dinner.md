---
title: "At lunch, Brazil throws power away. By dinner, it can cost 28 times more."
type: "research study"
lane: "wildcard"
format: "story"
field: "Energy"
status: "live"
question: "Why can the same power in Brazil cost 28 times more at dinner than it did at lunch?"
finding: "At lunch, the sun gives Brazil more power than it can use, and some is thrown away. By six the sun is gone, and on 1 September 2026 the same power cost 28 times more."
answer:
  value: "28×"
  label: "what power for the same shower cost at six in the evening against lunch, on 1 September 2026"
payer: "Anyone who buys, sells or stores power in Brazil by the hour: traders, battery developers, factories that can choose when to run, and the regulator designing prices that change with the hour."
dataSource: "CCEE open data, hourly price (PLD) for the southeast, 2021 to 14 Nov 2026; ONS open data, hourly energy balance by subsystem and half-hourly wind and solar generation held back, retrieved 24 Dec 2026."
dataLicence: "CC BY 4.0 for CCEE and Creative Commons Attribution for ONS, as named on each dataset page. Attribution: Câmara de Comercialização de Energia Elétrica (CCEE); Operador Nacional do Sistema Elétrico (ONS)."
dataFreshness: 2026-11-14
synthetic: false
limits: "One of Brazil's four price regions, the southeast. 1 September 2026 is an extreme day: the price touched its ceiling on 3 of 318 days. On a normal day of 2026 the most expensive hour cost 4.3 times the cheapest, and in October and November the price was mostly flat again."
skills: "Three public sources joined hour by hour, a data contract on the prices, and JavaScript for the pipeline and the picture"
runningCost: "US$0 a month. The page reads saved data. No scheduled job and no live service."
builtBy: "https://github.com/felipealves7/felipealveslab/pull/131"
published: 2026-12-24
---

## The story

Every line is a Tuesday, from 2021 at the back to 2026 at the front. Where it climbs, power got more expensive. Scroll, and I'll take you through the orange one.

### Take the first of September.

At six in the morning, the power to heat a ten-minute shower costs 16 cents.

### By lunch, the same shower costs 5 cents.

That's as low as the rules let it go.

### At six in the evening, it costs R$1.48.

That's as high as the rules let it go. Same shower, same day.

### I assumed everybody had got home and switched something on.

It's a good explanation, and it's wrong. At six, Brazil was using only 3% more power than at lunch.

### What went home was the sun.

At lunch it was making almost half of the country's power. By six, none of it.

### It's a cook who makes too much lunch and leaves before dinner.

One Sunday in October, at ten in the morning, Brazil threw away half as much power as it was using.

### It wasn't like this when I worked there.

I was at CCEE, where this price is calculated, when it started changing by the hour, in January 2021. Most days, it didn't bother.

### 2021

32 of its 52 Tuesdays cost the same all day.

### The canyon is lunch. The mountains are dinner.

There are more solar panels every year, and every evening they all stop at once. On a normal day in 2026, the most expensive hour cost four times the cheapest.

### Your turn. Drag the sun.

Or pull the years back and watch the mountains go.

## Is it really the sun?

It sounded too easy, so I tried to break it. If the sun is behind this, a sunny working day should jump more between lunch and dinner than a cloudy one in the same month. In nine months out of eleven, it did.

It isn't only the sun, though. In 2021 the price was high all day for months, and in 2022 and 2023 it was low all day. The sun didn't set the price back then. It just wasn't strong enough to dig a hole in it.

## Does it reach your bill?

No. This is what power companies pay each other. At home in Brazil you almost certainly pay the same at lunch and at six. [Fewer than one home or small business in a thousand](https://canalsolar.com.br/wp-content/uploads/2026/11/nota-aneel-tarifa-hora-certa.pdf) has a price that changes with the hour, so nobody has a reason to wait for the sun.

The regulator wants to start changing that in April 2028, with the biggest users.

## Can't they keep some lunch for dinner?

That's what batteries are for. In December 2026 Brazil held [its first battery auctions](https://www.gov.br/mme/pt-br/assuntos/noticias/dezembro-26/com-alta-competitividade-leilao-de-baterias-contrata-3-gw-e-garante-r-20-bilhoes-em-investimentos) and signed up 3 gigawatts of them, ready from August 2028. At ten in the morning, on an average day in 2026, it was throwing away 10.

What it threw away between January and mid-November would have run [one in seven Brazilian homes](https://www.epe.gov.br/sites-pt/publicacoes-dados-abertos/publicacoes/PublicacoesArquivos/publicacao-160/topico-168/anuario-factsheet.pdf) for a whole year.

## If you want to check my work

<details>
<summary>How I know</summary>

I put three public records side by side, hour by hour: the price, what the country used and made, and what the wind and solar farms were told not to make. That's 51,456 hours, with none missing.

### Year by year

| Year | Noon | 6 pm | 6 pm ÷ noon | Flat Tuesdays |
| --- | --- | --- | --- | --- |
| 2021 | 282 | 297 | 1.1 | 32 of 52 |
| 2022 | 59 | 60 | 1.0 | 44 of 52 |
| 2023 | 69 | 78 | 1.1 | 48 of 52 |
| 2024 | 112 | 170 | 1.5 | 31 of 53 |
| 2025 | 136 | 284 | 2.1 | 6 of 52 |
| 2026 | 95 | 349 | 3.7 | 4 of 45 |

Average price over every day of the year, in R$ per megawatt-hour, southeast Brazil. 2026 runs to 14 November. A Tuesday is flat when its most expensive hour is within 10% of its cheapest.

### The sunny-day test

I split the working days of each month of 2026 in two, by how much solar power Brazil made between 9 am and 3 pm. Then I measured how far the price climbed from lunch (11 am to 2 pm) to the evening (6 to 9 pm) in each half, in R$ per megawatt-hour. **The sunnier half climbed more in 9 of 11 months.** April and October are the two misses.

| Month of 2026 | Sunnier half | Cloudier half |
| --- | --- | --- |
| January | 72 | 58 |
| February | 289 | 125 |
| March | 648 | 528 |
| April | 289 | 349 |
| May | 230 | 223 |
| June | 121 | 93 |
| July | 215 | 169 |
| August | 276 | 177 |
| September | 402 | 229 |
| October | 217 | 262 |
| November, to the 14th | 85 | 0 |

### What each number is

- **The shower.** [An ordinary electric one uses 5,500 watts](https://canaltech.com.br/eletro/quanto-um-chuveiro-eletrico-pesa-na-conta-de-luz-fizemos-as-contas/), so ten minutes take 0.917 kilowatt-hours. At R$57.31 per megawatt-hour that costs 5 cents. At R$1,611.04 it costs R$1.48. Wires and taxes aren't in it.
- **28×.** On 1 September 2026, 6 pm cost R$1,611.04 per megawatt-hour and noon cost R$57.31. That's 28.1 times as much.
- **The limits.** For 2026 the regulator set [a floor of R$57.31 and an hourly ceiling of R$1,611.04](https://canalsolar.com.br/aneel-define-limite-pld-2026/). Noon was at the floor on 249 of 318 days.
- **The height of a line** is how far the price is above that day's cheapest hour, on the same scale for every line.
- **Why Tuesdays.** One working day a week keeps the picture readable. In 2026, 6 pm cost between 3.2 and 4.2 times as much as noon on every day of the week.
- **A normal day in 2026** is the middle one: its most expensive hour cost 4.3 times its cheapest. In 2021 it was 1.09.
- **1 September 2026.** Brazil used 91.9 gigawatts at noon and 94.7 at 6 pm. The sun made 42.4 of the first and 0.1 of the second.
- **The Sunday** is 4 October 2026. At 10 am Brazil used 69.3 gigawatts, and wind and solar farms were held back by 33.7.
- **Thrown away in 2026:** 25.7 terawatt-hours to 14 November, 80% of it between 7 am and 4 pm. Wind was 17.9 of that and solar 7.8. The grid operator can hold back the big farms, but it [has no direct line to the panels on people's roofs](https://canalsolar.com.br/quando-sobra-sol-23-agosto-sistema-eletrico/), so a sunny lunch stops wind farms too. Homes used 176.5 in 2024, so it's 14.6% of a year.

### Run it again

- `node pipelines/power-by-hour/fetch.mjs` downloads the grid operator's 28 files and writes the hours to `data/power-by-hour/`, with the address and checksum of each file.
- `node pipelines/power-by-hour/analyse.mjs` writes `results.json`, every figure on this page, and `story.json`, what the picture draws.
- `node --test pipelines/power-by-hour/power-by-hour.test.mjs scripts/story-pages.test.mjs` checks both, and that every number in the story is the saved one.

</details>

<details>
<summary>What could make this wrong</summary>

- **1 September is an extreme day.** The price touched its ceiling on three days out of 318: 30 March, 31 August and 1 September.
- **October and November were flat again.** The front of the picture is nearly as calm as the back, because the price has sat at its floor for 87% of the hours since 1 October. The canyon isn't there every month.
- **The sunny-day test has two misses,** April and October, and I haven't found out why. The noon price itself barely differs between sunny and cloudy days, because it's already at the floor.
- **The sun is counted differently before 29 April 2023.** Panels on roofs only enter the operator's file on that day, and the daily peak jumps from about 6 to 15 gigawatts. Before it, the page counts only the big solar farms.
- **"Thrown away" is the operator's estimate** of what the farms could have made. About 70% is marked as too much power for the country to use. The rest is limits in the grid.
- **One region.** The price is for the southeast, one of Brazil's four price regions. What the country used, made and threw away is for all of them.

</details>

<details>
<summary>How it was built</summary>

- **Prices:** [CCEE open data](https://dadosabertos.ccee.org.br/dataset/pld_horario), hourly PLD, CC BY 4.0. They pass the 13 checks in [the data contract I wrote for them](/lab/brazil-power-price-contract). The hourly price [started on 1 January 2021](https://www.gazetadopovo.com.br/economia/preco-energia-setor-eletrico-pld-horario-o-que-e/). Before that it was set by the week.
- **What Brazil used, and the sun:** ONS open data, [hourly energy balance by subsystem](https://dados.ons.org.br/dataset/balanco-energia-subsistema), Creative Commons Attribution, added up for the four subsystems.
- **Thrown away:** ONS open data, half-hourly records of [wind](https://dados.ons.org.br/dataset/restricao_coff_eolica_usi) and [solar](https://dados.ons.org.br/dataset/restricao_coff_fotovoltaica) farms held back, Creative Commons Attribution, using the final verified figure (`val_geracaonaorealizadaapuradafinal`).
- **The picture** is drawn in plain JavaScript on a canvas (`public/js/story.js` and `public/js/story-power.js`), with no library and nothing fetched. Without JavaScript, the page shows a still of it and the same words.
- **Type:** research study, on real public data. Nothing here is synthetic.
- **Pull request:** https://github.com/felipealves7/felipealveslab/pull/131
- **Running cost:** US$0 a month. The page reads saved data, with no scheduled job and no live service.

</details>
