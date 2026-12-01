import sys
from pathlib import Path
import pandas as pd,numpy as np
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from analysis_core import COUNTS,metrics,fixed_mix,block_bootstrap
def row(**kw):return {**{c:0 for c in COUNTS},**kw}
def test_weighted_ratios():
    m=metrics(pd.DataFrame([row(scheduled=10,observed_arrivals=10,on_time=9),
                            row(scheduled=100,observed_arrivals=100,on_time=10)]))
    assert m['arrival_otp']==19/110 and m['arrival_otp']!=(.9+.1)/2
def test_empty_denominator():
    m=metrics(pd.DataFrame([row(scheduled=2,cancelled=2)]))
    assert np.isnan(m['arrival_otp']) and m['cancellation_rate']==1 and m['scheduled_on_time_success']==0
def test_scheduled_denominator():
    m=metrics(pd.DataFrame([row(scheduled=10,cancelled=2,observed_arrivals=8,on_time=6)]))
    assert m['arrival_otp']==.75 and m['scheduled_on_time_success']==.6
def test_signed_vs_positive():
    m=metrics(pd.DataFrame([row(scheduled=2,observed_arrivals=2,arrival_delay_sum=0,positive_delay_sum=20)]))
    assert m['mean_signed_delay']==0 and m['mean_positive_delay']==10
def test_standardization_unchanged_within_cells():
    rows=[]
    for y in [2025,2026]:
        for dest,n,p in [(1,900 if y==2025 else 100,.9),(2,100 if y==2025 else 900,.5)]:
            rows.append({**row(scheduled=n,observed_arrivals=n,on_time=int(n*p)),'year':y,'month':1,
              'origin_id':10,'destination_id':dest,'carrier':'A','departure_band':'06-11'})
    r=fixed_mix(pd.DataFrame(rows));assert abs(r['difference_pp'])<1e-12
    assert abs(r['standardized_2025']-.7)<1e-12 and r['coverage_2025']==1
def test_block_bootstrap_constant_rates():
    rows=[{'year':y,'month':1,'flight_date':f'{y}-01-{d:02d}','on_time':80,'observed_arrivals':100}
      for y in [2025,2026] for d in range(1,29)]
    r=block_bootstrap(pd.DataFrame(rows),reps=50);assert r['low_pp']==r['high_pp']==0
