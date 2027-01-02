-- The guarantee of the pooled dams in each month and what they delivered, in average MW. The energy ministry's monthly
-- bulletin gives both until November 2023. After that the clearing house publishes the guarantee every month and the
-- delivery in its own bulletin, read here for some months; the rest come from the grid operator's hydro generation.
-- Where both publish a month, the clearing house wins: it keeps the accounts.
with ministry as (
  select month, cast(guarantee_mw as double) as guarantee_mw, cast(delivered_mw as double) as delivered_mw
  from read_csv('{{ var("data") }}/brazil-gsf/pool_month.csv', types = {'month': 'VARCHAR', 'delivered_mw': 'DOUBLE', 'guarantee_mw': 'DOUBLE', 'factor_pct': 'DOUBLE'})
),
house as (
  select month, cast(delivered_mw as double) as delivered_mw, delivered_mw / (factor_pct / 100) as guarantee_mw
  from read_csv('{{ var("data") }}/brazil-gsf/clearing_house_month.csv', types = {'month': 'VARCHAR'})
)
select
  m.month,
  coalesce(h.guarantee_mw, m.guarantee_mw) as guarantee_mw,
  coalesce(h.delivered_mw, m.delivered_mw) as delivered_mw,
  m.guarantee_mw as ministry_guarantee_mw,
  m.delivered_mw as ministry_delivered_mw,
  case when h.month is not null then 'clearing house' when m.delivered_mw is not null then 'ministry' else 'estimated' end as delivered_from
from ministry as m
left join house as h using (month)
