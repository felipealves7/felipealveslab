-- The currencies the Lab's data and costs come in, from ISO 4217 List One
-- (data/reference/currencies.csv): the ledger in AED, CCEE prices in BRL, run costs in USD.
select
    currency_code,
    cast(numeric_code as integer) as numeric_code,
    currency_name,
    cast(minor_units as integer) as minor_units
from read_csv('{{ var("reference_data") }}/currencies.csv', header = true, all_varchar = true)
