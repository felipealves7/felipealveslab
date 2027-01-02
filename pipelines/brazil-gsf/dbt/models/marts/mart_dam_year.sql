-- What a dam with a guarantee of 100 MW earns in a year, by how much of it was sold ahead. Sold power earns the average price of
-- the twelve years, which favours neither side; the rest is sold, or what is missing bought, at each month's price.
-- earned = fixed * sold + rest_earned - sold * price_mean, in R$ for every MWh of guarantee.
with flat as (select sum(price_brl * hours) / sum(hours) as fixed_brl from {{ ref('mart_dam_month') }})
select m.year, any_value(f.fixed_brl) as fixed_brl,
  sum(m.credited * m.price_brl * m.hours) / sum(m.hours) / 100 as all_unsold_brl,
  sum(m.price_brl * m.hours) / sum(m.hours) as price_brl
from {{ ref('mart_dam_month') }} as m cross join flat as f
group by 1
order by 1
