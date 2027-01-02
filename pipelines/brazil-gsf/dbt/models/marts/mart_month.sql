-- One row a month from January 2019: guarantee, delivered, let go, kept, and the price, in average MW and R$/MWh.
-- A month with no published delivery is the grid's hydro generation times the share of it that reached the pool in the
-- months of 2022 and 2023, where both are published.
with share as (
  select avg(p.delivered_mw / g.hydro_mw) as pool_share
  from {{ ref('stg_pool') }} as p join {{ ref('stg_grid') }} as g using (month)
  where p.delivered_mw is not null and g.year in (2022, 2023)
),
spill as (select month, sum(spill_mw * hours) / sum(hours) as spill_mw from {{ ref('stg_spill_hour') }} group by 1)
select
  p.month, g.year, g.hours, p.guarantee_mw, coalesce(p.delivered_mw, g.hydro_mw * s.pool_share) as delivered_mw, p.delivered_from,
  w.spill_mw * s.pool_share as let_go_mw,
  (g.stored_mwmonth - lag(g.stored_mwmonth) over (order by g.month)) * s.pool_share as kept_mwmonth,
  g.hydro_mw, g.wind_mw, g.solar_mw, g.load_mw, c.price_brl, c.price_from
from {{ ref('stg_grid') }} as g
left join {{ ref('stg_pool') }} as p using (month)
left join spill as w using (month)
left join {{ ref('stg_price') }} as c using (month)
cross join share as s
where g.month >= '2018-12'
qualify g.month >= '2019-01'
