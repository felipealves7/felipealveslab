"""Portable checkpoint; excludes virtualenv, caches, raw ZIPs and derived DB."""
import hashlib,json,zipfile
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT.parents[2]/'aviation-reliability-v1.zip'
skip={'__pycache__','target','logs','.git','failed-derived'}
files=[p for p in ROOT.rglob('*') if p.is_file() and not (set(p.relative_to(ROOT).parts)&skip)
       and p.relative_to(ROOT).parts[:2] != ('data','raw')
       and p.name != 'upload-data.json' and p.suffix not in ['.duckdb','.wal','.pyc']]
with zipfile.ZipFile(OUT,'w',zipfile.ZIP_DEFLATED,compresslevel=6) as z:
    for p in sorted(files):z.write(p,Path('projects/aviation-reliability')/p.relative_to(ROOT))
with OUT.open('rb') as f:digest=hashlib.file_digest(f,'sha256').hexdigest()
with zipfile.ZipFile(OUT) as z:assert z.testzip() is None
print(json.dumps({'path':str(OUT),'bytes':OUT.stat().st_size,'files':len(files),'sha256':digest}))
