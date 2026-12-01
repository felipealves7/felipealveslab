select source_period,source_row from {{ ref('raw_flights') }}
where Cancelled is null or Diverted is null or Cancelled not in (0,1) or Diverted not in (0,1)
or (Cancelled=1 and Diverted=1) or FlightDate is null or Origin is null or Dest is null
or Reporting_Airline is null or CRSDepTime is null or CRSDepTime<0 or CRSDepTime>2400
or (cast(CRSDepTime as integer)%100)>59
