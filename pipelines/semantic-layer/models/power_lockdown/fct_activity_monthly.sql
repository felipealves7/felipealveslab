-- Banco Central do Brasil's IBC-Br, monthly, national: series 24363 (not seasonally adjusted) and
-- 24364 (seasonally adjusted), 2017 to 2021.
select
    cast(month || '-01' as date) as month_start,
    ibcbr,
    ibcbr_sa
from {{ source('power_lockdown', 'ibcbr') }}
