-- A dam with a guarantee of 100 MW a year, month by month since 2015: the MW the pool credits it with, and the price. Owners
-- spread the year's guarantee over the months, and that cancels: what counts is the month's delivery against the year's
-- guarantee. Before 2019 only the year's GSF is published, so the year's guarantee is the delivery divided by it.
with early as (
  select g.month, g.year, g.hours, g.hydro_mw * s.pool_share as delivered_mw
  from {{ ref('stg_grid') }} as g
  cross join (select avg(delivered_mw / hydro_mw) as pool_share from {{ ref('mart_month') }} where delivered_from <> 'estimated') as s
  where g.year between 2015 and 2018
),
early_year as (
  select e.year, sum(e.delivered_mw * e.hours) / sum(e.hours) / (any_value(f.factor_pct) / 100) as guarantee_mw
  from early as e join read_csv('{{ var("data") }}/brazil-gsf/published_year.csv') as f using (year) group by 1
),
everything as (
  select e.month, e.year, e.hours, 100 * e.delivered_mw / y.guarantee_mw as credited from early as e join early_year as y using (year)
  union all
  select m.month, m.year, m.hours, 100 * m.delivered_mw / y.guarantee_mw from {{ ref('mart_month') }} as m join {{ ref('mart_year') }} as y using (year)
)
select e.*, p.price_brl from everything as e join {{ ref('stg_price') }} as p using (month)
order by month
