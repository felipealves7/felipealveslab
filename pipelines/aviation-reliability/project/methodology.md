# Methodology and metric contract

One row means one BTS-reported scheduled flight segment. Ingestion preserves
all rows and original CSV row numbers, with no sampling, deduplication or
missing-outcome imputation.

## Metrics

| Measure | Numerator | Denominator |
|---|---|---|
| Arrival OTP | Observed arrivals with signed arrival delay <15 minutes | Non-cancelled/non-diverted flights with observed arrival delay |
| Scheduled on-time success | Same on-time count | All reported schedules |
| Cancellation rate | Cancelled flights | All reported schedules |
| Diversion rate | Diverted flights | All reported schedules |
| Mean signed arrival delay | Sum of signed arrival-delay minutes | Observed arrivals |
| Mean positive arrival delay | Sum of max(arrival delay,0) | Observed arrivals |

Exactly 15 minutes is delayed. Early arrivals qualify as on time. Zero
denominators yield missing, not zero. An unclassified row is neither cancelled
nor diverted but has no arrival delay; it remains in scheduled denominators.
All ratios are calculated after aggregation and filtering. Never average rates.

Airport means departure origin followed by arrival outcome at the destination.
It is not a measurement of delay caused by the origin airport.

## Identity and transformations

Raw Parquet → raw_flights view → stg_flights view → fct_flights incremental table
→ monthly/airport/route/daily marts. dim_airports conforms both flight endpoints.
Source identity is source period plus original row number; an independent
natural-key test checks date, DOT carrier, flight number, both airport IDs and
scheduled departure.

BTS airport ID 14027 has both PBI and DJT codes in this extract. We group and
compare by stable BTS IDs. Display labels preserve code history; reported codes
are retained in the fact table. No explanation of the code change is inferred.
Local scheduled departure 2400 is assigned to the midnight band. There is no
UTC conversion or inference of flight chronology from clock time alone.

## Incremental replacement

An incremental run requires explicit reload_periods. Its deferred pre-hook
deletes each selected month before appending the complete current source month.
That handles corrected rows, deleted rows and insertions. Append-only processing
would be wrong for upstream revisions. Missing partition arguments fail.

The isolated integration test changes a delay, deletes one row, inserts another,
reruns the replacement and compares its result with a full rebuild. Its deliberate
fixture modifications never enter the research dataset.

## Statistical investigation

1. Descriptive monthly patterns for the full 2025 cycle and available 2026 months.
2. Matched January–August comparisons for year-to-year outcomes.
3. Origin rankings require >=10,000 reported schedules, all eight months, and
   >=500 observed arrivals in every month. Count months below the same-month network.
4. Direct standardisation across common origin-ID × destination-ID × carrier ×
   departure-band × month cells, each with >=20 observed arrivals in both years.
   Fix weights to pooled two-year observed-arrival shares. Report coverage and
   unadjusted rates on that same support; test thresholds 5 and 50 as sensitivity.
5. Circular moving-block bootstrap of complete daily network records, separately
   by year: 2,000 replicates, seven-day blocks, seed 20261029; inspect 3/14-day blocks.

The data are a census of the selected reports. The exact observed difference
needs no confidence interval. The bootstrap instead models repeat-period
variability under assumptions about the daily process. Blocks cross month
boundaries and circularly wrap the selected period. These are limitations,
not an identification strategy for causality or a forecast.

Thresholds and the ±1 percentage-point interpretive reference were chosen
during analysis after initial inspection. They are not preregistered, official
benchmarks, approved SLAs or claims of business materiality. Rankings are exploratory;
we make no multiplicity-adjusted significance claims for airport comparisons.

## Validation

Independent pandas calculations read original CSVs and reconcile nine additive
measures with dbt by month. SQL tests cover missing values, flags, period/calendar
coverage, unique identities, endpoint relationships, status partitions and
mart reconciliation. Marts have enforced type contracts, nonnull constraints
and nonnegative constraints where appropriate. Python fixtures use manually
specified expectations and execute the real compiled SQL at edge cases.

Actual outcomes are in evidence/. Notebook and native-platform execution status
are tracked separately; local code execution is never labelled a Kaggle run.
