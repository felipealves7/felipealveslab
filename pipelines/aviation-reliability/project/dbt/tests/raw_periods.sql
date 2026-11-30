select source_period from {{ ref('raw_flights') }} group by 1
having min(strftime(FlightDate,'%Y-%m'))<>source_period or max(strftime(FlightDate,'%Y-%m'))<>source_period
