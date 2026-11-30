import re
from pathlib import Path
import duckdb,pandas as pd
ROOT=Path(__file__).resolve().parents[1]
def test_actual_fact_sql_boundaries():
    source=(ROOT/'dbt/target/compiled/aviation_reliability/models/marts/fct_flights.sql').read_text()
    source=re.sub(r'"[^"]+"\."main"\."stg_flights"','fixture',source)
    source=re.sub(r'"[^"]+"\."main"\."dim_airports"','airports',source)
    f=pd.DataFrame({'arrival_delay_minutes':[-20,0,14,15,90,None,None,None],
      'cancelled':[0,0,0,0,0,1,0,0],'diverted':[0,0,0,0,0,0,1,0],
      'origin_id':[1]*8,'destination_id':[2]*8,'origin':['A']*8,'destination':['B']*8,
      'origin_city':['A']*8,'destination_city':['B']*8})
    c=duckdb.connect();c.register('fixture',f)
    c.register('airports',pd.DataFrame({'airport_id':[1,2],'airport':['A','B'],'city':['A','B']}))
    r=c.execute(source).df();c.close()
    assert r.scheduled.sum()==8 and r.observed_arrivals.sum()==5
    assert r.on_time.tolist()==[1,1,1,0,0,0,0,0]
    assert r.delayed.tolist()==[0,0,0,1,1,0,0,0]
    assert r.unclassified.tolist()==[0,0,0,0,0,0,0,1]
    assert r.arrival_delay_sum.sum()==99 and r.positive_delay_sum.sum()==119
def test_midnight_and_time_bands():
    f=pd.read_parquet(ROOT/'data/selected/flights_2025-01.parquet').head(8).copy()
    f['CRSDepTime']=[0,559,600,1159,1200,1759,1800,2400]
    s=(ROOT/'dbt/target/compiled/aviation_reliability/models/staging/stg_flights.sql').read_text()
    s=re.sub(r'"[^"]+"\."main"\."raw_flights"','fixture',s)
    c=duckdb.connect();c.register('fixture',f);r=c.execute(s).df();c.close()
    assert r.departure_band.tolist()==['00-05','00-05','06-11','06-11','12-17','12-17','18-23','00-05']
