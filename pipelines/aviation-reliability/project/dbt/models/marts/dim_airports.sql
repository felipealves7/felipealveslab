with codes as (
 select airport_id,airport,min(city) as city,min(flight_date) as first_seen from (
  select origin_id as airport_id,origin as airport,origin_city as city,flight_date from {{ ref('stg_flights') }}
  union all select destination_id,destination,destination_city,flight_date from {{ ref('stg_flights') }}
 ) group by 1,2
)
select airport_id,string_agg(airport,' / ' order by first_seen,airport) as airport,min(city) as city
from codes group by 1
