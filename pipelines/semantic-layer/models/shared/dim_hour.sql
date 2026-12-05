-- The Lab's hourly calendar: one row per hour from 2000 to 2030, the time spine MetricFlow uses for
-- metrics read by the hour (the January lab's hourly load). Hours are clock hours with no time zone,
-- as ONS publishes them.
select
    cast(hour as timestamp) as hour_start,
    cast(hour as date) as date_day,
    cast(hour(hour) as integer) as hour_of_day
from range(timestamp '2000-01-01', timestamp '2031-01-01', interval 1 hour) as t(hour)
