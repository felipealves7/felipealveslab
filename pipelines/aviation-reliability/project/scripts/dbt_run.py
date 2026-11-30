import os,subprocess,sys
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
env=os.environ.copy()
if 'AVIATION_DB' not in env:raise SystemExit('Set AVIATION_DB to a local temporary DB path, or use scripts/reproduce.py.')
env['AVIATION_DATA_DIR']=env.get('AVIATION_DATA_DIR',str(ROOT/'data/selected'))
env['DBT_SEND_ANONYMOUS_USAGE_STATS']='false'
cmd=[str(Path(sys.executable).with_name('dbt')),*sys.argv[1:],'--project-dir',str(ROOT/'dbt'),'--profiles-dir',str(ROOT/'dbt')]
raise SystemExit(subprocess.run(cmd,cwd=ROOT,env=env).returncode)
