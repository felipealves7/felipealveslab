{% macro replace_partitions() %}
{% if is_incremental() %}
 {% set periods=var('reload_periods',[]) %}
 {% if periods|length==0 %}{{ exceptions.raise_compiler_error('Incremental run requires reload_periods; use --full-refresh to rebuild all.') }}{% endif %}
 delete from {{ this }} where source_period in ({% for p in periods %}'{{ p }}'{% if not loop.last %},{% endif %}{% endfor %})
{% else %}select 1{% endif %}
{% endmacro %}
