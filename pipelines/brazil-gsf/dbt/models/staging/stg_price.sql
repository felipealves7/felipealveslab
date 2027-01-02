-- The market price in the Southeast by month, in R$/MWh. From 2021 it is the mean of the published hourly price. Before
-- that the price was set every week from the grid operator's cost, held between the year's floor and ceiling, so it is
-- rebuilt that way. Each week's cost covers the seven days that end on its date. A floor or ceiling the week never
-- reached, or could not be verified, is left empty.
with limits as (
  select * from read_csv('{{ var("data") }}/brazil-gsf/price_limits.csv', types = {'floor_brl': 'DOUBLE', 'ceiling_brl': 'DOUBLE'})
),
days as (
  select cast(w.week_ends - to_days(cast(k.range as integer)) as date) as day, w.cost_brl
  from read_csv('{{ var("data") }}/brazil-gsf/ons_cost_week.csv') as w, range(7) as k
),
weekly as (
  select strftime(d.day, '%Y-%m') as month, avg(least(greatest(d.cost_brl, coalesce(l.floor_brl, 0)), coalesce(l.ceiling_brl, 1e9))) as price_brl
  from days as d join limits as l on l.year = year(d.day)
  group by 1
),
hourly as (
  select left(MES_REFERENCIA, 4) || '-' || right(MES_REFERENCIA, 2) as month, avg(PLD_HORA) as price_brl
  from read_csv('{{ var("data") }}/ccee-pld-horario/pld_horario_*.csv', delim = ';', header = true,
    types = {'MES_REFERENCIA': 'VARCHAR', 'DIA': 'VARCHAR', 'HORA': 'VARCHAR', 'PLD_HORA': 'DOUBLE'})
  where SUBMERCADO = 'SUDESTE'
  group by 1
)
select month, price_brl, 'rebuilt' as price_from from weekly
union all
select month, price_brl, 'published' from hourly where month <= '2026-11'
