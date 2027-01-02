-- The year's account, in % of the guarantee. Delivered is the year's GSF. Delivered + kept + let go is the power the rivers
-- brought, so:
-- 100 - delivered = water that never came + water kept for later + water let go.
with y as (
  select year, count(*) as months,
    sum(guarantee_mw * hours) / sum(hours) as guarantee_mw, sum(delivered_mw * hours) / sum(hours) as delivered_mw,
    sum(let_go_mw * hours) / sum(hours) as let_go_mw, sum(kept_mwmonth) / count(*) as kept_mw,
    avg(wind_mw + solar_mw) as wind_solar_mw, sum(load_mw * hours) / sum(hours) as load_mw
  from {{ ref('mart_month') }} group by 1
)
select year, months, guarantee_mw, delivered_mw, let_go_mw, kept_mw, wind_solar_mw, load_mw,
  100 * delivered_mw / guarantee_mw as delivered,
  100 * (guarantee_mw - delivered_mw) / guarantee_mw as missing,
  100 * let_go_mw / guarantee_mw as let_go,
  100 * kept_mw / guarantee_mw as kept,
  100 * (delivered_mw + kept_mw + let_go_mw) / guarantee_mw as brought,
  greatest(0, least(100 * (guarantee_mw - delivered_mw) / guarantee_mw, 100 * (kept_mw + let_go_mw) / guarantee_mw)) as came_and_missed
from y
order by year
