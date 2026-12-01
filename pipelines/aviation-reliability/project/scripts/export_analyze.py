import json,os
from pathlib import Path
import duckdb,pandas as pd
from analysis_core import COUNTS,metrics,fixed_mix,block_bootstrap,airport_persistence
ROOT=Path(__file__).resolve().parents[1];OUT=ROOT/'data/curated';OUT.mkdir(parents=True,exist_ok=True)
con=duckdb.connect(os.environ['AVIATION_DB'],read_only=True);frames={}
for t in ['mart_month','mart_airport_month','mart_route_month','mart_airport_day','mart_network_day','dim_airports']:
    f=con.execute('select * from '+t).df()
    f=f.sort_values([c for c in f.columns if c not in COUNTS]).reset_index(drop=True)
    f.to_parquet(OUT/(t+'.parquet'),index=False,compression='zstd');f.to_csv(OUT/(t+'.csv'),index=False)
    frames[t]=f
m=frames['mart_month']
raw=pd.DataFrame(json.loads((ROOT/'evidence/independent-raw-totals.json').read_text())).rename(columns={'period':'source_period'})
joined=m.merge(raw,on='source_period',suffixes=('_dbt','_csv'),validate='one_to_one');assert len(joined)==len(raw)==len(m)
comparisons=[]
for c in COUNTS:
    diff=(joined[c+'_dbt']-joined[c+'_csv']).abs().max();assert diff<1e-6,(c,diff)
    comparisons.append({'metric':c,'periods':len(raw),'max_absolute_difference':float(diff),'passed':True})
assert int(raw.source_flag_mismatches.sum())==0
verification={'passed':True,'raw_csv_vs_dbt':comparisons,'total_rows':int(m.scheduled.sum()),
 'source_flag_mismatches':0,'unclassified_rows':int(m.unclassified.sum()),'periods':len(raw),
 'date_min':con.execute('select min(flight_date) from fct_flights').fetchone()[0].isoformat(),
 'date_max':con.execute('select max(flight_date) from fct_flights').fetchone()[0].isoformat()}
(ROOT/'evidence/kpi-reconciliation.json').write_text(json.dumps(verification,indent=2)+'\n')
results={'full_2025':metrics(m[m.year.eq(2025)]),
 'jan_aug_2025':metrics(m[m.year.eq(2025)&m.month.le(8)]),'jan_aug_2026':metrics(m[m.year.eq(2026)&m.month.le(8)])}
results['raw_otp_change_pp']=100*(results['jan_aug_2026']['arrival_otp']-results['jan_aug_2025']['arrival_otp'])
results['fixed_mix']=fixed_mix(frames['mart_route_month'])
results['fixed_mix_sensitivity']={str(n):fixed_mix(frames['mart_route_month'],n) for n in [5,50]}
results['block_bootstrap']=block_bootstrap(frames['mart_network_day'])
results['block_sensitivity']={str(b):block_bootstrap(frames['mart_network_day'],block=b) for b in [3,14]}
airport=airport_persistence(frames['mart_airport_month'],m);airport.to_csv(OUT/'airport_persistence.csv',index=False)
results['latest_eligible_origins']=airport[airport.year.eq(2026)].sort_values('arrival_otp').head(12).to_dict('records')
q=con.execute("""select quantile_cont(arrival_delay_minutes,[.5,.9,.95,.99]),
min(arrival_delay_minutes),max(arrival_delay_minutes) from fct_flights where observed""").fetchone()
results['delay_distribution']=dict(zip(['median','p90','p95','p99','min','max'],[*q[0],q[1],q[2]]))
hist=con.execute("""select case when arrival_delay_minutes < -30 then -60 when arrival_delay_minutes>=180 then 180
else floor(arrival_delay_minutes/15)*15 end as bin_start,count(*) as flights
from fct_flights where observed group by 1 order by 1""").df()
hist.to_csv(OUT/'delay_histogram.csv',index=False)
codes=con.execute("""select origin_id,list(distinct reported_origin order by reported_origin) as reported_codes
from fct_flights group by 1 having count(distinct reported_origin)>1""").df()
codes.to_json(OUT/'airport_code_history.json',orient='records',indent=2)
(ROOT/'evidence/analysis-results.json').write_text(json.dumps(results,indent=2)+'\n')
con.close();print(json.dumps({'validation':verification,'analysis':results},indent=2))
