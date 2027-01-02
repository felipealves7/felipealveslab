-- The grid by month: what each source made, what the country used, and the energy left behind the dams at month end.
select
  g.month, cast(left(g.month, 4) as integer) as year, g.hours, g.hydro_mw, g.thermal_mw, g.wind_mw, g.solar_mw, g.load_mw,
  s.stored_mwmonth, s.room_mwmonth
from read_csv('{{ var("data") }}/brazil-gsf/ons_month.csv', types = {'month': 'VARCHAR'}) as g
left join read_csv('{{ var("data") }}/brazil-gsf/ons_storage.csv', types = {'month': 'VARCHAR'}) as s using (month)
