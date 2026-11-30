"""Create a self-contained Python notebook from the tested metric module."""
from pathlib import Path
import hashlib,nbformat
ROOT=Path(__file__).resolve().parents[1];cells=[]
def md(s):cells.append(nbformat.v4.new_markdown_cell(s.strip()))
def code(s):cells.append(nbformat.v4.new_code_cell(s.strip()))
md("""
# Aviation Operations Intelligence
## Flight reliability: what an average delay hides
**Felipe Alves · aviation-reliability-v1 · January 2025–August 2026**

A network-planning or operations team needs to distinguish modest delays,
severe disruption and flights that never complete as scheduled.
This notebook and the Tableau data use the same tested dbt analytical foundation.

Questions:
1. Which departure origins show repeated weaker arrival reliability?
2. How do seasonality and traffic mix affect comparisons?
3. Does a measured change exceed plausible repeat-period variability?

Local execution is recorded in evidence/notebook-execution.json.
Native Kaggle execution and release status are recorded separately in manifest.json.
""")
md("""
### Data and reuse

[BTS Reporting Carrier On-Time Performance](https://www.transtats.bts.gov/Fields.asp?gnoyr_VQ=FGJ);
[official monthly archives](https://transtats.bts.gov/PREZIP/).
Retrieved **30 October 2026**. August 2026 was the latest available reporting
month when checked. Exact URLs, timestamps, ZIP integrity and SHA256 values
are preserved for all 20 monthly archives.

Reuse basis: public federal flight records. The [BTS flight catalog](https://catalog.data.gov/dataset/bts-flight-data)
identifies public access and points to [government works guidance](https://www.usa.gov/government-copyright).
No dataset-specific Creative Commons licence accompanied the ZIP files. This
project does not claim CC0. Attribution is retained; no agency endorsement or
logo is used. See data-sources.md for the metadata limitations.

These are reported US domestic flight segments, not all world flights or all
passenger journeys. No confidential employer information is used.
""")
code("""
import json,hashlib
from pathlib import Path
import numpy as np,pandas as pd,duckdb,matplotlib.pyplot as plt
from IPython.display import display,Markdown
candidates=[Path.cwd(),Path.cwd().parent]
if Path('/kaggle/input').exists():
    candidates += [p.parent.parent for p in Path('/kaggle/input').rglob('source-manifest.json')]
roots=sorted(set(p.resolve() for p in candidates if (p/'data/selected').is_dir() and (p/'data/curated').is_dir()))
assert len(roots)==1, f'Attach exactly one aviation foundation package; found {len(roots)}'
ROOT=roots[0]
OUTPUT=Path('/kaggle/working') if Path('/kaggle/working').exists() else ROOT/'screenshots'
OUTPUT.mkdir(exist_ok=True)
plt.rcParams.update({'figure.facecolor':'#f0eee8','axes.facecolor':'#f8f6f0',
 'text.color':'#1a1a17','axes.labelcolor':'#1a1a17','xtick.color':'#31312c','ytick.color':'#31312c',
 'font.family':'DejaVu Sans','font.size':11,'axes.spines.top':False,'axes.spines.right':False})
selected=json.loads((ROOT/'evidence/selected-manifest.json').read_text())
for item in selected:
    with (ROOT/item['path']).open('rb') as f:
        assert hashlib.file_digest(f,'sha256').hexdigest()==item['sha256']
display(pd.DataFrame(selected)[['period','rows','min_date','max_date']])
print('Selected-data checksums verified:',len(selected))
print('DuckDB',duckdb.__version__,'pandas',pd.__version__,'NumPy',np.__version__)
""")
md("""
### Preparation and audit

The ingestion reads original CSVs in chunks, preserves selected source fields and
original row numbers, and retains numerical missing values. There is no row
sampling, deduplication or outcome imputation. dbt types the source fields, creates
flight facts and builds additive monthly, airport, route and daily marts.

**A failure found during validation:** airport ID 14027 appears under both PBI
and DJT codes. Comparisons use stable BTS airport IDs; display labels preserve
both codes. Scheduled local time 2400 belongs to the midnight band. We do not
convert local schedule fields into UTC timestamps.
""")
code("""
con=duckdb.connect()
con.read_parquet(str(ROOT/'data/selected/*.parquet')).create_view('raw')
audit=con.execute('''select count(*) as rows,min(FlightDate) as first_date,max(FlightDate) as last_date,
sum(case when ArrDelay is null then 1 else 0 end) as missing_delay,
sum(case when Cancelled=0 and Diverted=0 and ArrDelay is null then 1 else 0 end) as unclassified
from raw''').df()
display(audit)
display(con.execute('select FlightDate,Reporting_Airline,Origin,Dest,ArrDelay,Cancelled,Diverted from raw limit 5').df())
month=pd.read_parquet(ROOT/'data/curated/mart_month.parquet')
route=pd.read_parquet(ROOT/'data/curated/mart_route_month.parquet')
airport_month=pd.read_parquet(ROOT/'data/curated/mart_airport_month.parquet')
daily=pd.read_parquet(ROOT/'data/curated/mart_network_day.parquet')
assert int(audit.rows.iloc[0])==int(month.scheduled.sum())
""")
md("""
### Metric contract

Sum additive counts **before dividing**, including after dashboard filters.

| Metric | Numerator | Denominator |
|---|---|---|
| Arrival OTP | Observed arrivals less than 15 minutes late | Non-cancelled/non-diverted flights with observed arrival delay |
| Scheduled on-time success | Same on-time numerator | All reported scheduled flights |
| Cancellation rate | Cancelled flights | All reported scheduled flights |
| Diversion rate | Diverted flights | All reported scheduled flights |
| Mean signed delay | Signed minutes, including negative early arrivals | Observed arrivals |
| Mean positive delay | Sum of max(arrival delay, 0) | Observed arrivals |

Exactly 15 minutes is delayed. Missing is never on time. Zero denominators yield
missing results. Arrival OTP is explicitly conditional on observed completion.
""")
module=(ROOT/'scripts/analysis_core.py').read_text()
md('Analysis code generated directly from the tested module. SHA256: '+hashlib.sha256(module.encode()).hexdigest())
code(module)
code("""
raw_ref=pd.DataFrame(json.loads((ROOT/'evidence/independent-raw-totals.json').read_text())).rename(columns={'period':'source_period'})
r=month.merge(raw_ref,on='source_period',suffixes=('_sql','_csv'),validate='one_to_one')
for c in COUNTS:
    np.testing.assert_allclose(r[c+'_sql'],r[c+'_csv'],rtol=0,atol=1e-6)
assert len(r)==20
print('PASS: 9 additive measures × 20 months agree with independent original-CSV totals.')
period_metrics=pd.DataFrame({
 '2025 full year':metrics(month[month.year.eq(2025)]),
 '2025 Jan-Aug':metrics(month[month.year.eq(2025)&month.month.le(8)]),
 '2026 Jan-Aug':metrics(month[month.year.eq(2026)&month.month.le(8)])}).T
display(period_metrics[['scheduled','cancelled','arrival_otp','scheduled_on_time_success',
 'cancellation_rate','mean_signed_delay','mean_positive_delay']])
""")
md("""
### Monthly patterns and distribution

The complete 2025 cycle describes seasonality in one observed year. It cannot
establish a stable long-run seasonal effect. Compare Jan–Aug with Jan–Aug
for year-to-year conclusions.
""")
code("""
m=month.sort_values('source_period').copy();m['date']=pd.to_datetime(m.source_period+'-01')
fig,axes=plt.subplots(2,1,figsize=(12,7.5),sharex=True,gridspec_kw={'height_ratios':[2,1]})
axes[0].plot(m.date,100*m.on_time/m.observed_arrivals,color='#4f5744',marker='o',label='Arrival OTP — observed arrivals')
axes[0].plot(m.date,100*m.on_time/m.scheduled,color='#a06a43',marker='s',label='Scheduled on-time success')
axes[0].set_ylabel('Percent');axes[0].legend(frameon=False,loc='lower left')
axes[0].set_title('Flight reliability | Two denominators, two questions',loc='left',pad=16)
axes[1].bar(m.date,100*m.cancelled/m.scheduled,width=20,color='#a06a43')
axes[1].set_ylabel('Cancelled (%)');axes[1].set_xlabel('Reported month')
for ax in axes:
    ax.grid(axis='y',alpha=.2);ax.axvline(pd.Timestamp('2026-01-01'),ls=':',color='#31312c',alpha=.5)
fig.text(.08,.01,'BTS reporting carriers • Jan 2025–Aug 2026 • Unadjusted flight-weighted rates',fontsize=9)
fig.tight_layout(rect=(0,.04,1,1));fig.savefig(OUTPUT/'monthly-reliability.png',dpi=160);plt.show()
hist=con.execute('''select case when ArrDelay < -30 then -60 when ArrDelay>=180 then 180
else floor(ArrDelay/15)*15 end as bin_start,count(*) as flights from raw
where Cancelled=0 and Diverted=0 and ArrDelay is not null group by 1 order by 1''').df()
quantiles=con.execute('''select quantile_cont(ArrDelay,[.5,.9,.95,.99]) from raw
where Cancelled=0 and Diverted=0 and ArrDelay is not null''').fetchone()[0]
fig,ax=plt.subplots(figsize=(12,4.5))
ax.bar(range(len(hist)),hist.flights/1e6,color=['#69715a' if x<15 else '#a06a43' for x in hist.bin_start])
labels=['<-30' if x==-60 else '180+' if x==180 else f'{int(x)} to {int(x+14)}' for x in hist.bin_start]
ax.set_xticks(range(len(hist)),labels,rotation=40,ha='right');ax.set_ylabel('Flights (millions)')
ax.set_title('Early arrivals and a long late tail',loc='left',pad=16)
ax.set_xlabel('Signed arrival-delay minutes; tail bins grouped, not truncated')
fig.tight_layout();fig.savefig(OUTPUT/'delay-distribution.png',dpi=160);plt.show()
display(pd.Series(quantiles,index=['Median','P90','P95','P99'],name='Arrival-delay minutes'))
""")
md("""
### Repeated airport patterns

Airport means **departure origin**, followed by the flight's arrival outcome at its
destination. Eligibility requires at least 10,000 scheduled flights in Jan–Aug,
all eight months, and at least 500 observed arrivals each month. These analytical
choices were made after initial inspection; they are not preregistered or
business-approved service levels.

“Below network” compares the airport with the reported network in the same month.
This is an exploratory ranking, not a significance test or causal airport score.
Volume thresholds limit sparse-data instability, not weather or traffic-mix confounding.
""")
code("""
persistence=airport_persistence(airport_month,month)
p26=persistence[persistence.year.eq(2026)].sort_values('arrival_otp').head(12)
display(p26[['origin','origin_city','scheduled','arrival_otp','cancellation_rate','below_network_months']])
both=persistence.pivot(index=['origin_id','origin'],columns='year',values='below_network_months').dropna()
display(both[(both[2025]>=6)&(both[2026]>=6)].sort_values(2026,ascending=False))
fig,ax=plt.subplots(figsize=(11,6.5));plot=p26.sort_values('arrival_otp',ascending=False)
bars=ax.barh(plot.origin,100*plot.arrival_otp,color='#69715a')
ax.set_xlim(0,100);ax.set_xlabel('Arrival OTP (%) — observed arrivals')
ax.set_title('Origins with lower arrival reliability | Jan–Aug 2026',loc='left',pad=16)
for bar,n in zip(bars,plot.scheduled):
    ax.text(bar.get_width()+1,bar.get_y()+bar.get_height()/2,f'{n:,} scheduled',va='center',fontsize=9)
ax.grid(axis='x',alpha=.2);fig.tight_layout();fig.savefig(OUTPUT/'airport-reliability.png',dpi=160);plt.show()
""")
md("""
### Standardise the traffic mix

Direct standardisation fixes pooled two-year weights for common **origin ID ×
destination ID × reporting carrier × departure band × calendar month** strata.
Each retained stratum has at least 20 observed arrivals in both years.

Compare adjusted and unadjusted rates on the **same common support**. Comparing a
restricted adjusted estimate directly with the whole network mixes selection
and reweighting effects. Report coverage and test 5/20/50 minimum cell sizes.
This adjusts composition, not all confounding.
""")
code("""
standardized=fixed_mix(route)
display(pd.Series(standardized,name='Common-support comparison'))
display(pd.DataFrame([fixed_mix(route,n) for n in [5,20,50]]).set_index('minimum_observed_each_year'))
""")
md("""
### Observed change versus repeat-period variability

The selected reports are a census: their recorded difference needs no confidence
interval. To investigate variability across similar operational periods,
resample **whole daily records in circular seven-day blocks**, separately by year;
2,000 replicates and a fixed seed. This retains within-day correlation and some
serial dependence.

The model-based interval assumes the observed daily process is a useful surrogate.
Blocks can cross month boundaries; this is neither a causal estimate nor a
forecast. Three- and fourteen-day sensitivity checks expose block dependence.
±1 percentage point is an interpretive reference chosen during analysis,
not an industry benchmark or a preregistered decision rule.
""")
code("""
observed_pp=100*(period_metrics.loc['2026 Jan-Aug','arrival_otp']-period_metrics.loc['2025 Jan-Aug','arrival_otp'])
uncertainty=block_bootstrap(daily)
display(pd.DataFrame([block_bootstrap(daily,block=b) for b in [3,7,14]]).set_index('block_days'))
fig,ax=plt.subplots(figsize=(11,3.5))
ax.axvline(0,color='#31312c',lw=1);ax.axvspan(-1,1,color='#69715a',alpha=.12,label='±1 pp interpretive reference')
ax.errorbar(observed_pp,0,xerr=[[observed_pp-uncertainty['low_pp']],[uncertainty['high_pp']-observed_pp]],
 fmt='o',color='#4f5744',capsize=7,markersize=9)
ax.set_yticks([0],['2026 minus 2025']);ax.set_xlabel('Arrival OTP difference (percentage points)')
ax.set_title('Observed decline; repeat-period interval spans zero',loc='left',pad=16)
ax.legend(frameon=False,loc='upper right');fig.tight_layout()
fig.savefig(OUTPUT/'change-uncertainty.png',dpi=160);plt.show()
""")
md('### Findings')
code("""
a=period_metrics.loc['2025 Jan-Aug'];b=period_metrics.loc['2026 Jan-Aug']
display(Markdown(f'''
* Mean signed arrival delay: **{a.mean_signed_delay:.3f} → {b.mean_signed_delay:.3f} minutes**.
* Arrival OTP: **{100*a.arrival_otp:.3f}% → {100*b.arrival_otp:.3f}%**.
* Scheduled on-time success: **{100*a.scheduled_on_time_success:.3f}% → {100*b.scheduled_on_time_success:.3f}%**.
* Cancellation rate: **{100*a.cancellation_rate:.3f}% → {100*b.cancellation_rate:.3f}%**.
* Fixed-mix OTP change: **{standardized['difference_pp']:.3f} pp** on
  **{100*standardized['coverage_2025']:.2f}% / {100*standardized['coverage_2026']:.2f}%** coverage.
* Seven-day block interval for raw OTP change: **{uncertainty['low_pp']:.3f} to {uncertainty['high_pp']:.3f} pp**.

An average-delay headline would hide worsening cancellations and scheduled
on-time success. The observed OTP decline is real in these reports; the
repeat-period interval spans zero, so this design does not establish a
persistent underlying decline.
'''))
con.close()
""")
md("""
### Limits and reproducibility

Reporting carriers/domestic segments only; no passenger or connection weighting;
no weather/capacity controls or causal attribution; one complete seasonal cycle;
possible source revisions; common-support exclusions; exploratory rankings.
One non-cancelled/non-diverted 2025 flight lacks arrival delay and stays unclassified.

The source package contains raw-CSV reconciliation, dbt contracts and tests,
manually specified edge cases, and incremental update/delete/insert/idempotency
checks. The initial airport-code assumption and initial replacement hook failed
tests and were corrected. See failures-and-resolutions.md.

Run the foundation with: python scripts/reproduce.py
Download original archives too with: python scripts/reproduce.py --download
No paid services, website changes, schedules or deployments are part of this build.
""")
nb=nbformat.v4.new_notebook(cells=cells,metadata={'kernelspec':{'display_name':'Python 3','language':'python','name':'python3'},
 'language_info':{'name':'python','version':'3.12'}})
nbformat.write(nb,ROOT/'kaggle/aviation-reliability.ipynb')
print('Created',len(cells),'cells.')
