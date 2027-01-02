-- What each large dam generated in 2021 and its own guarantee that year, in average MW. The guarantees are the 2017 review's,
-- in force from 2018 to 2022; the generation is the grid operator's, hour by hour.
select g.dam, d.hours, d.generated_mw, g.guarantee_mw
from read_csv('{{ var("data") }}/brazil-gsf/dam_guarantee.csv', types = {'guarantee_mw': 'DOUBLE'}) as g
left join read_csv('{{ var("data") }}/brazil-gsf/ons_dam_2021.csv', types = {'generated_mw': 'DOUBLE'}) as d using (dam)
