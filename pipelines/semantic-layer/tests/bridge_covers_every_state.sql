-- Fails with every state of dim_state that the bridge leaves out. With the bridge's unique test,
-- each of the 27 states belongs to exactly one subsystem: no state is lost or counted twice.
select s.state
from {{ ref('dim_state') }} as s
left join {{ ref('bridge_state_subsystem') }} as b on b.state = s.state
where b.state is null
