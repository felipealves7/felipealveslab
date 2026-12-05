-- ONS hourly load (Curva de Carga Horária), 2018 to 2021, one row per subsystem and hour, from the
-- Parquet copy of the files pipelines/power-lockdown/fetch.mjs saved. The value is MWmed, the mean
-- power over the hour, so it is also the hour's energy in MWh. The hour skipped when clocks went
-- forward on 4 November 2018 holds no load (empty, or zero in the South) and is left out.
select
    trim(id_subsistema) as subsystem_id,
    din_instante as hour_start,
    cast(din_instante as date) as date_day,
    val_cargaenergiahomwmed as load_mwh
from {{ source('power_lockdown', 'ons_load_hourly') }}
where val_cargaenergiahomwmed is not null
  and din_instante <> timestamp '2018-11-04 00:00:00'
