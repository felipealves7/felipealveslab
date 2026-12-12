-- correlation: Pearson's r between two series, matched on their periods. Setup D's
-- compute(function="correlation") in pipelines/ask-benchmark/tools.py, over governed rows: the means
-- first, then the sums of products, as there. {rows} is the build's view.
-- ?1 grain. ?2 metric, ?3 dimension, ?4 label: the first series. ?5 metric, ?6 dimension, ?7 label:
-- the second. ?8, ?9: the first and last day.
-- r is NULL when either series does not vary; n is the number of matched periods.
WITH pairs AS (
  SELECT a.value AS x, b.value AS y
  FROM {rows} AS a
  JOIN {rows} AS b
    ON b.grain = a.grain AND b.period_start = a.period_start AND b.period_end = a.period_end AND b.hour = ''
   AND b.metric = ?5 AND b.dimension = ?6 AND b.label = ?7
  WHERE a.grain = ?1 AND a.metric = ?2 AND a.dimension = ?3 AND a.label = ?4 AND a.hour = ''
    AND a.period_start >= ?8 AND a.period_end <= ?9
), means AS (
  SELECT AVG(x) AS mx, AVG(y) AS my, COUNT(*) AS n FROM pairs
), sums AS (
  SELECT means.n AS n,
         SUM((x - mx) * (y - my)) AS sxy, SUM((x - mx) * (x - mx)) AS sxx, SUM((y - my) * (y - my)) AS syy
  FROM pairs, means
)
SELECT n, CASE WHEN sxx = 0 OR syy = 0 THEN NULL ELSE sxy / sqrt(sxx * syy) END AS r
FROM sums
