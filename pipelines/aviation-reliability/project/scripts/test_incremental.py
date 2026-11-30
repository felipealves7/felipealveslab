"""Actual dbt replacement on isolated deliberately altered real-row fixtures."""
import json,os,subprocess,sys,tempfile
from pathlib import Path
import duckdb,pandas as pd
ROOT=Path(__file__).resolve().parents[1]
def main():
    steps=[]
    with tempfile.TemporaryDirectory(prefix='aviation-incremental-') as tmp:
        t=Path(tmp);raw=t/'selected';raw.mkdir()
        for period in ['2025-01','2025-02']:
            pd.read_parquet(ROOT/f'data/selected/flights_{period}.parquet').head(20).to_parquet(raw/f'{period}.parquet',index=False)
        env=os.environ.copy();env.update(AVIATION_DB=str(t/'test.duckdb'),AVIATION_DATA_DIR=str(raw),DBT_SEND_ANONYMOUS_USAGE_STATS='false')
        def run(args,name,expect=0):
            cmd=[str(Path(sys.executable).with_name('dbt')),*args,'--project-dir',str(ROOT/'dbt'),
              '--profiles-dir',str(ROOT/'dbt'),'--target-path',str(t/'target'),'--log-path',str(t/'logs')]
            p=subprocess.run(cmd,env=env,capture_output=True,text=True)
            (ROOT/'evidence'/f'incremental-{name}.log').write_text(p.stdout+p.stderr)
            assert (p.returncode==0)==(expect==0),(name,p.stdout[-2500:])
            steps.append({'step':name,'exit_code':p.returncode,'passed':True})
        def snapshot():
            c=duckdb.connect(str(t/'test.duckdb'),read_only=True)
            r=c.execute('select flight_id,arrival_delay_minutes,scheduled,on_time,delayed from fct_flights order by flight_id').fetchall()
            c.close();return r
        run(['run','--full-refresh'],'initial');initial=snapshot();assert len(initial)==40
        f=pd.read_parquet(raw/'2025-02.parquet');f.loc[0,'ArrDelay']=180;f.loc[0,'ArrDel15']=1;f=f.drop(index=1)
        extra=f.iloc[[2]].copy();extra['source_row']=999;extra['Flight_Number_Reporting_Airline']=9999
        pd.concat([f,extra],ignore_index=True).to_parquet(raw/'2025-02.parquet',index=False)
        run(['run','--vars','{"reload_periods":["2025-02"]}'],'replace');changed=snapshot()
        assert len(changed)==40 and changed!=initial
        assert not any(r[0]=='2025-02:2' for r in changed) and any(r[0]=='2025-02:999' for r in changed)
        run(['run','--vars','{"reload_periods":["2025-02"]}'],'repeat');assert snapshot()==changed
        run(['run','--full-refresh'],'rebuild');assert snapshot()==changed
        run(['run','--select','fct_flights'],'missing-partition-guard',expect=1)
    report={'passed':True,'fixture_rows':40,'production_data_modified':False,'deliberately_modified_fixture':True,
      'update_delete_insert_verified':True,'repeat_idempotent':True,'matches_full_refresh':True,'steps':steps}
    (ROOT/'evidence/incremental-validation.json').write_text(json.dumps(report,indent=2)+'\n');print(json.dumps(report,indent=2))
if __name__=='__main__':main()
