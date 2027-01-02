"""How much of its guarantee should a dam sell ahead? Reads the dbt tables, writes the page's two files.

Usage: python model.py <duckdb file> <output folder>

Take a dam with a guarantee of 100 MW. It sells `sold` MW of it ahead at the twelve-year average price, which favours
neither side. Each month the pool credits it with the month's GSF; it sells what is left over, or buys what is missing, at
that month's price. So a year brings in:
  fixed * sold + (credited power at each month's price) - sold * (the year's average price).
The average over the years is the same whatever it sells. Only the distance between good and bad years moves, and the
share that makes it smallest has a closed form: cov(credited power's value, price) / var(price), over the years.
"""
import json
import sys
from pathlib import Path

import duckdb
import numpy as np

db, out = duckdb.connect(sys.argv[1], read_only=True), Path(sys.argv[2])
rows = lambda sql: db.execute(sql).fetchall()

MW = 100                         # the guarantee of the dam in the example
MILLION = MW * 8760 / 1e6        # R$ per MWh of guarantee, over a year of that dam, in R$ million
EXAMPLE = "2021-08"              # the month worked out by hand on the page
# What Brazil's homes used in 2024, in GWh: EPE, Anuário Estatístico de Energia Elétrica 2025,
# https://www.epe.gov.br/sites-pt/publicacoes-dados-abertos/publicacoes/PublicacoesArquivos/publicacao-160/topico-168/anuario-factsheet.pdf
HOMES_GWH_2024 = 176_519

dam = rows("select year, all_unsold_brl, price_brl from mart_dam_year order by year")
years = np.array([r[0] for r in dam])
value = np.array([r[1] for r in dam])    # R$ per MWh of guarantee, if nothing is sold ahead
price = np.array([r[2] for r in dam])
fixed = rows("select any_value(fixed_brl) from mart_dam_year")[0][0]


def steadiest(pick):
    """The share, in %, that makes the years in `pick` most alike."""
    return 100 * np.cov(value[pick], price[pick])[0, 1] / price[pick].var(ddof=1)


def pays(sold, pick, at=None):
    """What each year brings in, in R$ per MWh of guarantee. `at` is the price of what is sold ahead."""
    at = fixed if at is None else at
    return value[pick] + sold / 100 * (at - price[pick])


everything = np.arange(len(years))
best = steadiest(everything)
rng = np.random.default_rng(2027)
boot = np.array([steadiest(rng.integers(0, len(years), len(years))) for _ in range(10_000)])
low, high = np.nanpercentile(boot, [2.5, 97.5])
without = {int(y): round(steadiest(np.delete(everything, i)), 1) for i, y in enumerate(years)}

# Chosen on the first six years, judged on the next six, against selling everything.
first, later = np.where(years <= 2020)[0], np.where(years > 2020)[0]
chosen = steadiest(first)
at = price[later].mean()
million = lambda v: round(float(v) * MILLION, 1)
judge = {name: {"worst": million(v.min()), "best": million(v.max()), "spread": million(v.std(ddof=1))}
         for name, v in ((k, pays(s, later, at)) for k, s in (("chosen", chosen), ("all", 100.0)))}


def edges(sold):
    """The worst and the best year for a share sold ahead, in R$ million, with their names."""
    v = pays(sold, everything)
    return {"worst": million(v.min()), "worst_year": int(years[v.argmin()]), "best": million(v.max()), "best_year": int(years[v.argmax()])}


acc = rows("select year, months, delivered, missing, let_go, kept, brought, came_and_missed, guarantee_mw, delivered_mw, let_go_mw, kept_mw, wind_solar_mw, load_mw from mart_year order by year")
NAMES = ("months", "delivered", "missing", "let_go", "kept", "brought", "came_and_missed", "guarantee_mw", "delivered_mw", "let_go_mw", "kept_mw", "wind_solar_mw", "load_mw")
account = {int(r[0]): dict(zip(NAMES, [r[1], *[round(x, 2) for x in r[2:]]])) for r in acc}
day = {p: [round(x[0], 0) for x in rows(f"select spill_mw from mart_spill_day where period = '{p}' order by hour")] for p in ("before", "after")}
# The guarantee each average day is measured against. Before 2019 only the year's GSF is published, so the first day takes 2019's.
held = {"before": account[2019]["guarantee_mw"],
        "after": rows("select sum(guarantee_mw * hours) / sum(hours) from mart_month where year >= 2023")[0][0]}
top = {p: max(day[p]) for p in day}
short = rows("""select sum(greatest(guarantee_mw - delivered_mw, 0) * hours * price_brl) / sum(greatest(guarantee_mw - delivered_mw, 0) * hours),
                       sum(price_brl * hours) / sum(hours) from mart_month""")[0]
published = {int(y): f for y, f in rows("select year, factor_pct from read_csv('../../data/brazil-gsf/published_year.csv')")}

# One month by hand: the dam had a guarantee of 100 MW that month and had sold all of it.
guarantee, delivered, hours, spot = rows(f"select guarantee_mw, delivered_mw, hours, price_brl from mart_month where month = '{EXAMPLE}'")[0]
credited = MW * delivered / guarantee
sold_brl, bought_brl = MW * hours * fixed, (MW - credited) * hours * spot
month = {"month": EXAMPLE, "hours": int(hours), "guarantee_mw": round(guarantee), "delivered_mw": round(delivered), "gsf_pct": round(100 * delivered / guarantee, 1),
         "sold_mw": MW, "credited_mw": round(credited, 1), "bought_mw": round(MW - credited, 1), "fixed_price_brl": round(fixed, 2), "price_brl": round(spot, 2),
         "sold_million": round(sold_brl / 1e6, 2), "bought_million": round(bought_brl / 1e6, 2), "net_million": round((sold_brl - bought_brl) / 1e6, 2)}

# Many dams, one GSF: each large dam's own 2021. The page's table has two of them. Its picture has eight, evenly spread from
# the one that made most of its guarantee to the one that made least, side by side in the order of their names.
own = rows("select dam, guarantee_mw, generated_mw, own_pct, credited_pct from mart_dam_2021 order by own_pct desc")
pair = [next(r for r in own if r[0] == name) for name in ("Tucuruí", "Nova Ponte")]
eight = sorted(own[round(i * (len(own) - 1) / 7)] for i in range(8))
# The dams one below the other on the same water, with its level above and below each of them in 2021.
river = rows("select dam, level_m, foot_m from read_csv('../../data/brazil-gsf/ons_river_2021.csv') order by level_m desc")

story = {
    "years": [{"year": int(r[0]), "months": r[1], "delivered": round(r[2], 1), "brought": round(r[6], 1), "orange": round(r[7], 1),
               "let_go": round(r[4], 1), "kept": round(r[5], 1)} for r in acc],
    "pool": {"credited": round(own[0][4], 1), "dams": [{"dam": r[0], "own": round(r[3], 1)} for r in eight]},
    "river": [{"dam": r[0], "level": r[1], "foot": r[2]} for r in river],
    "day": {**day, "share": {p: round(100 * top[p] / held[p], 1) for p in day}},
    # R$ million a year for a dam of 100 MW: nothing sold ahead, and what each MW sold ahead adds or takes away.
    "dam": {"years": years.tolist(), "average": round(float(pays(0, everything).mean()) * MILLION, 2), "value": [round(float(v) * MILLION, 2) for v in value],
            "swing": [round(float(x) * MILLION / 100, 5) for x in fixed - price], "best": round(best)},
}
results = {
    "years": {str(y): a for y, a in account.items()},
    "gsf_since_2014": {str(y): round({**published, **{y: a["delivered"] for y, a in account.items()}}[y], 1) for y in range(2014, 2027)},
    "guarantee_share_of_use": {str(y): round(100 * a["guarantee_mw"] / a["load_mw"], 1) for y, a in account.items()},
    "dams_2021": {"count": len(own), "most": [own[0][0], round(own[0][3], 1)], "least": [own[-1][0], round(own[-1][3], 1)], "credited": round(own[0][4], 1),
                  "example": {r[0]: {"guarantee_mw": r[1], "generated_mw": r[2], "own_pct": round(r[3], 1)} for r in pair}},
    "month": month,
    "day": {"before": {"top_mw": top["before"], "guarantee_mw": round(held["before"]), "share": story["day"]["share"]["before"]},
            "after": {"top_mw": top["after"], "guarantee_mw": round(held["after"]), "share": story["day"]["share"]["after"]},
            "homes_2024_mw": round(HOMES_GWH_2024 * 1000 / 8784), "noon_share_of_homes": round(100 * top["after"] / (HOMES_GWH_2024 * 1000 / 8784), 1)},
    "price": {"when_short_brl": round(short[0], 1), "average_brl": round(short[1], 1), "extra_pct": round(100 * (short[0] / short[1] - 1), 1)},
    "sell": {"steadiest": round(best, 1), "interval_95": [round(low, 1), round(high, 1)], "without_each_year": without,
             "fixed_price_brl": round(fixed, 2), "average_year_brl": round(float(pays(0, everything).mean()), 2), "average_year_million": story["dam"]["average"],
             "million": {"100": edges(100), str(round(best)): edges(round(best)), "0": edges(0)},
             "held_out": {"chosen_on": "2015-2020", "chosen": round(chosen, 1), "judged_on": "2021-2026", "fixed_price_brl": round(float(at), 2), "million": judge}},
}
json.dump(story, open(out / "story.json", "w", encoding="utf-8"), separators=(",", ":"), ensure_ascii=False)
json.dump(results, open(out / "results.json", "w", encoding="utf-8"), indent=1, ensure_ascii=False)
print(json.dumps(results, indent=1, ensure_ascii=False))
