-- OxCGRT stringency (0 to 100) for Brazil's 27 federative units, one row per state and day,
-- 2020 and 2021, from the Parquet copy of the extract pipelines/power-lockdown/fetch.mjs saved.
select
    replace(RegionCode, 'BR_', '') as state,
    Date as date_day,
    StringencyIndex_Average as stringency
from {{ source('power_lockdown', 'oxcgrt_stringency_states') }}
