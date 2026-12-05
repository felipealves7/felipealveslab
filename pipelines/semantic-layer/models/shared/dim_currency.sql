-- The currencies the Lab's data and costs come in, from ISO 4217 List One
-- (data/reference/currencies.csv, read as Parquet): the ledger in AED, CCEE prices in BRL, run costs in USD.
select
    currency_code,
    cast(numeric_code as integer) as numeric_code,
    currency_name,
    minor_units
from {{ source('reference', 'currencies') }}
