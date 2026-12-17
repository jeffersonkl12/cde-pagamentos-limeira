#!/bin/sh
# Runs once, on the first start of an empty data volume (docker-entrypoint-initdb.d).
# Creates the two application roles of spec SEG-15 and the test database:
#   DB_MIGRATOR_USER  owns the schema and runs migrations (DDL). Used only by the `migrate` service.
#   DB_APP_USER       used by the API; DML only, no DDL. Append-only tables are further restricted by migrations.
set -eu

psql -v ON_ERROR_STOP=1 \
  --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" \
  -v mig_user="$DB_MIGRATOR_USER" -v mig_pw="$DB_MIGRATOR_PASSWORD" \
  -v app_user="$DB_APP_USER" -v app_pw="$DB_APP_PASSWORD" \
  -v db_name="$DB_NAME" -v test_db="$DB_TEST_NAME" <<'EOSQL'
CREATE ROLE :"mig_user" LOGIN PASSWORD :'mig_pw';
CREATE ROLE :"app_user" LOGIN PASSWORD :'app_pw';

CREATE DATABASE :"test_db" OWNER :"mig_user";
ALTER DATABASE :"db_name" OWNER TO :"mig_user";

-- Nobody connects unless granted; the app role cannot create objects.
REVOKE ALL ON DATABASE :"db_name" FROM PUBLIC;
REVOKE ALL ON DATABASE :"test_db" FROM PUBLIC;
GRANT CONNECT ON DATABASE :"db_name" TO :"mig_user", :"app_user";
GRANT CONNECT ON DATABASE :"test_db" TO :"mig_user", :"app_user";
EOSQL

# Schema-level privileges are per database, so repeat for the main and the test database.
for db in "$DB_NAME" "$DB_TEST_NAME"; do
  psql -v ON_ERROR_STOP=1 \
    --username "$POSTGRES_USER" --dbname "$db" \
    -v mig_user="$DB_MIGRATOR_USER" -v app_user="$DB_APP_USER" <<'EOSQL'
ALTER SCHEMA public OWNER TO :"mig_user";
REVOKE ALL ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO :"app_user";

-- Whatever the migrator creates later is usable by the app role (DML only).
ALTER DEFAULT PRIVILEGES FOR ROLE :"mig_user" IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO :"app_user";
ALTER DEFAULT PRIVILEGES FOR ROLE :"mig_user" IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO :"app_user";
ALTER DEFAULT PRIVILEGES FOR ROLE :"mig_user" IN SCHEMA public
  GRANT EXECUTE ON FUNCTIONS TO :"app_user";
EOSQL
done
