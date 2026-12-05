-- Each hour of 2020 and 2021 by subsystem, with the mean load of the same clock hour on its day's two
-- weekday-aligned reference days (364 and 728 days earlier). A day's hours count only when the day is
-- comparable (no holiday-type day among the three) and the day and both reference days hold all 24
-- hours with no zero hour, the rule pipelines/power-lockdown/analyse.mjs uses. Summing both columns
-- over any set of hours and dividing gives the change at that level of detail; over a day's 24 hours
-- it is the day's change in fct_load_vs_reference.
with cal as (
    select * from {{ ref('dim_power_calendar') }}
),
hours as (
    select * from {{ ref('stg_ons_load_hourly') }}
),
full_days as (
    select subsystem_id, date_day from {{ ref('fct_load_daily') }}
),
compared as (
    select
        h.subsystem_id,
        h.hour_start,
        h.date_day,
        h.load_mwh,
        c.reference_day_a,
        c.reference_day_b
    from hours as h
    join cal as c on c.date_day = h.date_day and c.comparable
    join full_days as d on d.subsystem_id = h.subsystem_id and d.date_day = h.date_day
    join full_days as da on da.subsystem_id = h.subsystem_id and da.date_day = c.reference_day_a
    join full_days as db on db.subsystem_id = h.subsystem_id and db.date_day = c.reference_day_b
    where year(h.date_day) >= 2020
)
select
    md5(c.subsystem_id || '|' || cast(c.hour_start as varchar)) as comparison_hour_id,
    c.subsystem_id,
    c.hour_start,
    c.date_day,
    cast(hour(c.hour_start) as integer) as hour_of_day,
    c.load_mwh as compared_load_mwh,
    (a.load_mwh + b.load_mwh) / 2 as reference_load_mwh
from compared as c
join hours as a on a.subsystem_id = c.subsystem_id and a.date_day = c.reference_day_a and hour(a.hour_start) = hour(c.hour_start)
join hours as b on b.subsystem_id = c.subsystem_id and b.date_day = c.reference_day_b and hour(b.hour_start) = hour(c.hour_start)
