"""Local reproducible build. All DB files are in a fresh local temporary directory."""
import argparse,json,os,subprocess,sys,tempfile,time,shutil
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
p=argparse.ArgumentParser();p.add_argument('--download',action='store_true');p.add_argument('--skip-notebook',action='store_true')
a=p.parse_args();steps=[]
def run(name,args,env=None):
    started=time.monotonic()
    with (ROOT/'evidence'/f'{name}.log').open('w') as log:
        proc=subprocess.run([sys.executable,*args],cwd=ROOT,env=env,stdout=log,stderr=subprocess.STDOUT)
    steps.append({'step':name,'exit_code':proc.returncode,'seconds':round(time.monotonic()-started,3)})
    print(name,proc.returncode,flush=True)
    if proc.returncode:raise RuntimeError(f'{name} failed; see evidence/{name}.log')
if a.download:
    run('download',['scripts/download.py']);run('ingestion',['scripts/ingest.py'])
assert (ROOT/'data/selected/flights_2026-08.parquet').exists(),'Use --download or the foundation package.'
with tempfile.TemporaryDirectory(prefix='aviation-build-') as tmp:
    env=os.environ.copy();env['AVIATION_DB']=str(Path(tmp)/'aviation.duckdb')
    run('dbt-build',['scripts/dbt_run.py','build','--full-refresh'],env)
    run('analysis-run',['scripts/export_analyze.py'],env)
    run('pytest',['-m','pytest','tests','-q'],env)
    run('incremental-validation',['scripts/test_incremental.py'],env)
    run('dbt-docs',['scripts/dbt_run.py','docs','generate','--no-compile','--static'],env)
    dest=ROOT/'dbt/docs';dest.mkdir(exist_ok=True)
    for name in ['static_index.html','index.html','manifest.json','catalog.json','run_results.json']:
        src=ROOT/'dbt/target'/name
        if src.exists():shutil.copy2(src,dest/name)
if not a.skip_notebook:
    run('notebook-create',['scripts/create_notebook.py']);run('notebook-execute',['scripts/execute_notebook.py'])
(ROOT/'evidence/reproduction.json').write_text(json.dumps({'passed':True,'steps':steps},indent=2)+'\n')
print('Reproduction passed.')
