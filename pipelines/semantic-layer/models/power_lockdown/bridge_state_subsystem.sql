-- The weighted bridge from states to subsystems (pipelines/power-lockdown/bridge.mjs): each state
-- belongs to the subsystem that holds most of its substations in ONS's operating network table,
-- and weighs its share of that subsystem's basic-grid transformer capacity in service on
-- 1 March 2020 (capacity), or an equal share (equal).
select
    state,
    subsystem as subsystem_id,
    mva as transformer_mva,
    w_capacity as weight_capacity,
    w_equal as weight_equal
from {{ source('power_lockdown', 'bridge') }}
