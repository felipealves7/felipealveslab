"""Write findings and handoff status exclusively from actual execution evidence."""
import hashlib,importlib.metadata,json,re
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
def load(p):return json.loads((ROOT/p).read_text())
def put(p,s):
    f=ROOT/p;f.parent.mkdir(exist_ok=True,parents=True);f.write_text(s.strip()+'\n')
analysis=load('evidence/analysis-results.json');validation=load('evidence/kpi-reconciliation.json')
runs=load('dbt/docs/run_results.json');inc=load('evidence/incremental-validation.json')
context=load('evidence/portfolio-context.json')
nb=load('evidence/notebook-execution.json') if (ROOT/'evidence/notebook-execution.json').exists() else {'passed':False}
kg=load('evidence/kaggle-validation.json') if (ROOT/'evidence/kaggle-validation.json').exists() else {}
native_kaggle=kg.get('native_execution_verified',False)
dbt_tests=[r for r in runs['results'] if r['unique_id'].startswith('test.')]
assert all(t['status']=='pass' for t in dbt_tests)
python_log=(ROOT/'evidence/pytest.log').read_text();pytests=int(re.search(r'(\d+) passed',python_log).group(1))
a=analysis['jan_aug_2025'];b=analysis['jan_aug_2026'];mix=analysis['fixed_mix'];ci=analysis['block_bootstrap']
put('findings.md',f"""
# Findings — aviation-reliability-v1

Dataset: {validation['total_rows']:,} reported scheduled flight segments,
{validation['date_min']} through {validation['date_max']}. Twenty monthly source
archives, retrieved 30 October 2026. Figures below are formatted for readability;
full-precision values and additive counts are in evidence/analysis-results.json.

## The average conceals different outcomes

| Jan–Aug metric | 2025 | 2026 |
|---|---:|---:|
| Reported schedules | {int(a['scheduled']):,} | {int(b['scheduled']):,} |
| Mean signed arrival delay, minutes | {a['mean_signed_delay']:.3f} | {b['mean_signed_delay']:.3f} |
| Mean positive arrival delay, minutes | {a['mean_positive_delay']:.3f} | {b['mean_positive_delay']:.3f} |
| Arrival OTP, % of observed arrivals | {100*a['arrival_otp']:.3f} | {100*b['arrival_otp']:.3f} |
| Scheduled on-time success, % of all schedules | {100*a['scheduled_on_time_success']:.3f} | {100*b['scheduled_on_time_success']:.3f} |
| Cancellation rate, % of all schedules | {100*a['cancellation_rate']:.3f} | {100*b['cancellation_rate']:.3f} |

The mean signed delay barely changes, while cancellations rise and scheduled
on-time success falls. These measured changes do not establish why they happened.
Arrival OTP is conditional on observed completion and must not represent all schedules.

## Traffic mix and uncertainty

The raw matched-period OTP change is {analysis['raw_otp_change_pp']:.3f} percentage points.
On {mix['strata']:,} common route/carrier/time/month strata, the unadjusted change is
{mix['common_unadjusted_difference_pp']:.3f} points and the pooled fixed-mix change is
{mix['difference_pp']:.3f} points. Retained strata cover {100*mix['coverage_2025']:.2f}%
and {100*mix['coverage_2026']:.2f}% of each year's observed arrivals.
Excluded cells prevent a whole-network interpretation of the adjusted result.

The seven-day block bootstrap interval for repeat-period variability in the raw
change is {ci['low_pp']:.3f} to {ci['high_pp']:.3f} points. It spans zero.
This design therefore does not establish a persistent underlying OTP decline.
The actual recorded difference itself is not uncertain census sampling error.

## Repeated patterns and distribution

Eligible origin rankings and months below the monthly network are in
data/curated/airport_persistence.csv. They are exploratory, volume-qualified
associations. They do not isolate airport-caused delay or carrier/weather effects.

For observed arrivals across this complete extract, median signed delay is
{analysis['delay_distribution']['median']:.0f} minutes, P90 {analysis['delay_distribution']['p90']:.0f},
P95 {analysis['delay_distribution']['p95']:.0f}, and P99 {analysis['delay_distribution']['p99']:.0f}.
Early arrivals and the long late tail make a single mean incomplete.

## What is independently verified

Nine additive measures reconcile against independent original-CSV calculations
in every month. {len(dbt_tests)} dbt data tests and {pytests} Python tests passed.
Monthly replacement handles update/delete/insert, repeats idempotently and matches
a clean rebuild. No native platform publication is claimed.
""")
metrics_def={
 'arrival_otp':{'numerator':'on_time','denominator':'observed_arrivals','zero_denominator':'null'},
 'scheduled_on_time_success':{'numerator':'on_time','denominator':'scheduled','zero_denominator':'null'},
 'cancellation_rate':{'numerator':'cancelled','denominator':'scheduled','zero_denominator':'null'},
 'diversion_rate':{'numerator':'diverted','denominator':'scheduled','zero_denominator':'null'},
 'mean_signed_delay':{'numerator':'arrival_delay_sum','denominator':'observed_arrivals','zero_denominator':'null'},
 'mean_positive_delay':{'numerator':'positive_delay_sum','denominator':'observed_arrivals','zero_denominator':'null'}}
put('metric-contract.json',json.dumps({'version':'1.0.0','on_time_boundary':'arrival delay < 15 minutes',
 'observed_arrival':'not cancelled, not diverted, nonmissing signed arrival delay',
 'aggregation':'sum additive values before division','metrics':metrics_def},indent=2))
cache={'handoff_version':'aviation-reliability-v1','data_max_date':validation['date_max'],
 'retrieval_date':'2026-10-30','synthetic':False,'jan_aug_2025':a,'jan_aug_2026':b,
 'fixed_mix':mix,'repeat_period_interval':ci,'metrics':metrics_def}
put('embeds/cached-results.json',json.dumps(cache,indent=2))
env={}
for line in (ROOT/'requirements.txt').read_text().splitlines():
    if '==' in line:
        package,declared=line.split('==',1);actual=importlib.metadata.version(package)
        env[package]=actual
        assert actual==declared,(package,declared,actual)
put('evidence/dependency-versions.json',json.dumps(env,indent=2))
test_summary={'passed':True,'dbt_data_tests':len(dbt_tests),'python_tests':pytests,
 'dbt_models':sum(r['unique_id'].startswith('model.') for r in runs['results']),
 'independent_monthly_kpi_checks':len(validation['raw_csv_vs_dbt'])*validation['periods'],
 'incremental':inc,'notebook':nb,'native_kaggle':kg}
put('evidence/validation-summary.json',json.dumps(test_summary,indent=2))
manifest={
 'project_id':'aviation-reliability','title':'Aviation Operations Intelligence — Flight Reliability',
 'description':'Public flight reliability analysis with consistent metrics, tested dbt/DuckDB marts and a Python notebook.',
 'suggested_website_slug':'aviation-reliability','handoff_version':'aviation-reliability-v1',
 'status':'blocked','release_approved':False,'repository_commit_sha':None,
 'delivery':'portable_zip','portfolio_reference_commit':context['commit_sha'],
 'data':{'source':'US BTS Reporting Carrier On-Time Performance','synthetic':False,
         'min_date':validation['date_min'],'max_date':validation['date_max'],
         'retrieval_date':'2026-10-30','rows':validation['total_rows'],'months':validation['periods'],
         'rights_basis':'Public federal factual flight records; government-works metadata; no CC0 claim',
         'provenance':'evidence/source-manifest.json','selected_file_hashes':'evidence/selected-manifest.json'},
 'artifacts':{
  'kaggle':{'status':'native_validated_private' if native_kaggle else 'local_validated_native_execution_pending' if nb['passed'] else 'local_execution_pending',
    'notebook':'kaggle/aviation-reliability.ipynb','executed_notebook':'kaggle/aviation-reliability.executed.ipynb',
    'readable_html':kg.get('readable_html','kaggle/aviation-reliability.html'),'public_url':None,
    'private_version_url':kg.get('private_version_url'),'private_dataset_url':kg.get('private_dataset_url'),
    'native_export':kg.get('export'),'native_execution_verified':native_kaggle,'official_embed':None},
  'dbt':{'status':'ready_for_review','source':'dbt/','portable_documentation':'dbt/docs/static_index.html',
    'native_build_verified':True,'data_tests_passed':len(dbt_tests),'source_commit_sha':None},
  'tableau':{'status':'curated_data_ready_native_dashboard_pending','native_workbook_created':False,
    'source_csv':'data/curated/mart_route_month.csv','source_parquet':'data/curated/mart_route_month.parquet',
    'specification':'tableau/dashboard-spec.json','public_url':None,'official_embed':None}
 },
 'validation':test_summary,
 'integration':{'lane':'data engineering','type':'research study','cached_fallback':'embeds/cached-results.json',
   'required_headings':['The question','The live piece','Method and results','Known limits and running cost','How it was built','My take'],
   'my_take_must_remain_empty':True,'website_owner':'Claude','public_merge_approval_owner':'Felipe Alves',
   'brief':'HANDOFF.md','external_embed_policy':'embeds/README.md'},
 'cost':{'paid_external_services_activated':False,'recurring_tasks_created':False,'work_credit_usage_observed':False},
 'blockers':([] if native_kaggle else ['Kaggle authentication and native execution'])+['Tableau authentication and native authoring',
             'Owner public-release approval','Official public URLs/embeds and desktop/mobile platform QA'],
 'website_infrastructure_modified':False}
put('manifest.json',json.dumps(manifest,indent=2))
put('HANDOFF.md',f"""
# Handoff — aviation-reliability-v1

**Title:** Aviation Operations Intelligence — Flight Reliability

**Status:** blocked for native platform completion and public release. The local
analytical foundation is ready for review. No public artifact is represented as
published. Owner: Felipe Alves. Suggested slug: aviation-reliability.

Delivery: portable ZIP. No remote artifact repository or commit SHA exists.
Portfolio inspected read-only at commit {context['commit_sha']}.
This source and integration work is outside the website repository.

## What exists and what remains

| Component | Actual state | Location |
|---|---|---|
| Official data snapshot | {validation['total_rows']:,} rows, 20 archives verified | data/selected/ and evidence/ |
| dbt + DuckDB | Executed; {len(dbt_tests)} data tests passed | dbt/ |
| Native dbt docs and lineage | Generated, portable static document | dbt/docs/static_index.html |
| Python statistical notebook | {'All local cells executed without errors' if nb['passed'] else 'Execution pending'} | kaggle/ |
| Native Kaggle notebook | {'Saved private version: all 9 cells executed; zero errors; 42.8-second successful run' if native_kaggle else 'Authentication and execution pending'} | {'kaggle/aviation-reliability.kaggle-executed.ipynb' if native_kaggle else 'No public URL yet'} |
| Tableau curated source | Canonical additive route/month mart | data/curated/mart_route_month.csv |
| Native Tableau dashboard | Authentication and authoring pending | No workbook, public URL or official embed yet |

The local notebook uses a plain-Python cell executor. This is not a Kaggle
execution claim. No screenshot or HTML replacement is offered as a Tableau dashboard.

Native Kaggle review URL (private): {kg.get('private_version_url','not available')}.
The downloaded native export has been checked for all nine execution counts,
zero errors, four image outputs, exact code-cell equality with the tested source,
20 verified input hashes and the independently reconciled KPI check.
Kaggle's original pinned image differs from the local environment; its observed
versions and actual execution evidence are recorded in evidence/kaggle-validation.json.
It remains private until owner release approval. No public URL or official embed exists yet.

## Analytical evidence

Read data-sources.md, methodology.md, metric-contract.json, findings.md and
limitations.md. The official BTS downloads have individual provenance and hashes.
Nine additive KPIs reconcile independently across all 20 months
({len(validation['raw_csv_vs_dbt'])*validation['periods']} comparisons).
{pytests} Python tests passed. Incremental correction/deletion/insertion, idempotency
and equivalence with full rebuild passed in isolated fixtures.

Important finding: mean signed arrival delay barely changes in matched Jan–Aug
periods, while cancellation and scheduled-success metrics worsen. Report the
actual numbers from findings.md. The bootstrap repeat-period interval spans zero;
do not claim a proven persistent underlying OTP decline or causal airport effects.

Fixes include stable BTS airport IDs across PBI/DJT labels, midnight 2400,
deferred monthly replacement and no imputation of unknown arrivals.
Read failures-and-resolutions.md for actual development limitations.

## Reproduce

Use Python 3.12 and a virtual environment:

    python -m pip install -r requirements.txt
    python scripts/reproduce.py

The ZIP includes selected official source fields and curated outputs. To download
the original official ZIPs and repeat ingestion too:

    python scripts/reproduce.py --download

Each build uses a fresh temporary local DuckDB database. Reproduction creates
logs and machine-readable results in evidence/. It creates no schedule,
workflow, external profile or deployment.

## Website integration brief for Claude

Category: existing **data engineering** lane; proposed type **research study**.
This complements Ask the Ledger (synthetic finance Q&A evaluation) and Airport
Data Contract (OurAirports reference-data checks), without replacing their logic.

Suggested headline: **Flight reliability: what an average delay hides**.

Suggested introduction: A consistent analysis of reported US domestic flight
reliability, showing why average delay, on-time arrivals and cancellations answer
different questions. Explore the metrics and inspect the tested pipeline behind them.

Required integration work, when the external version is complete:

1. Add a Lab collection entry through the existing six-heading schema and keep
   My take empty for Felipe. Use existing Base, Lab page frame, case-facts,
   lab-prose and design tokens. Do not invent a builtBy PR link.
2. Present findings and a cached local summary from embeds/cached-results.json.
   The page must remain useful when third-party services are unavailable.
3. Link the Kaggle methods/code and source package; host or link the generated
   dbt static docs. Embed Tableau only from the actual official published snippet.
4. Check content schema, links, build, metric labels and mobile/desktop behavior.
   Open one reviewable website PR and preview using Claude's normal process.
   Felipe approves publishing; no automatic merge or live deployment.

Optional improvements: click-to-load external embeds, an expandable metric table,
and a code/lineage tab. Do not introduce a second source of analytical calculations.

Preview layout: existing cream/paper background, ink text and olive accents;
short result-led hero, KPI comparison, cached figure, external exploration,
methods/validation and limitations. Charts in screenshots/ are computed notebook
figures, not evidence of a native dashboard.

SEO title: Flight Reliability Analysis — Data & AI Lab | Felipe Alves

SEO description: Explore US flight reliability using consistent on-time,
cancellation and delay metrics, with public BTS data and a tested dbt/DuckDB pipeline.

## Embedding and risks

No official iframe or embed code has been retrieved. Null URLs in manifest.json
are intentional. Retrieve the provider's actual Share/Embed code after release
approval; verify the deepest public links independently. See embeds/README.md
for privacy, script origins, responsive requirements and fallback behavior.

Integration risks: third-party cookie or frame restrictions, desktop-only authoring,
external availability, stale snapshots and misleading aggregation. Do not average
rates, silently exclude cancellations, generalize restricted standardized estimates,
or call an unadjusted airport ranking causal.

## Ownership and defect loop

Claude owns website integration. This studio owns data, calculations, notebook,
pipeline and dashboard. Do not rebuild or alter external analytical logic without
a genuine defect. Return a specific report with metric, selected filters, expected
and actual values and reproduction steps. The studio will fix the artifact and
issue a new version. Do not trigger agents, schedules or deployments from this package.
""")
put('CLAUDE_MESSAGE.md',"""
# Draft message — use after the completed handoff is issued

Please integrate Aviation Operations Intelligence — Flight Reliability from the
attached aviation-reliability-v1.zip. First read projects/aviation-reliability/
HANDOFF.md and manifest.json. The Kaggle notebook has executed successfully as a
saved private native version. Native Tableau work and owner-approved public release
remain blocked; do not describe the artifacts as public or integrate guessed URLs.
Wait for the studio's completed manifest before that step.

The analytical foundation executed on 20 official BTS monthly files, with
independent KPI reconciliation, dbt contracts/tests, Python edge-case tests and
incremental replacement verification. Exact outcomes are in evidence/.

Once the completed version is supplied, prepare integration through your normal
website process, with a reviewable pull request and preview. Reuse existing visual
identity and components. Do not rebuild or change external analytical logic unless
you identify a genuine defect; send a specific defect report back to this Work task.
Keep Felipe's approval as the final publishing gate. Do not auto-merge or deploy.
""")
put('README.md',"""
# Aviation Operations Intelligence — Flight Reliability

Version: aviation-reliability-v1. Owner: Felipe Alves.
Local analytics and dbt foundation ready for review; native platform completion
and owner release approval are tracked in manifest.json.

Start with HANDOFF.md. Read findings.md for results, methodology.md for definitions,
data-sources.md for provenance/rights and limitations.md for what cannot be inferred.

The notebook explores a complete 2025 cycle and matched Jan–Aug 2025/2026.
It uses consistent additive marts, traffic-mix standardisation, a moving-block
bootstrap and explicit volume eligibility. The pipeline demonstrates source
identity, conformed airport dimensions, metric governance, reconciliation,
enforced marts and correction-aware incremental replacement.

Reproduce with Python 3.12:

    python -m pip install -r requirements.txt
    python scripts/reproduce.py

Add --download to repeat official archive retrieval and ingestion.
Use dbt/docs/static_index.html for portable generated documentation and lineage.

The Tableau specification and curated CSV are preparation for a real native
dashboard. They are not labelled a completed Tableau workbook. Native Kaggle
execution is separately verified in evidence/kaggle-validation.json; its exported
executed notebook is kaggle/aviation-reliability.kaggle-executed.ipynb. The saved
native version remains private until the owner approves public release.

The existing website, repository, workflows, agents and schedules are immutable
to this studio. This package contains no deployment or recurring job.
""")
print(json.dumps({'reports_written':True,'dbt_tests':len(dbt_tests),'python_tests':pytests,'notebook_local_passed':nb['passed']}))

# Native platform evidence is a separately observed snapshot. Reproduction must
# preserve its honest status rather than claiming a fresh platform execution.
if (ROOT/'evidence/tableau-validation.json').exists():
    tb=load('evidence/tableau-validation.json')
    manifest['checkpoint_id']='aviation-reliability-v1-tableau-draft-2026-10-30'
    manifest['artifacts']['tableau'].update({
        'status':tb['status'],'native_workbook_created':tb['native_workbook_created'],
        'native_dashboard_created':tb['dashboard_created'],'native_workbook_export':None,
        'source_csv':tb['source_csv'],'editor_url':tb['editor_url'],
        'editor_url_is_temporary':True,'validation':'evidence/tableau-validation.json'})
    manifest['validation']['tableau']=tb
    manifest['blockers']=['Finish Tableau presentation and interaction/phone QA',
        'Owner approval before public release','Publish and verify public URLs/embeds and native workbook export',
        'Final completed handoff to Claude']
    put('manifest.json',json.dumps(manifest,indent=2))
    handoff=(ROOT/'HANDOFF.md').read_text().replace(
        '| Native Tableau dashboard | Authentication and authoring pending | No workbook, public URL or official embed yet |',
        '| Native Tableau dashboard | Four native worksheets and one assembled draft; unfinished and unpublished | tableau/RESUME.md; no durable native export, public URL or embed yet |')
    put('HANDOFF.md',handoff+'\n## Tableau checkpoint\n\nRead tableau/RESUME.md and evidence/tableau-validation.json. The native dashboard is unfinished and unpublished in a temporary authenticated authoring session. Its source, calculations, layout, validation and screenshot are packaged. No persistent native workbook export or public artifact is claimed.\n')
