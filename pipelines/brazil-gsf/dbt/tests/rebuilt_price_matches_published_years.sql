-- The rebuilt price has to land within 3% of the yearly average a generator published for 2017, 2018 and 2019.
select f.year, avg(p.price_brl) as rebuilt, any_value(f.price_brl) as published
from read_csv('{{ var("data") }}/brazil-gsf/published_price_year.csv') as f
join {{ ref('stg_price') }} as p on cast(left(p.month, 4) as integer) = f.year
group by 1 having abs(avg(p.price_brl) / any_value(f.price_brl) - 1) > 0.03
