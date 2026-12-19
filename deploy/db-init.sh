#!/bin/sh
# Runs once, when the database volume is new. Makes the app's database user.
set -eu
psql -v ON_ERROR_STOP=1 -U postgres -d whitlock -v pw="$APP_DB_PASSWORD" <<'SQL'
CREATE ROLE whitlock_app LOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE PASSWORD :'pw';
GRANT ALL ON SCHEMA public TO whitlock_app;
ALTER DATABASE whitlock OWNER TO whitlock_app;
ALTER SCHEMA public OWNER TO whitlock_app;
-- Vault vector search. Only a superuser can add extensions.
CREATE EXTENSION IF NOT EXISTS vector;
SQL
