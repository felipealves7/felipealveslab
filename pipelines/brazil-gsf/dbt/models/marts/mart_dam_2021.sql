-- One drought, many dams: the share of its own guarantee each one generated in 2021, beside the share the pool credited to all.
select d.dam, d.guarantee_mw, d.generated_mw, 100 * d.generated_mw / d.guarantee_mw as own_pct, y.delivered as credited_pct
from {{ ref('stg_dam_2021') }} as d
cross join (select delivered from {{ ref('mart_year') }} where year = 2021) as y
order by own_pct desc
