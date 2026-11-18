#!/usr/bin/env bash
set -euo pipefail

psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<-EOSQL
  DO \$\$
  BEGIN
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'medistock_migrator') THEN
      CREATE ROLE medistock_migrator WITH LOGIN PASSWORD '${MIGRATOR_DB_PASSWORD}' NOSUPERUSER NOCREATEDB NOCREATEROLE;
    END IF;
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'medistock_app') THEN
      CREATE ROLE medistock_app WITH LOGIN PASSWORD '${APP_DB_PASSWORD}' NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
    END IF;
  END
  \$\$;
EOSQL

DATABASES=(
  "medistock_identity"
  "medistock_tenant"
  "medistock_catalog"
  "medistock_inventory"
  "medistock_procurement"
  "medistock_sales"
  "medistock_notification"
  "medistock_reporting"
)

for db in "${DATABASES[@]}"; do
  echo "Initializing logical database: ${db}"
  psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<-EOSQL
    SELECT 'CREATE DATABASE ${db} OWNER medistock_migrator'
    WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = '${db}')\gexec
EOSQL

  psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "${db}" <<-EOSQL
    CREATE EXTENSION IF NOT EXISTS pgcrypto;

    GRANT ALL ON SCHEMA public TO medistock_migrator;
    GRANT USAGE ON SCHEMA public TO medistock_app;

    ALTER DEFAULT PRIVILEGES FOR ROLE medistock_migrator IN SCHEMA public
      GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO medistock_app;

    ALTER DEFAULT PRIVILEGES FOR ROLE medistock_migrator IN SCHEMA public
      GRANT USAGE, SELECT ON SEQUENCES TO medistock_app;
EOSQL
done

echo "All 8 MediStock logical databases initialized successfully."
