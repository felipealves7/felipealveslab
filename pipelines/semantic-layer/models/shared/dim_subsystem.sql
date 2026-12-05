-- The four ONS subsystems of the national grid (data/reference/subsystems.csv, read as Parquet). name_pt is the
-- name ONS writes in its load files and CCEE in its price files (SUBMERCADO), so both join here.
-- Brazil's interconnected grid (SIN) is the four summed, never a fifth row.
select subsystem_id, subsystem_name, name_pt
from {{ source('reference', 'subsystems') }}
