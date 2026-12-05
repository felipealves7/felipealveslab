-- The Lab's shared calendar: one row per day from 2000 to 2030. MetricFlow uses it as its time
-- spine, and every fact joins its dates to it, whatever grain its data comes in. The period codes
-- follow ISO 8601 and the SDMX reporting periods that statistics APIs take: 2020-04, 2020-Q2, 2020-W15.
select
    cast(day as date) as date_day,
    cast(isodow(day) as integer) as iso_weekday,
    cast(date_trunc('week', day) as date) as week_start,
    cast(isoyear(day) as integer) as iso_year,
    cast(weekofyear(day) as integer) as iso_week,
    printf('%d-W%02d', isoyear(day), weekofyear(day)) as iso_week_code,
    cast(date_trunc('month', day) as date) as month_start,
    strftime(day, '%Y-%m') as month_code,
    cast(month(day) as integer) as calendar_month,
    cast(date_trunc('quarter', day) as date) as quarter_start,
    printf('%d-Q%d', year(day), quarter(day)) as quarter_code,
    cast(year(day) as integer) as calendar_year,
    cast(quarter(day) as integer) as calendar_quarter,
    cast(date_trunc('year', day) as date) as year_start
from range(timestamp '2000-01-01', timestamp '2031-01-01', interval 1 day) as t(day)
