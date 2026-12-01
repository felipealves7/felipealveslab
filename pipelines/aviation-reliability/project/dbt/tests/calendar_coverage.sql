select source_period from {{ ref('fct_flights') }} group by 1
having count(distinct flight_date)<>day(last_day(min(flight_date)))
