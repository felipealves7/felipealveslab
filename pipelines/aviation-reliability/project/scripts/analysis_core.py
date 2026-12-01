"""Canonical analysis used by notebook, reports and tests."""
import numpy as np
import pandas as pd
COUNTS=['scheduled','cancelled','diverted','observed_arrivals','on_time','delayed','unclassified','arrival_delay_sum','positive_delay_sum']
def metrics(f):
    x=f[COUNTS].sum();n=float(x.scheduled);a=float(x.observed_arrivals)
    return {**x.to_dict(),'arrival_otp':float(x.on_time/a) if a else np.nan,
      'scheduled_on_time_success':float(x.on_time/n) if n else np.nan,
      'cancellation_rate':float(x.cancelled/n) if n else np.nan,
      'diversion_rate':float(x.diverted/n) if n else np.nan,
      'mean_signed_delay':float(x.arrival_delay_sum/a) if a else np.nan,
      'mean_positive_delay':float(x.positive_delay_sum/a) if a else np.nan}
def fixed_mix(route,minimum=20):
    x=route[route.month.le(8)]
    keys=['month','origin_id','destination_id','carrier','departure_band']
    x=x.groupby(['year']+keys,as_index=False)[COUNTS].sum()
    a=x[x.year.eq(2025)].drop(columns='year');b=x[x.year.eq(2026)].drop(columns='year')
    c=a.merge(b,on=keys,suffixes=('_25','_26'),validate='one_to_one')
    c=c[(c.observed_arrivals_25>=minimum)&(c.observed_arrivals_26>=minimum)].copy()
    w=(c.observed_arrivals_25+c.observed_arrivals_26).astype(float);w/=w.sum()
    rates={};coverage={};unadjusted={}
    for y,s in [(2025,'25'),(2026,'26')]:
        rates[y]=float((w*c['on_time_'+s]/c['observed_arrivals_'+s]).sum())
        coverage[y]=float(c['observed_arrivals_'+s].sum()/x.loc[x.year.eq(y),'observed_arrivals'].sum())
        unadjusted[y]=float(c['on_time_'+s].sum()/c['observed_arrivals_'+s].sum())
    return {'strata':len(c),'minimum_observed_each_year':minimum,'standardized_2025':rates[2025],
      'standardized_2026':rates[2026],'difference_pp':100*(rates[2026]-rates[2025]),
      'coverage_2025':coverage[2025],'coverage_2026':coverage[2026],
      'common_unadjusted_2025':unadjusted[2025],'common_unadjusted_2026':unadjusted[2026],
      'common_unadjusted_difference_pp':100*(unadjusted[2026]-unadjusted[2025])}
def block_bootstrap(daily,reps=2000,block=7,seed=20261029):
    """Model-based repeat-period variability, not uncertainty about census totals."""
    rng=np.random.default_rng(seed);samples={}
    for y in [2025,2026]:
        d=daily[daily.year.eq(y)&daily.month.le(8)].sort_values('flight_date')
        n=len(d);starts=rng.integers(0,n,size=(reps,int(np.ceil(n/block))))
        idx=((starts[...,None]+np.arange(block))%n).reshape(reps,-1)[:,:n]
        samples[y]=d.on_time.to_numpy()[idx].sum(axis=1)/d.observed_arrivals.to_numpy()[idx].sum(axis=1)
    delta=100*(samples[2026]-samples[2025]);lo,hi=np.quantile(delta,[.025,.975])
    return {'repetitions':reps,'block_days':block,'seed':seed,'low_pp':float(lo),'high_pp':float(hi)}
def airport_persistence(airport_month,month):
    a=airport_month[airport_month.month.le(8)].copy()
    rates=month[['source_period','on_time','observed_arrivals']].copy()
    rates['network_otp']=rates.on_time/rates.observed_arrivals
    a=a.merge(rates[['source_period','network_otp']],on='source_period',validate='many_to_one')
    a['below_network']=a.on_time/a.observed_arrivals<a.network_otp
    a['monthly_eligible']=a.observed_arrivals.ge(500)
    x=a.groupby(['year','origin_id','origin','origin_city']).agg(
      scheduled=('scheduled','sum'),observed_arrivals=('observed_arrivals','sum'),on_time=('on_time','sum'),
      cancelled=('cancelled','sum'),months=('month','nunique'),below_network_months=('below_network','sum'),
      eligible_months=('monthly_eligible','sum')).reset_index()
    x=x[(x.months==8)&(x.eligible_months==8)&x.scheduled.ge(10000)].copy()
    x['arrival_otp']=x.on_time/x.observed_arrivals;x['cancellation_rate']=x.cancelled/x.scheduled
    return x
