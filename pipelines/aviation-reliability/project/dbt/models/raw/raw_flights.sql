select * from read_parquet('{{ env_var("AVIATION_DATA_DIR") }}/*.parquet',union_by_name=true)
