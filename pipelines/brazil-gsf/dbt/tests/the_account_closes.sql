-- Missing = never came + kept + let go, in every year.
select year from {{ ref('mart_year') }} where abs(missing - ((100 - brought) + kept + let_go)) > 1e-6
