-- The average day of the water let go, hour by hour, before the solar panels and after them.
select case when year <= 2019 then 'before' else 'after' end as period, hour, sum(spill_mw * hours) / sum(hours) as spill_mw, count(distinct year) as years
from {{ ref('stg_spill_hour') }}
where year <= 2019 or year >= 2023
group by 1, 2
order by 1, 2
