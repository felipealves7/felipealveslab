---
title: "Every March, the US loses an hour. And about 30 lives."
type: "research study"
series: "human-variable"
format: "story"
field: "Roads"
status: "live"
question: "Does the spring clock change cost lives on US roads in the work week that follows it?"
finding: "In the work week after the US clocks jump forward, road deaths run 8% above normal: about 30 extra deaths a year."
answer:
  value: "+8%"
  label: "road deaths from Monday to Friday, right after the clocks change, in the US states that change them"
payer: "Road-safety agencies, insurers and fleet operators planning the week after the change, and legislators weighing permanent daylight saving time against permanent standard time."
dataSource: "NHTSA Fatality Analysis Reporting System (FARS), national accident files 1996-2024 from https://static.nhtsa.gov/nhtsa/downloads/FARS/, downloaded 17 Nov 2026; IANA Time Zone Database release 2026f (US rules and zones); sun position computed for each crash."
dataLicence: "FARS: US federal government work (17 U.S.C. 105); its Data.gov record lists rights as public. NHTSA's own terms page was not verified. IANA tz data: public domain."
dataFreshness: 2026-11-17
synthetic: false
limits: "Counts of deaths and fatal crashes by day, not of how much people drove. A single spring is too noisy to read, so the years are pooled. The two states that never change their clocks are small. Early April also runs high, with or without a clock change. What the lighter evenings do over the summer is not measured here."
skills: "Cause and effect tested with placebo dates and bootstrap intervals, time zones and sun positions, JavaScript for the pipeline and the picture, Python with Altair"
runningCost: "US$0 a month. A fixed snapshot: the page reads saved files. No scheduled job and no live service."
builtBy: "https://github.com/felipealves7/felipealveslab/pull/57"
published: 2026-11-17
---

## The story

At the back, one state in one spring. Every line in front of it adds a few more, until it's almost the whole country over 17 springs. Where a line climbs, more people died on the road than on a normal day.

### It happens on a Sunday, at two in the morning.

The clocks go from 1:59 straight to 3:00. That night, there is no half past two.

### On Monday, the alarm says six. Your body says five.

It's only an hour. That's less than a meeting that could have been an email.

### This is Virginia, in March 2007.

Every peak is a bad day on the road. Orange is Monday to Friday, right after the clocks changed. See anything? Neither did Virginia.

### So I piled them up.

State after state, spring after spring. Bad luck in one place cancels out good luck in another.

### 2007

94 more people died than in a normal week.

### The ups and downs cancelled out. Five days didn't.

From Monday to Friday, 424 people die instead of 392. By Saturday, it's over.

### Maybe March is just like that?

Until 2006, the clocks changed in April. So here's the same week of March, eleven springs of it, with the hour left alone. Nothing.

### Nobody sees it happen.

Inside one state, it's less than one extra death. Every driver who got to work would say the hour cost nothing. Almost all of them would be right.

### Your turn. Turn the clock back.

Or pile up fewer springs, and watch the ups and downs come back.

## Is it really the clock?

The best test is the one in the picture: the same week of March, before the law moved the change there. Nothing happened. Arizona and Hawaii never change their clocks, and nothing happens there in that week either, but they're so small that it's a hint and not proof.

One check didn't come out clean. The first week of April runs 5 to 6% high whether the clocks change or not, so I don't lean on the years when the change was in April. March is the part I trust.

## Is it the dark mornings?

That was my second guess, because the change makes mornings darker. But most of the extra crashes happened with the sun up. Too little sleep fits that better than darkness does, though I can't fully separate the two.

## Do the lighter evenings give any back?

Maybe. Two older studies say that more light in the evening would save lives over a year, many of them people on foot. A newer one says the light only moves deaths around inside the same day. I haven't measured it, so I can't tell you whether the summer pays for March.

## So what do I do about it?

On that Sunday, I'd go to bed early. On the Monday, I'd give the car in front more room. I haven't tested whether it helps, but it's free.

If you run trucks, buses or an emergency room, it's something rarer: a bad week you can see coming. It starts on the Monday after the second Sunday of March, every year.

## If you want to check my work

<details>
<summary>How I know</summary>

I counted the people who died on US roads on the five working days after each clock change, and compared them with the same weekdays in the weeks around it.

### The picture

- **A line is a pile.** The one at the back is Virginia in 2007. Each line in front adds more states, from A to Z, and then the next spring, until the front one holds 47 states and Washington DC over 17 springs: 2007 to 2024, without 2020.
- **The height** is how far that day's deaths are above or below an ordinary day with the same weekday. Ordinary days come from the two weeks before the change and the second week after it. As the pile grows, the ups and downs shrink, so the picture zooms in.
- **424 instead of 392.** That's the average week, Monday to Friday, after the change and in the weeks around it: 7,202 deaths on 85 days against 19,975 on 255. The ratio is 1.082 (95% interval 1.048 to 1.119), or 32 more deaths a spring (18.5 to 46.5). Shared between 48 places, it's 0.67 each.
- **With the hour left alone,** the same week of March from 1996 to 2006: 4,797 deaths on 55 days against 14,731 on 165. The ratio is 0.977 (0.936 to 1.017).

### All 28 springs

The picture starts in 2007, when the change moved to March. The main test uses every spring since 1996 and counts fatal crashes.

**Fatal crashes in states that change their clocks were 7.4% higher in the work week after the spring change than on the same weekdays in the weeks around it** (rate ratio 1.074, 95% interval 1.045 to 1.104). That is 11,524 crashes on 140 work-week days against 32,189 on 420 comparison days, 1996 to 2024 without 2020. It works out at about 28 extra fatal crashes a year (interval 17 to 40) and 30 extra deaths a year (interval 17 to 43).

<div data-lab-chart="dst"></div>

Each line is fatal crashes on that day divided by the average for the same weekday in the comparison weeks, summed over the years shown. 1.0 is an ordinary day. 2020 is left out of both observing-state lines and the Arizona and Hawaii line. Arizona and Hawaii together have about 40 fatal crashes on the 15 comparison days of a year, so their line moves a lot from day to day.

### The three comparisons

| Comparison | Years | Work-week crashes | Comparison crashes | Rate ratio (95% interval) |
| --- | --- | --- | --- | --- |
| Observing states, change in April | 1996–2006 (11) | 4,881 on 55 days | 13,854 on 165 days | 1.057 (1.007 to 1.109) |
| Observing states, change in March | 2007–2024 without 2020 (17) | 6,643 on 85 days | 18,335 on 255 days | 1.087 (1.055 to 1.123) |
| Arizona and Hawaii, same dates | 1996–2024 without 2020 (28) | 356 on 140 days | 1,120 on 420 days | 0.954 (0.827 to 1.079) |
| Placebo: second Sunday of March, change still in April | 1996–2006 (11) | 4,329 on 55 days | 13,246 on 165 days | 0.980 (0.943 to 1.017) |
| Placebo: first Sunday of April, change already in March | 2007–2024 without 2020 (17) | 6,663 on 85 days | 18,992 on 255 days | 1.052 (1.021 to 1.083) |

- **March is the clean test.** The same week of March shows no rise while the change is still in April (0.980), and a rise once the change moves there (1.087). Early April runs high with the change (1.057) and without it (1.052), so the April years say less.
- **States without a change show no rise.** Arizona and Hawaii: 0.954. Their interval is wide, and the ratio of the two groups' rate ratios is 1.126 (0.987 to 1.308), which does not rule out no difference.
- **The rise holds in recent years.** 2007–2015: 1.096 (1.050 to 1.143). 2016–2024 without 2020: 1.078 (1.037 to 1.130).

### By level of detail

- **Years.** One year is too few crashes to read. The single-year ratio ranges from 0.891 (2002) to 1.234 (2024), and 5 of 29 years are below 1.0. Only the pooled years give an interval that excludes 1.0.
- **Days.** The rise in observing states lasts the whole work week after the March change (1.061 to 1.103 each day since 2007) and fades after the Wednesday when the change was in April.
- **Hours.** Most of the rise is in the morning. Crashes from 05:00 to 09:59 clock time: 1.123 (1.061 to 1.183), 2,084 against 5,565. From 16:00 to 20:59: 1.040 (0.996 to 1.087), 3,119 against 8,996.
- **Minutes and the sun.** With the sun's position computed for each crash from 2001: crashes with the sun up rose 1.121 (1.088 to 1.156); crashes in the dark, sun more than 6° below the horizon, 1.025 (0.979 to 1.073).

### Method

- **Data.** 29 yearly FARS accident files, 1996 to 2024: 1,030,121 crash records, 1,132,885 deaths. 132 records with an unknown month or day were dropped. Indiana is left out (its counties followed different clock rules before 2006), as is any record outside the 50 states and the District of Columbia.
- **Clock rules.** Each state is joined to the IANA zone covering most of its people. The zone's rules give the change date for each year and whether the state changes at all. They return the first Sunday of April for 1996–2006, the second Sunday of March from 2007, and no change for Arizona and Hawaii.
- **Windows.** For each year, 14 days either side of two Sundays: the first of April and the second of March. One is the change, the other a placebo.
- **Estimate.** Work week: Monday to Friday after the change (days +1 to +5). Comparison: the same weekdays one and two weeks before and one week after (days −13 to −9, −6 to −2, +8 to +12). Rate ratio = crashes per work-week day ÷ crashes per comparison day, pooled over years. Intervals: percentile bootstrap over years, 4,000 resamples, fixed seed.
- **2020.** Left out of every estimate above: US lockdowns began in its comparison week after the change. With 2020 the main ratio is 1.070 (1.041 to 1.099).
- **Sun position.** For each crash with a known time and coordinates, its clock time is turned into UTC with the zone's offset that day, and the sun's elevation is computed (NOAA solar position equations). FARS coordinates are usable from 2001: 115,612 of 146,065 crash-window records have a sun position (a crash can fall in both windows of a year).

### Tests and checks

- **Sun join against NHTSA's recorded light: 106,261 of 107,982 agree** on crashes where both call it clearly day or dark (98.4%). The 1,721 misses were not broken down further.
- **Layouts.** The loader read every year's layout: 47 to 91 columns, upper- and lower-case names, file names that change case, two-digit years before 1998, and a UTF-8 byte-order mark in 2021 and 2022 that hid the `STATE` column until handled. The weekday NHTSA records matched the computed weekday on every one of the 1,029,989 kept records.
- **13 of 13 tests pass** in `pipelines/dst-crashes/dst.test.mjs`: clock rules and offsets, sun position, the loader on old and new layouts, the joins, the estimators on synthetic numbers, and a rerun that reproduces `results.json` exactly. `scripts/dst-page.test.mjs` pins the figures on this page to the saved results.

### Run it again

- `node pipelines/dst-crashes/extract.mjs --cache <folder>` downloads the 29 files (about 540 MB) if missing and writes `data/dst-crashes/window.csv` and `extract.json`.
- `node pipelines/dst-crashes/analyse.mjs` writes `data/dst-crashes/results.json`, and `node pipelines/dst-crashes/story.mjs` writes `story.json`, what the picture draws.
- The chart above is drawn from `results.json` when the site is built: `charts/dst_days.py` in Altair, through `src/lib/charts/dst.mjs`.
- `node --test pipelines/dst-crashes/dst.test.mjs pipelines/dst-crashes/story.test.mjs scripts/dst-page.test.mjs` runs the tests.

</details>

<details>
<summary>What could make this wrong</summary>

- **One spring proves nothing.** 5 of 29 years show no rise at all, and in 2 of the 17 springs in the picture fewer people died than in a normal week. Only the pile shows it.
- **The placebo after 2007 is not flat.** The first Sunday of April, three to four weeks after the change, shows 1.052 (1.021 to 1.083). A likely reason, not tested here: if fatal crashes rise through the spring, the comparison days, which sit on average earlier in the season than the work week, lean every ratio upwards. A check added after reading the placebos uses one week before and one after, so a steady seasonal rise cancels: the main ratio becomes 1.064 (1.032 to 1.097), the April placebo 1.032 (0.998 to 1.064), the March change 1.088 (1.050 to 1.128) and the April change 1.034 (0.986 to 1.084). The March effect survives both designs; the April-era effect is weaker under the second. Easter, which falls in late March or April, is not modelled.
- **Arizona and Hawaii are a thin control.** 356 work-week crashes in 28 years. They show no rise, but the difference between the groups is not significant at the 95% level.
- **The rise is in daylight, not in the dark.** A sleep effect would show at any light level; a darkness effect would show in the dark mornings after the change. The rise is mostly in crashes with the sun up, which fits lost sleep better than darker mornings. The method cannot separate the two cleanly.
- **Not done yet.** The season-long effect of evening light, the effect by position within the time zone, and the Ask this lab panel. Without the season estimate, this page cannot say whether the season saves more lives than the first week costs.

</details>

<details>
<summary>What other people found</summary>

### The first week: lost sleep

Fritz, Vetter and colleagues counted 732,835 fatal crashes in FARS from 1996 to 2017, leaving out Arizona and Indiana. Fatal crashes ran 6% higher in the work week after the spring change, more than 8% higher in the western parts of time zones, and the rise moved to March with the 2007 change of date. They put the cost at about 28 deaths a year ([University of Colorado Boulder release, 30 January 2020](https://www.colorado.edu/today/2020/01/30/spring-forward-daylight-saving-time-brings-surge-deadly-crashes); paper in *Current Biology*, 2020, not verified).

Smith used the timing of the change and the 2007 move of its date. His abstract estimates that from 2002 to 2011 the spring change caused over 30 deaths a year, and attributes the risk to lost sleep, not to the change in light ([AEJ: Applied Economics 8(2):65–91, 2016, EconPapers record](https://econpapers.repec.org/RePEc:aea:aejapp:v:8:y:2016:i:2:p:65-91)). The full paper and its replication files were not opened.

### The season: evening light

Ferguson and colleagues tabulated fatal crashes in 6-hour periods around sunrise and sunset. They estimated that year-round daylight saving time might have prevented 901 fatal crashes from 1987 to 1991, 727 of them involving pedestrians ([American Journal of Public Health, 1995, IIHS bibliography record](https://www.iihs.org/topics/bibliography/ref/944)).

Coate and Markowitz used county-level FARS data for two-week periods in 1998 and 1999. Their abstract estimates that year-round daylight saving time would cut pedestrian deaths in the 5–10 a.m. and 4–9 p.m. windows by 171 a year (13%) and vehicle occupant deaths by 195 a year (3%) ([Accident Analysis & Prevention 36(3):351–357, 2004, Europe PMC record](https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=EXT_ID:15003579%20AND%20SRC:MED&resultType=core&format=json)).

### Where they pull apart

The first two studies measure a short cost from lost sleep. The last two measure a longer gain from moving light into the evening rush. Only the abstracts or press releases were read for all four, so their methods are described here as their summaries state them. This page tests the first week. The season is not tested yet.

### Against my numbers

| Study | Their figure | This page, same years |
| --- | --- | --- |
| Fritz et al., 1996–2017 | 6% higher; about 28 deaths a year | 1.069 (1.035 to 1.103); 27 deaths a year (11 to 43) |
| Smith, 2002–2011 | over 30 deaths a year | 1.072 (1.011 to 1.127); 27 deaths a year (−4 to 54) |

The designs differ: Fritz et al. left out Arizona, Smith's design is known here only from his abstract, and this page counts Monday to Friday against the same weekdays in three nearby weeks. The figures agree in size; they are not a replication of either method.

</details>

<details>
<summary>The long version, in two essays</summary>

### Before the numbers

Every March, most of the United States moves its clocks forward one hour. On the same night, by law, millions of people lose an hour of sleep. On Monday they go to work as if nothing happened. Most of them remember it as a heavy morning and an oven clock that stays wrong for weeks.

I grew up in a country that used to change its clocks every summer, and I now live in one that never does. From here the ritual looks stranger than it felt back then. The clock looks like a fact of nature, but it's an agreement, a line in a statute. Our bodies never signed it. They still run on the sun.

My first thought was that an hour shouldn't matter. Attention feels like a choice: you decide where to point it, and you point it harder when it counts. That seemed too easy. Attention runs on a body. It's spent today and paid for with last night's sleep, and nobody can borrow it from tomorrow.

So the spring change is an experiment nobody designed. A whole country gives up the same hour on the same night. Nobody loses much: an hour is less than a commute, less than a meeting that could have been an email. If attention were only willpower, nothing should happen. If it's as physical as I suspect, a small loss shared by millions should show up somewhere. And there's one place where a lapse of a second is least forgiving: the road.

There's a catch I didn't want to hide. The same law that takes an hour of sleep in March moves an hour of daylight into the evening, when roads are busy and the dark is dangerous. The clock might take lives in the first week and give some back over the summer. Both can be true. Which one is bigger is a question for the numbers, not for how a Monday feels.

Underneath sits a quieter question. Some things about people can't be seen from inside one life. I could log my tired mornings for years and never find what a population shows in a single week. To see the human variable, sometimes you have to step back until no single person is visible at all.

That's what The Human Variable is for. It takes a question about how people actually behave, the kind I tend to argue with myself about, and tests it on data about many people, with the limits stated. This one starts with an hour.

### After the numbers

The hour has a price. In states that change their clocks, fatal crashes ran about 7% higher in the work week after the spring change than on the same weekdays around it: roughly 30 deaths a year, across nearly three decades of data. When the law moved the change from April to March in 2007, the rise showed up in that week of March, which had been quiet until then. Arizona and Hawaii, which keep one time all year, showed no such rise.

What stays with me is the scale. In any single year the effect can vanish: 5 of 29 years show no rise at all. Only decades of crashes, pooled, make it visible. Nobody could notice this in their own life. Each tired driver who got to work safely would say the hour cost nothing, and almost all of them would be right. The cost lives in the total, not in the person.

The shape of the rise points at attention rather than darkness. It sits mostly in the morning, and mostly in crashes that happened in daylight, not in the dark. That fits drivers who slept less better than roads that got darker, though this method can't fully separate the two.

There are things this lab can't say yet. It hasn't measured the season: whether evening light saves more lives from March to November than the first week costs. Its comparison states are small. And one check came out less clean than I hoped: a date three weeks after the change also shows a smaller rise. A tighter comparison mostly removes it, and the March effect survives both designs.

So, back to the question. One hour is nothing to one person and about 30 lives to a country. Attention behaves like that: a private resource with public consequences, spent in the present and funded by a night we've already had. I don't change my clocks anymore. But I still lose hours: to late nights, early flights, one more thing at midnight. The lab didn't measure that. It did change how I count it.

</details>

<details>
<summary>How it was built</summary>

- **Data:** NHTSA Fatality Analysis Reporting System, a US federal government work, downloaded 17 November 2026. IANA Time Zone Database, public domain. Daily counts, ratios and sun positions are computed by this Lab. Nothing here is synthetic.
- **The picture** is drawn in plain JavaScript on a canvas (`public/js/story.js` and `public/js/story-clock.js`), with no library and nothing fetched. Without JavaScript, the page shows a still of it and the same words.
- **Pull requests:** the data and the tests, https://github.com/felipealves7/felipealveslab/pull/57. The chart in Altair (`charts/dst_days.py`), https://github.com/felipealves7/felipealveslab/pull/79. The story, https://github.com/felipealves7/felipealveslab/pull/131.
- **Code:** `pipelines/dst-crashes/`. **Saved outputs:** `data/dst-crashes/`, with the daily counts, the per-year load log, the results, what the picture draws and the IANA rule extract.
- **Type:** research study, in The Human Variable: questions about how people actually behave, tested on data about many people.
- **Running cost:** US$0 a month. A fixed snapshot, rebuilt by hand when NHTSA releases a new year.

</details>
