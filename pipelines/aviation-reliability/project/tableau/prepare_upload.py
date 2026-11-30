"""Roll tested additive route marts to route/month for Tableau web upload.

All flights remain represented. Carrier and departure-band exploration stays in
the analytical foundation; this compact dashboard source aggregates those axes.
"""
import csv, hashlib, json
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
source = ROOT / 'data/curated/mart_route_month.csv'
measures = ['scheduled','cancelled','diverted','observed_arrivals','on_time',
            'delayed','unclassified','arrival_delay_sum','positive_delay_sum']
airports = {}
with (ROOT/'data/curated/dim_airports.csv').open() as f:
    for r in csv.DictReader(f):
        assert r['airport_id'] not in airports
        airports[r['airport_id']] = r['airport']
groups = defaultdict(lambda:[0]*len(measures))
totals = defaultdict(lambda:[0]*len(measures))
source_rows = 0
with source.open() as f:
    for r in csv.DictReader(f):
        key=(r['source_period'],r['origin_id'],r['destination_id'])
        values=[]
        for name in measures:
            value=float(r[name]); assert value.is_integer()
            values.append(int(value))
        for i,v in enumerate(values):
            groups[key][i]+=v; totals[key[0]][i]+=v
        source_rows+=1
headers=['Flight Month','Year','Month Number','Origin ID','Origin','Destination ID',
         'Destination','Scheduled','Cancelled','Diverted','Observed Arrivals',
         'On Time','Delayed','Unclassified','Arrival Delay Sum','Positive Delay Sum']
rows=[]
reconciled=defaultdict(lambda:[0]*len(measures))
for (period,origin,dest),values in sorted(groups.items()):
    assert origin in airports and dest in airports
    y,m=map(int,period.split('-'))
    # IDs remain typed text identifiers; conformed codes are labels, not keys.
    rows.append([period+'-01',y,m,origin,airports[origin],dest,airports[dest],*values])
    for i,v in enumerate(values):reconciled[period][i]+=v
assert dict(reconciled)==dict(totals)
payload={'headers':headers,'rows':rows,'monthly_totals':dict(totals),'measures':measures,
 'source_sha256':hashlib.sha256(source.read_bytes()).hexdigest(),
 'source_rows':source_rows,'route_month_rows':len(rows),
 'grain':['Flight Month','Origin ID','Destination ID'],
 'scope':'All source flights; sums over carrier and departure band. No sampling.',
 'labels':'Conformed airport codes use dim_airports; historical codes can differ.',
 'source_url':'https://transtats.bts.gov/ONTIME/', 'retrieval_date':'2026-10-30'}
out=ROOT/'tableau/upload-data.json'
out.write_text(json.dumps(payload,separators=(',',':')))
csv_out=ROOT/'tableau/aviation-reliability-route-month.csv'
with csv_out.open('w',newline='') as f:
    w=csv.writer(f); w.writerow(headers); w.writerows(rows)
print(json.dumps({'path':str(out),'source_rows':source_rows,'route_month_rows':len(rows),
 'csv_path':str(csv_out),'csv_bytes':csv_out.stat().st_size,
 'monthly_measure_comparisons':len(totals)*len(measures),'passed':True}))
