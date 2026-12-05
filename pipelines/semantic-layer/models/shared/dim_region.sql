-- IBGE's five regions (data/reference/regions.csv), the level BCB publishes its regional activity
-- index (IBCR) at. They are not the grid's subsystems: the Centre-West is a region of its own, but
-- part of the Southeast/Centre-West subsystem.
select region, region_name, region_name_pt, cast(ibge_code as integer) as ibge_code
from read_csv('{{ var("reference_data") }}/regions.csv', header = true, all_varchar = true)
