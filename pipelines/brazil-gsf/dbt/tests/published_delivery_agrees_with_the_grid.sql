-- The pool's delivery is a steady share of the grid's hydro generation. A month far from it is a mistake in a source:
-- this is the test that caught February 2023, which the ministry's table divides by 31 days.
select p.month, p.delivered_mw / g.hydro_mw as share
from {{ ref('stg_pool') }} as p join {{ ref('stg_grid') }} as g using (month)
where p.delivered_mw is not null and p.delivered_mw / g.hydro_mw not between 0.93 and 0.98
