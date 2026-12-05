-- Brazil's 27 federative units, 26 states and the Federal District, from IBGE, with their ISO 3166-2
-- codes and IBGE regions (data/reference/states.csv). state is the two-letter code the bridge, the
-- benchmark's catalogue and OxCGRT's region codes (after BR_) all use.
select
    state,
    state_name,
    cast(ibge_code as integer) as ibge_code,
    iso_3166_2,
    split_part(iso_3166_2, '-', 1) as country_code,
    region
from read_csv('{{ var("reference_data") }}/states.csv', header = true, all_varchar = true)
