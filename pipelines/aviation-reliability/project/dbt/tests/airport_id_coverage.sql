select flight_id from {{ ref('fct_flights') }} where origin is null or destination is null
