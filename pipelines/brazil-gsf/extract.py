"""Cuts the grid operator's large public files down to the few small tables this lab reads.

Usage: python extract.py <folder with the ONS parquet files> <output folder>
The ONS files are public (https://dados.ons.org.br, CC BY 4.0): hourly energy balance by region, daily stored energy by
region, weekly operating cost by region, and, for every dam and hour, the water let go that could have made power and, for
2021, the power generated. For the dams in a row on one river, also their daily water levels in 2021.
"""
import glob
import sys
from pathlib import Path

import duckdb

raw, out = Path(sys.argv[1]), Path(sys.argv[2])
db = duckdb.connect()
num = lambda c: f"try_cast({c} as double)"  # the older ONS files store numbers as text


def save(name, sql, params=None):
    rel = db.execute(sql, params or []).df()
    rel.to_csv(out / name, index=False, lineterminator="\n")
    print(f"{name}: {len(rel)} rows")


read = lambda pattern: f"read_parquet('{raw}/{pattern}', union_by_name=true)"

# Generation and load of the whole grid, month by month. 'SIN' rows repeat the sum of the four regions.
save("ons_month.csv", f"""
  with hour as (
    select cast(din_instante as timestamp) as t, sum({num('val_gerhidraulica')}) hydro, sum({num('val_gertermica')}) thermal,
           sum({num('val_gereolica')}) wind, sum({num('val_gersolar')}) solar, sum({num('val_carga')}) load
    from {read('BALANCO_ENERGIA_SUBSISTEMA_*.parquet')} where trim(id_subsistema) <> 'SIN' group by 1)
  select strftime(t, '%Y-%m') as month, count(*) as hours, round(avg(hydro), 1) hydro_mw, round(avg(thermal), 1) thermal_mw,
         round(avg(wind), 1) wind_mw, round(avg(solar), 1) solar_mw, round(avg(load), 1) load_mw
  from hour where t >= '2014-01-01' and t < '2026-12-01' group by 1 order by 1""")

# Energy stored behind the dams on the last day of each month, in MW-months.
save("ons_storage.csv", f"""
  with day as (
    select cast(ear_data as date) d, sum({num('ear_verif_subsistema_mwmes')}) stored, sum({num('ear_max_subsistema')}) room
    from {read('EAR_DIARIO_SUBSISTEMA_*.parquet')} group by 1)
  select strftime(d, '%Y-%m') as month, round(arg_max(stored, d), 1) stored_mwmonth, round(arg_max(room, d), 1) room_mwmonth
  from day where d >= '2018-12-01' and d < '2026-12-01' group by 1 order by 1""")

# Water let go that the turbines could have used, for the whole grid, by month and hour of the day.
spill = [f for f in sorted(glob.glob(str(raw / 'ENERGIA_VERTIDA_TURBINAVEL_*.parquet'))) if not f.endswith('_2024.parquet')]
save("ons_spill_hour.csv", f"""
  with hour as (
    select din_instante t, sum({num('val_energiavertidaturbinavel')}) spill from read_parquet(?, union_by_name=true) group by 1)
  select strftime(t, '%Y-%m') as month, hour(t) as hour, count(*) as hours, round(avg(spill), 2) as spill_mw
  from hour where t < '2026-12-01' group by 1, 2 order by 1, 2""", [spill])

# The weekly operating cost in the Southeast, which set the market price until 2020.
save("ons_cost_week.csv", f"""
  select cast(din_instante as date) as week_ends, round({num('val_cmomediasemanal')}, 2) as cost_brl
  from {read('CMO_SEMANAL_*.parquet')} where trim(id_subsistema) = 'SE' and cast(din_instante as date) between '2015-01-01' and '2021-01-08'
  order by 1""")

# What each large dam made in 2021, the drought, to set beside its own guarantee. The names are the operator's.
save("ons_dam_2021.csv", f"""
  select trim(nom_usina) as dam, count(*) as hours, round(avg({num('val_geracao')}), 1) as generated_mw
  from {read('GERACAO_USINA-2_2021.parquet')}
  where trim(nom_usina) in (select dam from read_csv('{out}/dam_guarantee.csv')) and trim(cod_modalidadeoperacao) = 'TIPO I'
  group by 1 order by 1""")

# The dams that share the water of the Grande and, below it, the Paraná, from the highest to the last: the water's average
# level above and below each one in 2021, in metres above the sea. The register of reservoirs says which river a dam is on.
save("ons_river_2021.csv", f"""
  with river as (
    select trim(nom_reservatorio) as id, min(regexp_replace(trim(nom_usina), ' \\d+ HZ$', '')) as dam, min(trim(nom_rio)) as river from {read('RESERVATORIOS.parquet')}
    where trim(nom_rio) in ('GRANDE', 'PARANÁ') and trim(nom_bacia) in ('GRANDE', 'PARANA') group by 1)
  select dam, river, count(*) as days, round(avg({num('val_nivelmontante')}), 1) as level_m, round(avg({num('val_niveljusante')}), 1) as foot_m
  from {read('DADOS_HIDROLOGICOS_RES_2021.parquet')} join river on trim(nom_reservatorio) = id
  group by 1, 2 order by level_m desc""")
