-- The daily load built here from the Parquet hours must be the daily load the Node pipeline
-- (pipelines/power-lockdown/analyse.mjs) wrote, day by day and subsystem by subsystem: the same days,
-- and the same MWh to its rounding of 0.001. Any row returned is a failure.
with here as (
    select subsystem_id, date_day, load_mwh from {{ ref('fct_load_daily') }}
),
node as (
    select subsystem as subsystem_id, date as date_day, mwh from {{ source('power_lockdown', 'daily_load') }}
)
select coalesce(h.subsystem_id, n.subsystem_id) as subsystem_id, coalesce(h.date_day, n.date_day) as date_day,
       h.load_mwh, n.mwh
from here as h
full outer join node as n on n.subsystem_id = h.subsystem_id and n.date_day = h.date_day
where h.load_mwh is null or n.mwh is null or abs(h.load_mwh - n.mwh) > 0.0006
