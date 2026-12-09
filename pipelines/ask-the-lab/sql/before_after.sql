-- before_after: the mean before a split period and from it on, and the difference; with a control
-- series (a group the change did not reach), the same for it and the difference in differences.
-- Setup D's compute(function="before_after") in pipelines/ask-benchmark/tools.py, over governed rows.
-- {rows} is the build's view.
-- ?1 grain. ?2 metric, ?3 dimension, ?4 label: the series. ?5, ?6: its first and last day.
-- ?7: the first day of the split period, the first of the after periods.
-- ?8 metric, ?9 dimension, ?10 label: the control series, or NULL for none.
-- The counts let the caller refuse what tools.py refuses: a split that is not one of the periods, or
-- one with no period before it, and a control without a value for every period.
WITH s AS (
  SELECT a.period_start, a.value AS v, c.value AS cv
  FROM {rows} AS a
  LEFT JOIN {rows} AS c
    ON c.grain = a.grain AND c.period_start = a.period_start AND c.period_end = a.period_end AND c.hour = ''
   AND c.metric = ?8 AND c.dimension = ?9 AND c.label = ?10
  WHERE a.grain = ?1 AND a.metric = ?2 AND a.dimension = ?3 AND a.label = ?4 AND a.hour = ''
    AND a.period_start >= ?5 AND a.period_end <= ?6
), t AS (
  SELECT
    COUNT(*) AS n,
    COALESCE(SUM(period_start = ?7), 0) AS split_found,
    COALESCE(SUM(period_start < ?7), 0) AS rows_before,
    COALESCE(SUM(period_start >= ?7), 0) AS rows_after,
    COALESCE(SUM(cv IS NOT NULL), 0) AS control_rows,
    AVG(CASE WHEN period_start < ?7 THEN v END) AS mean_before,
    AVG(CASE WHEN period_start >= ?7 THEN v END) AS mean_after,
    AVG(CASE WHEN period_start < ?7 THEN cv END) AS control_mean_before,
    AVG(CASE WHEN period_start >= ?7 THEN cv END) AS control_mean_after
  FROM s
)
SELECT t.*,
  mean_after - mean_before AS difference,
  CASE WHEN mean_before = 0 THEN NULL ELSE (mean_after / mean_before - 1) * 100 END AS difference_pct,
  control_mean_after - control_mean_before AS control_difference,
  CASE WHEN control_mean_before = 0 THEN NULL ELSE (control_mean_after / control_mean_before - 1) * 100 END AS control_difference_pct,
  (mean_after - mean_before) - (control_mean_after - control_mean_before) AS difference_in_differences
FROM t
