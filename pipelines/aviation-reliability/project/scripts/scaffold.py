"""Source generator retained for traceability; generated SQL is the executed source."""
from pathlib import Path
import yaml
ROOT=Path(__file__).resolve().parents[1]
def put(p,s):
    f=ROOT/p;f.parent.mkdir(parents=True,exist_ok=True);f.write_text(s.strip()+'\n')
put('dbt/dbt_project.yml',"""
name: aviation_reliability
version: '1.0.0'
config-version: 2
profile: aviation_reliability
model-paths: [models]
test-paths: [tests]
macro-paths: [macros]
target-path: target
flags:
  send_anonymous_usage_stats: false
models:
  aviation_reliability:
    raw:
      +materialized: view
    staging:
      +materialized: view
    marts:
      +materialized: table
""")
put('dbt/profiles.yml',"""
aviation_reliability:
  target: dev
  outputs:
    dev:
      type: duckdb
      path: "{{ env_var('AVIATION_DB') }}"
      threads: 4
      settings:
        memory_limit: 4GB
        preserve_insertion_order: false
""")
put('dbt/models/raw/raw_flights.sql',"""
select * from read_parquet('{{ env_var("AVIATION_DATA_DIR") }}/*.parquet',union_by_name=true)
""")
put('dbt/models/staging/stg_flights.sql',"""
select source_period||':'||cast(source_row as varchar) as flight_id,
 md5(concat_ws('|',cast(FlightDate as varchar),cast(DOT_ID_Reporting_Airline as integer),
 cast(Flight_Number_Reporting_Airline as integer),cast(OriginAirportID as integer),
 cast(DestAirportID as integer),cast(CRSDepTime as integer))) as natural_key,
 source_period,source_sha256,cast(source_row as bigint) as source_row,
 cast(FlightDate as date) as flight_date,cast(Year as integer) as year,cast(Month as integer) as month,
 cast(DayOfWeek as integer) as day_of_week,Reporting_Airline as carrier,
 cast(DOT_ID_Reporting_Airline as integer) as carrier_id,
 cast(Flight_Number_Reporting_Airline as integer) as flight_number,
 cast(OriginAirportID as integer) as origin_id,Origin as origin,OriginCityName as origin_city,
 cast(DestAirportID as integer) as destination_id,Dest as destination,DestCityName as destination_city,
 cast(CRSDepTime as integer) as scheduled_departure_hhmm,
 case when CRSDepTime<600 or CRSDepTime=2400 then '00-05' when CRSDepTime<1200 then '06-11'
      when CRSDepTime<1800 then '12-17' else '18-23' end as departure_band,
 cast(Cancelled as integer) as cancelled,cast(Diverted as integer) as diverted,
 cast(ArrDelay as double) as arrival_delay_minutes,cast(ArrDel15 as integer) as source_delayed_flag,
 cast(Distance as double) as distance_miles
from {{ ref('raw_flights') }}
""")
put('dbt/models/marts/dim_airports.sql',"""
with codes as (
 select airport_id,airport,min(city) as city,min(flight_date) as first_seen from (
  select origin_id as airport_id,origin as airport,origin_city as city,flight_date from {{ ref('stg_flights') }}
  union all select destination_id,destination,destination_city,flight_date from {{ ref('stg_flights') }}
 ) group by 1,2
)
select airport_id,string_agg(airport,' / ' order by first_seen,airport) as airport,min(city) as city
from codes group by 1
""")
put('dbt/macros/replace_partitions.sql',"""
{% macro replace_partitions() %}
{% if is_incremental() %}
 {% set periods=var('reload_periods',[]) %}
 {% if periods|length==0 %}{{ exceptions.raise_compiler_error('Incremental run requires reload_periods; use --full-refresh to rebuild all.') }}{% endif %}
 delete from {{ this }} where source_period in ({% for p in periods %}'{{ p }}'{% if not loop.last %},{% endif %}{% endfor %})
{% else %}select 1{% endif %}
{% endmacro %}
""")
put('dbt/models/marts/fct_flights.sql',"""
{{ config(materialized='incremental',incremental_strategy='append',pre_hook="{{ replace_partitions() }}",on_schema_change='fail') }}
with base as (
 select *,cancelled=0 and diverted=0 and arrival_delay_minutes is not null as observed
 from {{ ref('stg_flights') }}
 {% if is_incremental() %}
 where source_period in ({% for p in var('reload_periods',[]) %}'{{ p }}'{% if not loop.last %},{% endif %}{% endfor %})
 {% endif %}
)
select base.* exclude(origin,destination,origin_city,destination_city),
 base.origin as reported_origin,base.destination as reported_destination,
 a.airport as origin,a.city as origin_city,b.airport as destination,b.city as destination_city,
 1::bigint as scheduled,cast(observed as bigint) as observed_arrivals,
 cast(observed and arrival_delay_minutes<15 as bigint) as on_time,
 cast(observed and arrival_delay_minutes>=15 as bigint) as delayed,
 cast(cancelled=0 and diverted=0 and not observed as bigint) as unclassified,
 case when observed then arrival_delay_minutes else 0 end as arrival_delay_sum,
 case when observed then greatest(arrival_delay_minutes,0) else 0 end as positive_delay_sum
from base left join {{ ref('dim_airports') }} a on base.origin_id=a.airport_id
left join {{ ref('dim_airports') }} b on base.destination_id=b.airport_id
""")
AGGS="""count(*)::bigint as scheduled,sum(cancelled)::bigint as cancelled,sum(diverted)::bigint as diverted,
sum(observed_arrivals)::bigint as observed_arrivals,sum(on_time)::bigint as on_time,
sum(delayed)::bigint as delayed,sum(unclassified)::bigint as unclassified,
sum(arrival_delay_sum)::double as arrival_delay_sum,sum(positive_delay_sum)::double as positive_delay_sum"""
DIMS={
 'mart_month':['source_period','year','month'],
 'mart_airport_month':['source_period','year','month','origin_id','origin','origin_city'],
 'mart_route_month':['source_period','year','month','origin_id','origin','destination_id','destination','carrier','departure_band'],
 'mart_airport_day':['flight_date','year','month','origin_id','origin'],
 'mart_network_day':['flight_date','year','month']}
for n,ds in DIMS.items():
    put('dbt/models/marts/'+n+'.sql',f"select {','.join(ds)},\n{AGGS}\nfrom {{{{ ref('fct_flights') }}}}\ngroup by "+','.join(str(i+1) for i in range(len(ds))))
TESTS={
 'raw_flags':"""select source_period,source_row from {{ ref('raw_flights') }}
where Cancelled is null or Diverted is null or Cancelled not in (0,1) or Diverted not in (0,1)
or (Cancelled=1 and Diverted=1) or FlightDate is null or Origin is null or Dest is null
or Reporting_Airline is null or CRSDepTime is null or CRSDepTime<0 or CRSDepTime>2400
or (cast(CRSDepTime as integer)%100)>59""",
 'raw_periods':"""select source_period from {{ ref('raw_flights') }} group by 1
having min(strftime(FlightDate,'%Y-%m'))<>source_period or max(strftime(FlightDate,'%Y-%m'))<>source_period""",
 'source_delay_agreement':"""select flight_id from {{ ref('fct_flights') }}
where observed and source_delayed_flag is not null and source_delayed_flag<>delayed""",
 'status_partition':"""select flight_id from {{ ref('fct_flights') }}
where scheduled<>cancelled+diverted+on_time+delayed+unclassified
or observed_arrivals<>on_time+delayed or positive_delay_sum<0""",
 'mart_reconciliation':"""with r as (
select source_period,sum(scheduled) as n,sum(on_time) as o,sum(cancelled) as c,sum(observed_arrivals) as a,
sum(arrival_delay_sum) as d from {{ ref('mart_route_month') }} group by 1)
select r.* from r full join {{ ref('mart_month') }} m using(source_period)
where r.n is distinct from m.scheduled or r.o is distinct from m.on_time
or r.c is distinct from m.cancelled or r.a is distinct from m.observed_arrivals
or abs(r.d-m.arrival_delay_sum)>0.000001""",
 'calendar_coverage':"""select source_period from {{ ref('fct_flights') }} group by 1
having count(distinct flight_date)<>day(last_day(min(flight_date)))""",
 'airport_id_coverage':"""select flight_id from {{ ref('fct_flights') }} where origin is null or destination is null"""}
for n,s in TESTS.items():put('dbt/tests/'+n+'.sql',s)
def col(n,d,t=None,typ=None):
    r={'name':n,'description':d}
    if t:r['data_tests']=t
    if typ:r['data_type']=typ
    return r
models=[
 {'name':'raw_flights','description':'All reported source rows in selected monthly archives. No sampling or imputation.'},
 {'name':'stg_flights','description':'Typed fields and stable BTS airport identity.',
  'columns':[col('flight_id','Period plus original row; whole periods replaced on revisions.',['unique','not_null']),
             col('natural_key','Date, DOT carrier, flight number, origin/destination IDs and scheduled departure.',['unique','not_null'])]},
 {'name':'fct_flights','description':'Additive flight facts. Incremental processing replaces complete declared months, including updates and deletions.',
  'columns':[col('flight_id','Source record identity.',['unique','not_null']),col('source_period','YYYY-MM partition.',['not_null']),
   col('origin_id','Stable BTS id.',['not_null',{'relationships':{'arguments':{'to':"ref('dim_airports')",'field':'airport_id'}}}]),
   col('destination_id','Stable BTS id.',['not_null',{'relationships':{'arguments':{'to':"ref('dim_airports')",'field':'airport_id'}}}]),
   col('observed_arrivals','Not cancelled or diverted; delay is observed.'),
   col('on_time','Observed arrival strictly less than 15 minutes late.'),
   col('delayed','Observed arrival at least 15 minutes late.'),
   col('unclassified','Neither cancelled nor diverted, but arrival delay absent.'),
   col('arrival_delay_sum','Signed minutes; early arrivals reduce the sum.'),
   col('positive_delay_sum','max(arrival delay,0); early arrivals contribute zero.')]},
 {'name':'dim_airports','description':'One row per BTS id. Historical codes retained in chronological label.',
  'columns':[col('airport_id','BTS id.',['unique','not_null']),col('airport','Historical code label.',['not_null'])]}]
for n,ds in DIMS.items():
    columns=[]
    for c in ds:
        typ='integer' if c in ['year','month','origin_id','destination_id'] else 'date' if c=='flight_date' else 'varchar'
        columns.append(col(c,'Grouping dimension '+c,['not_null'],typ))
    for c in ['scheduled','cancelled','diverted','observed_arrivals','on_time','delayed','unclassified','arrival_delay_sum','positive_delay_sum']:
        x=col(c,'Additive measure. Sum before dividing; see methodology.',['not_null'],'double' if c.endswith('_sum') else 'bigint')
        x['constraints']=[{'type':'not_null'}]
        if c!='arrival_delay_sum':x['constraints'].append({'type':'check','expression':f'{c}>=0'})
        columns.append(x)
    models.append({'name':n,'description':'Canonical additive mart; airport grouping means departure origin and subsequent arrival outcome.',
      'config':{'contract':{'enforced':True}},'columns':columns})
put('dbt/models/schema.yml',yaml.safe_dump({'version':2,'models':models},sort_keys=False))
put('dbt/models/exposures.yml',yaml.safe_dump({'version':2,'exposures':[
 {'name':'kaggle_aviation_reliability','type':'analysis','maturity':'low','owner':{'name':'Felipe Alves'},
  'description':'Notebook. Native execution and release pending account access and approval.',
  'depends_on':["ref('mart_month')","ref('mart_route_month')","ref('mart_network_day')"]},
 {'name':'tableau_aviation_reliability','type':'dashboard','maturity':'low','owner':{'name':'Felipe Alves'},
  'description':'Native Tableau dashboard pending account access and approval.',
  'depends_on':["ref('mart_route_month')"]}]},sort_keys=False))
print('Generated dbt source.')
