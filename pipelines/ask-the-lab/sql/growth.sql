-- growth: the change from each period to the next, in %. Setup D's compute(function="growth") in
-- pipelines/ask-benchmark/tools.py, over governed rows. {rows} is the build's view.
-- ?1 grain, ?2 metric, ?3 dimension, ?4 label: the series. ?5, ?6: its first and last day.
-- Returns one row per period after the first: label, from, to, growth_pct (NULL after a zero).
WITH s AS (
  SELECT period, period_start, value
  FROM {rows}
  WHERE grain = ?1 AND metric = ?2 AND dimension = ?3 AND label = ?4 AND hour = ''
    AND period_start >= ?5 AND period_end <= ?6
), g AS (
  SELECT period, period_start, LAG(value) OVER (ORDER BY period_start) AS prev, value
  FROM s
)
SELECT period AS label, prev AS from_value, value AS to_value,
       CASE WHEN prev = 0 THEN NULL ELSE (value / prev - 1) * 100 END AS growth_pct
FROM g
WHERE prev IS NOT NULL
ORDER BY period_start
