-- The lab's calendar (pipelines/power-lockdown/calendar.mjs): weekday, ISO week, holidays, bridge,
-- Carnival and Easter days, and the two weekday-aligned reference days, 364 and 728 days earlier.
-- comparable is true when none of the three days is a holiday-type day.
select
    date as date_day,
    weekday,
    week as iso_week,
    holiday,
    ref_a as reference_day_a,
    ref_b as reference_day_b,
    comparable = 1 as comparable
from {{ source('power_lockdown', 'calendar') }}
