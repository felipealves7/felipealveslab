-- The clearing house publishes the year's average for 2024 and 2025. The estimated months have to land within one point.
select y.year, y.delivered, f.factor_pct
from {{ ref('mart_year') }} as y join read_csv('{{ var("data") }}/brazil-gsf/published_year.csv') as f using (year)
where abs(y.delivered - f.factor_pct) > 1
