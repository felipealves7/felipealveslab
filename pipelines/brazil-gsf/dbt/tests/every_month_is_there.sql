-- 95 months from January 2019 to November 2026, none missing.
select count(*) as months from {{ ref('mart_month') }} having count(*) <> 95
