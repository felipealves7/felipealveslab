-- At the average price, how much is sold ahead moves the good and the bad years and leaves the average alone.
select abs(sum(m.hours * (f.fixed_brl - m.price_brl)) / sum(m.hours)) as drift
from {{ ref('mart_dam_month') }} as m cross join (select any_value(fixed_brl) as fixed_brl from {{ ref('mart_dam_year') }}) as f
having abs(sum(m.hours * (f.fixed_brl - m.price_brl)) / sum(m.hours)) > 1e-6
