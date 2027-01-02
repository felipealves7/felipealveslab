---
title: "The rain came back. Brazil's dams still fell short."
subject: "GSF, the Generation Scaling Factor"
type: "research study"
lane: "data engineering"
format: "story"
field: "Energy"
status: "live"
question: "Brazil's GSF is the share of the power they may sell that the big dams really deliver. It has been under 100% every year since 2014. How much of that is drought, where does the rest go, and how much should a dam sell ahead?"
finding: "In 2023 the rivers brought enough for Brazil's dams to deliver 100% of what they may sell. The GSF, the share they did deliver, ended at 90%: the rest went over the top. Dry rivers explain about two thirds of what was missing from 2019 to 2026."
answer:
  value: "90%"
  label: "Brazil's GSF in 2023, a year when the rivers brought enough for 100%"
payer: "Dam owners deciding how much power to sell ahead, energy traders and large consumers who carry the GSF in their contracts, and the ministry that sets each dam's guarantee."
dataSource: "ONS: hourly generation by plant and by source, daily stored energy, hourly spilled energy that could have been generated, weekly operating cost (https://dados.ons.org.br). CCEE: monthly energy pool table and hourly price (https://dadosabertos.ccee.org.br), and InfoMercado bulletins. Ministry of Mines and Energy: monthly electric system bulletins, 2019 to 2023. EPE: the 2017 review of each dam's guarantee. Downloaded 1 Jan 2027."
dataLicence: "ONS and CCEE open data: Creative Commons Attribution, as stated on each dataset page. Ministry bulletins and EPE's review: public documents, used for their published figures, with attribution."
dataFreshness: 2027-01-01
synthetic: false
limits: "The dams share one pool, so the GSF says nothing about a single dam. 2026 runs to November. The data shows that usable water was let go and when, not how much was down to solar power, full power lines or full lakes."
skills: "SQL and dbt on DuckDB with 33 data tests, an energy balance across the public records of four institutions, hedging with a bootstrap and a held-out period, Python, and JavaScript for the picture"
runningCost: "US$0 a month. The page, its picture and the dbt docs are files served with this site."
builtBy: "https://github.com/felipealves7/felipealveslab/pull/139"
published: 2027-01-01
---

## The story

Each glass is a year of Brazil's big dams. The line is all the power they were allowed to sell. Black is the share they delivered, the GSF. Orange is water that came and never became power.

### Say you own a dam.

The government lets it sell 100 MW, enough for 400,000 homes. You sell all of it ahead, the way farmers sell oranges before the harvest.

### You don't choose when it runs.

The same water passes through 16 dams, one below the other. If one holds it back, those below run short. So one national operator, ONS, decides for all of them.

### So all the dams share one pot.

Otherwise the ones told to wait would lose out. Every owner gets the same % of what they may sell. That % is the GSF, the Generation Scaling Factor.

### You sold 100 MW. You got 73 MW.

That was 2021, with a GSF of 73%. You had to buy the other 27 MW in a drought, when power gets expensive.

### The GSF has been under 100% every year since 2014.

That's 13 years in a row, dry ones and wet ones. These are the last eight.

### Then it rained.

In 2023 the rivers brought enough for 100%. The GSF was 90%. The other 10% went over the top.

### It happened in 2022 and 2026 too.

The water came. Some of it stayed in the lakes for later, and the rest went past the turbines without turning them.

### Water used to go over at four in the morning.

Power is used the second it's made, and Brazil was asleep. Until 2019 that was the worst hour: water worth 4% of what the dams may sell.

### Now it goes over at noon.

Solar panels fill the middle of the day, so the dams wait. The river doesn't: 10% of what they may sell goes over, enough for a quarter of Brazil's homes.

### Back to your dam. 2021 brings in R$87 million.

The line is an average year, R$134 million. You're short exactly when power is expensive: in the months the dams fell short, it cost 30% more.

### Your turn. How much do you sell?

Drag it. What you don't sell ahead goes at the market's price, high or low. An average year brings in R$134 million whatever you pick.

## So what is GSF, exactly?

It's a division, done monthly by CCEE, the market's clearing house, where I worked for six and a half years. On top, the power all the dams made. Underneath, all they may sell, called their guarantee: 53,000 MW, two thirds of what Brazil uses.

The ministry sets each guarantee, ONS decides when the dams run, and ANEEL regulates. The trader Comerc tells [the long version](https://www.comerc.com.br/panorama/o-que-e-gsf) well in Portuguese, or [in English through Google's automatic translation](https://translate.google.com/translate?sl=pt&tl=en&u=https://www.comerc.com.br/panorama/o-que-e-gsf), odd words included.

August 2021 was the worst month of eight years: a GSF of 48%. Having sold 100 MW, a dam lost R$8 million:

<div data-lab-chart="gsf-month"></div>

## Wasn't it just the drought?

About two thirds of it was. The other third of the power missing from 2019 to 2026 had water behind it, and that water either stayed in the lakes or went over the top.

Power has to be used the second it's made. If the sun already covers noon, or the lines to the next state are full, a dam has nobody to send it to. The data shows the water going, not which of those sent it. The guarantee may also be too high: it was cut about 4% in 2023, and the GSF still ended at 90%.

## So who pays?

Mostly the bill at home. In 2018 the clearing house projected a shortfall of R$39 billion, [R$27 billion of it for the customers of local utilities](https://www.anacebrasil.org.br/projecao-do-custo-do-gsf-dispara-para-r-39-bilhoes/).

The dams took their share to court. By August 2018 there were more than 280 lawsuits, and [R$10.5 billion of a R$12.4 billion settlement went unpaid](https://www.moneytimes.com.br/liquidacao-no-mercado-de-energia-tem-rombo-de-r-1047-bi-em-agosto/). A [2020 law](https://www.planalto.gov.br/ccivil_03/_Ato2019-2022/2020/Lei/L14052.htm) cleared most of it by giving the dams more years to run. I was there at the time, on the SQL and then the rules behind those bills.

## How much should a dam sell, then?

About 73 MW of every 100. That it's also 2021's GSF is a coincidence. Dry months are when power costs most, so the 27 MW you kept earn most when you need them.

Sell all 100 MW, and the 12 years since 2015 run from R$87 million to R$162 million. Sell 73 MW, and it's R$107 million to R$154 million. Chosen using only 2015 to 2020, it nearly halved the swings of the next six years.

Canada has the same problem under other names. In 2023 BC Hydro [bought in a fifth of its power](https://globalnews.ca/news/10180251), for more than C$450 million.

## If you want to check my work

<details>
<summary>How I know</summary>

I added up the water, in % of the guarantee. For every month I took the guarantee, what the dams generated, what they put into or took out of the lakes, and the water they let go that could have gone through a turbine. If the rivers brought the whole guarantee and the dams still fell short, the difference has to be in one of the last two.

### The words, and their names in the market

- **The guarantee** is the *garantia física*: [the amount of energy a plant may sell](https://www.planalto.gov.br/ccivil_03/_ato2004-2006/2004/decreto/d5163.htm), in average megawatts. The ministry sets it dam by dam, from simulations that use [river records going back to 1931](https://www.gov.br/mme/pt-br/arquivos/relat-rio-revis-o-ordin-ria-de-garantia-f-sica-de-energia-das-usinas-hidrel-tricas-uhes.pdf). Each owner then spreads the year's guarantee over its months (*sazonalização*).
- **100 MW** is an average, day and night: 876,000 megawatt-hours over a year. Brazil's 82.9 million homes [used 2,129 kilowatt-hours each](https://www.epe.gov.br/sites-pt/publicacoes-dados-abertos/publicacoes/PublicacoesArquivos/publicacao-160/topico-168/anuario-factsheet.pdf) in 2024, so it's enough for about 410,000 of them.
- **Who decides when a dam runs** is the grid operator, ONS: [the law](https://www.planalto.gov.br/ccivil_03/leis/l9648cons.htm) gives it the central dispatch of generation. The clearing house's [rules for the pool](https://www.ccee.org.br/documents/80415/31001809/04%20-%20MRE_2026.1.0_JAN.pdf/466bcd72-b0cf-87ac-8c63-fe25203f9c7d) give that as a reason to share: the owners have no control over how much they generate. The other reason is that many dams sit one below another.
- **The GSF**, *Generation Scaling Factor*, is what the dams of the sharing pool generated, divided by their guarantee. The pool is the *Mecanismo de Realocação de Energia* (MRE), and the rules call the GSF its *fator de ajuste*.
- **Credited** is what the pool gives one dam: [its guarantee times the GSF](https://www.ibanet.org/brazil-government-launches-framework-resolve-in-GSF-disputes). Above 100% there is a surplus to share. It happened in 22 of these 95 months, and in no whole year since 2014.
- **Water that came and never became power** is stored energy gained plus *energia vertida turbinável*, the spill that the turbines had room for. Water let go because the turbines were already full isn't counted.
- **The market's price** is the *Preço de Liquidação das Diferenças* (PLD) of the Southeast.

### One GSF, many dams

| 2021 | Guarantee | Generated | Own share | GSF |
| --- | --- | --- | --- | --- |
| Tucuruí | 4,019 MW | 3,716 MW | 92% | 73% |
| Nova Ponte | 270 MW | 85 MW | 31% | 73% |

Tucuruí is in the north and Nova Ponte in Minas Gerais. Both were credited 73%, and I'm sure Tucuruí had opinions. The own share is what each one generated over its own guarantee. The guarantees are [the 2017 review's](https://www.gov.br/mme/pt-br/acesso-a-informacao/arquivos/revisao-de-garantia-fisica/epe-dee-re-016-2017_r2.pdf), in force that year, and the generation is the grid operator's, hour by hour. I checked the 32 dams with more than 250 MW in that review, leaving out Itaipu, which Brazil shares with Paraguay, and the Paulo Afonso complex, which is several dams. None of the 32 made its whole guarantee in 2021: they run from 31% to 92%. The picture shows eight of them, evenly spread from the most to the least and side by side in alphabetical order. The pool has many more dams, and 73% is the level of all of them together. The pool credits month by month, so an owner who spread the guarantee differently from the rest ended the year a little above or below 73%.

### Sixteen dams on the same water

From Camargos, 907 metres above the sea, down the Grande and then the Paraná to Itaipu, 218 metres. The heights in the picture are each dam's average water levels in 2021, above and below its wall, from the grid operator's [daily reservoir data](https://dados.ons.org.br/dataset/dados-hidrologicos-res), and its [register of dams](https://dados.ons.org.br/dataset/reservatorio) says which river each one is on. The distances between them aren't to scale. Furnas, the fourth, holds its water back to show the idea, which is no particular day of 2021.

### August 2021, by hand

The pool generated 30,979 MW against a guarantee of 64,090 MW, which is 48.3%. The price averaged R$583.88 on every day of the month, [the limit for that year](https://brasilenergia.com.br/energia/comercializacao/definidos-limites-do-pld-horario-para-2021).

- **Sold:** 100 MW × 744 hours × R$192.93 = R$14.35 million
- **Bought:** 51.7 MW × 744 hours × R$583.88 = R$22.44 million
- **The month:** R$8.09 million down

The fixed price, R$192.93, is the one this page uses throughout, explained below. The 100 MW is the guarantee for that month: owners had put 16% more of it into August than into an average month of 2021.

### Eight years, in % of the guarantee

| Year | GSF | Kept in the lakes | Let go | The rivers brought |
| --- | --- | --- | --- | --- |
| 2019 | 80.9% | −3.2% | 3.3% | 81.0% |
| 2020 | 80.1% | 0.4% | 4.5% | 85.0% |
| 2021 | 72.9% | 3.1% | 2.3% | 78.3% |
| 2022 | 85.4% | 10.5% | 4.4% | 100.4% |
| 2023 | 89.7% | 0.9% | 10.3% | 100.9% |
| 2024 | 86.9% | −3.2% | 1.4% | 85.1% |
| 2025 | 82.6% | −3.2% | 4.3% | 83.7% |
| 2026, to November | 86.4% | 6.3% | 6.3% | 99.0% |

- **Two thirds.** Added up, the eight years fall 135 percentage points short. In 49 of them the water had come; the other 86 are dry rivers.
- **2023 closes almost to the megawatt.** The dams were 5,513 MW short of the guarantee, on average over the year, and let 5,502 MW go.
- **2014 to 2018, and the checks,** use the yearly GSF the clearing house published: 91.0%, 85.0%, 87.0%, 79.4% and 81.4%.

### Four in the morning, then noon

- **Until 2019** (from 2015, where the data starts) usable water let go peaked at 4 am, 2,249 MW on average, and stayed between 1,300 and 1,500 MW from 10 am to 10 pm. The peak is 4.1% of 2019's guarantee, the first one published month by month.
- **Since 2023** it peaks at noon, 5,071 MW, which is 9.6% of the guarantee, and is lowest in the early evening, when the sun is gone and everyone is home.
- **A quarter of Brazil's homes.** They used [176,519 GWh in 2024](https://www.epe.gov.br/sites-pt/publicacoes-dados-abertos/publicacoes/PublicacoesArquivos/publicacao-160/topico-168/anuario-factsheet.pdf), which is 20,096 MW on average. The noon peak is 25% of that.
- **Wind and solar together** went from 6,575 to 24,322 MW on average between 2019 and 2026. The hour moved with them. That's timing, not proof of cause, but the sun is the part of the grid that peaks at noon.

### What a short month costs

The market's price averaged R$168.5 a megawatt-hour from 2019 to November 2026. Weighted by how short the dams were each month, it averaged R$218.8, 30% more.

### How much to sell

The example is a dam with a guarantee of 100 MW. A year's income is the power sold ahead at a fixed price, plus or minus each month's surplus or shortage at the market's price. The fixed price is R$192.93 a megawatt-hour, the one that makes an average year bring in the same whatever is sold: R$153.03 for each megawatt-hour of guarantee, or R$134 million over a year's 876,000. So the choice only changes the swings. 2026 is scaled up from its 11 months.

| Sold ahead | Worst of 12 years | Best of 12 years |
| --- | --- | --- |
| 100 MW | R$87 million (2021) | R$162 million (2023) |
| 73 MW | R$107 million (2021) | R$154 million (2015) |
| 0 MW | R$44 million (2022) | R$209 million (2015) |

- **The steadiest share is 73 MW of 100.** Redrawing the 12 years at random 10,000 times puts it between 64 and 82 MW (95%). Leaving any one year out keeps it between 70 and 76 MW.
- **Tried on years it hadn't seen.** Chosen on 2015 to 2020 alone, the share is 75 MW. On 2021 to 2026, sold at those years' own average price, its worst year brings in R$83 million, against R$57 million when everything is sold, and the swings are about half as wide (a spread of R$15 million against R$29 million).
- **What an owner does.** Engie Brasil's [2024 presentation to investors](https://www.engie.com.br/wp-content/uploads/2024/08/240819-Apresentacao-Institucional-2T24.pdf) lists a structural GSF hedge at 0.80, or 80%, inside the range.

### Checks against other people's numbers

- **The yearly GSF.** My months average 86.9% for 2024 and 82.6% for 2025. The clearing house published 87.12% and 82.55%.
- **One month of it.** October 2021 is 52.46% here and in the clearing house's [bulletin for that month](https://www.ccee.org.br/documents/80415/919444/InfoMercado-mensal_out_21_172.pdf/60f21559-9dec-9b01-702d-ec2cdb09495e).
- **The price.** Rebuilt from weekly operating costs, it lands within 3% of the yearly averages Engie published for 2017, 2018 and 2019.
- **The water.** Instituto Acende Brasil counted [6.5 GW of usable spill in 2023](https://acendebrasil.com.br/imprensa/artigo-acende-brasil-energia-turbinavel-vertida-ficou-em-65-gw-em-2023-aponta-estudo/) and reads it the same way: more supply than the country could use. This page's own count for that year is 5.5 GW.
- **A month the tests caught.** The ministry's table for February 2023 divides the month's energy by 31 days. The test that compares the pool with the grid's own meters failed on it, so that month comes from the clearing house's bulletin.

</details>

<details>
<summary>What could make this wrong</summary>

- **The water and the shortage don't always share a month.** In 2023 most of the usable water went over from January to May, and most of the shortage was counted from June on. Matched month by month, the water let go covers only 914 of the 5,984 MW missing. A year is the honest level for this claim; a month isn't.
- **Water let go isn't all sun.** Power lines between regions fill up, lakes must leave room for floods, and some rivers have a minimum flow. The operator's table doesn't say which one it was.
- **The guarantee is part of the answer.** If it was set too high, the dams fall short by design. This page measures the gap and doesn't judge the guarantee.
- **Not every dam sells all of its guarantee.** The choice at the end is a dam that did, keeps the whole risk, and has the pool's average month.
- **Twelve years is a short history** for a hedge, and the drought of 2021 is one of them. The range, 64 to 82 MW of every 100, is the result; 73 MW is its middle.
- **Some months are estimates.** From December 2023 the pool's generation is estimated from the grid's hourly data, scaled to the months the clearing house published. It matches the published years within one percentage point.
- **The market price before 2021 is rebuilt** from weekly costs held between the floor and the ceiling. Two floors and one ceiling could not be confirmed and were left out.
- **The fixed price is a neutral one,** chosen so that no share wins on average. A dam offered more than that should sell more.

</details>

<details>
<summary>The model behind the numbers, in dbt</summary>

Eleven models take the public records of four institutions to one table a month, and 33 tests stand between them and this page.

<figure class="power-docs">
<iframe class="power-docs-live" src="/lab-docs/brazil-gsf/index.html#!/model/model.brazil_gsf.mart_month" title="dbt docs for this page: models, tests and lineage" loading="lazy"></iframe>
<img class="power-docs-still" src="/assets/lab/brazil-gsf-lineage.png" alt="Lineage graph from the dbt docs: five staging models, for the pool, the grid, the price, the water let go and the large dams of 2021, feed the month, year, hour-of-day, dam-month, dam-year and dams-of-2021 tables, with the tests beside them." width="2680" height="640" loading="lazy">
<figcaption>The dbt docs load from this site as you reach them: every model, column and test, with the lineage from the raw files to the page (button at the bottom right). Phones show the still. <a href="/lab-docs/brazil-gsf/index.html">Open the dbt docs</a>.</figcaption>
</figure>

</details>

<details>
<summary>How it was built</summary>

- **The picture** is drawn in plain JavaScript on a canvas (`public/js/story.js` and `public/js/story-gsf.js`), with no library and nothing fetched. Without JavaScript, the page shows a still of it and the same words.
- **The numbers:** [`pipelines/brazil-gsf/`](https://github.com/felipealves7/felipealveslab/tree/main/pipelines/brazil-gsf). `extract.py` reduces about 155 months of the operator's hourly files to small tables, dbt on DuckDB joins and tests them, and `model.py` works out how much to sell. Data and results are in `data/brazil-gsf/`.
- **Running cost:** US$0 a month. Everything is a file served with the site.

Data: Operador Nacional do Sistema Elétrico (ONS), Creative Commons Attribution. Câmara de Comercialização de Energia Elétrica (CCEE), dados abertos and InfoMercado. Ministério de Minas e Energia, Boletim Mensal de Monitoramento do Sistema Elétrico. Empresa de Pesquisa Energética (EPE), revisão ordinária de garantia física, 2017. Every balance, estimate and share computed by this Lab.

</details>
