select flight_id from {{ ref('fct_flights') }}
where observed and source_delayed_flag is not null and source_delayed_flag<>delayed
