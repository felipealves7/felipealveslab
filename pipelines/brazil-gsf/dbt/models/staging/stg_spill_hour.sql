-- Water let go that the turbines could have used, in average MW, by month and hour of the day.
select month, cast(left(month, 4) as integer) as year, hour, hours, spill_mw
from read_csv('{{ var("data") }}/brazil-gsf/ons_spill_hour.csv', types = {'month': 'VARCHAR'})
