-- change: the % change from the mean of the base periods to the mean of the compared periods; with a
-- second series, the same change for it over the same periods and the gap between the two changes, in
-- percentage points. Setup D's compute(function="change") in pipelines/ask-benchmark/tools.py, over
-- governed rows. {rows} is the build's view.
-- ?1 grain, ?2 metric, ?3 dimension, ?4 label: the series.
-- ?5, ?6: first and last day of the base periods. ?7, ?8: first and last day of the compared periods.
-- ?9 metric, ?10 dimension, ?11 label: the second series, or NULL for none.
-- The counts let the caller refuse what tools.py refuses: periods of unequal length, or a second
-- series without a value for every period used.
WITH a AS (
  SELECT period_start, value
  FROM {rows}
  WHERE grain = ?1 AND metric = ?2 AND dimension = ?3 AND label = ?4 AND hour = ''
), b AS (
  SELECT period_start, value
  FROM {rows}
  WHERE grain = ?1 AND metric = ?9 AND dimension = ?10 AND label = ?11 AND hour = ''
), picked AS (
  SELECT a.value AS va, b.value AS vb,
         CASE WHEN a.period_start BETWEEN ?5 AND ?6 THEN 'base' ELSE 'compared' END AS side
  FROM a LEFT JOIN b ON b.period_start = a.period_start
  WHERE a.period_start BETWEEN ?5 AND ?6 OR a.period_start BETWEEN ?7 AND ?8
), stats AS (
  SELECT
    COALESCE(SUM(side = 'base'), 0) AS rows_base,
    COALESCE(SUM(side = 'compared'), 0) AS rows_compared,
    COALESCE(SUM(side = 'base' AND vb IS NOT NULL), 0) AS other_rows_base,
    COALESCE(SUM(side = 'compared' AND vb IS NOT NULL), 0) AS other_rows_compared,
    AVG(CASE WHEN side = 'base' THEN va END) AS from_mean,
    AVG(CASE WHEN side = 'compared' THEN va END) AS to_mean,
    AVG(CASE WHEN side = 'base' THEN vb END) AS other_from_mean,
    AVG(CASE WHEN side = 'compared' THEN vb END) AS other_to_mean
  FROM picked
), changes AS (
  SELECT stats.*,
    CASE WHEN from_mean = 0 THEN NULL ELSE (to_mean / from_mean - 1) * 100 END AS change_pct,
    CASE WHEN other_from_mean = 0 THEN NULL ELSE (other_to_mean / other_from_mean - 1) * 100 END AS other_change_pct
  FROM stats
)
SELECT changes.*, change_pct - other_change_pct AS gap_pp
FROM changes
