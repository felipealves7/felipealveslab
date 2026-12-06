-- OxCGRT stringency by state and day, 2020 and 2021: the state-level fact behind state_stringency.
-- Each state's own value, before any weighting into subsystems.
select
    md5(state || '|' || cast(date_day as varchar)) as state_day_id,
    state,
    date_day,
    stringency
from {{ ref('stg_oxcgrt_stringency') }}
where stringency is not null
