-- Each of the 32 dams with more than 250 MW in the 2017 review has all 8,760 hours of 2021, and a believable share.
select dam from {{ ref('stg_dam_2021') }}
where hours is distinct from 8760 or generated_mw is null or 100 * generated_mw / guarantee_mw not between 5 and 120
union all
select 'the count' from {{ ref('stg_dam_2021') }} having count(*) <> 32
