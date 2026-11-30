# Limits and known failure cases

- Reported US domestic segments only; no claim of all-flight coverage.
- Flight-weighted outcomes, not passenger-weighted experience or connection risk.
- Observational associations; no causal ranking of airports or carriers.
- One complete seasonal cycle; repeatable long-term seasonality is unestablished.
- Reporting errors, extreme delays and later upstream revisions may exist.
- One non-cancelled/non-diverted 2025 flight lacks arrival delay and stays unclassified.
- Signed averages allow early arrivals to offset late flights. Positive delay
  and schedule-based success show different aspects of disruption.
- Common-support analysis omits unmatched and sparse cells; its coverage is
  reported, and it must not be generalized silently to the entire network.
- The bootstrap assumes the observed daily process represents similar periods.
  It is not a causal estimate, exact test, forecast, or uncertainty about census totals.
- Volume eligibility and practical references were analytical choices after inspection.
- Source period plus row identity changes on file revisions; replace the month.
- Historical codes can change. Stable BTS IDs are used; current labels are not
  proof of historical naming correctness.
- The Kaggle notebook ran natively on 30 October 2026. It was made public, with
  this dataset, on 1 November 2026.
- No recurring refresh is configured. There is no paid hosting or model API service.

- The Tableau dashboard rolls up carrier and departure-time bands; those dimensions cannot be explored there. It keeps every flight in the aggregates.
- The Tableau dashboard was republished on 1 November 2026. A signed-out check that day matched its figures in five filter states; its click interactions and phone layout were not re-tested.
