-- Run once as the RDS master user in the dedicated CloudCommerce database.
-- Set login passwords interactively with psql after these roles are created.
BEGIN;
CREATE ROLE cc_migrator LOGIN NOSUPERUSER NOCREATEROLE NOCREATEDB NOREPLICATION;
CREATE ROLE cc_runtime LOGIN NOSUPERUSER NOCREATEROLE NOCREATEDB NOREPLICATION;

DO $$
BEGIN
  EXECUTE format('REVOKE CONNECT ON DATABASE %I FROM PUBLIC', current_database());
  EXECUTE format('GRANT CONNECT ON DATABASE %I TO cc_migrator, cc_runtime', current_database());
END
$$;

REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT USAGE, CREATE ON SCHEMA public TO cc_migrator;
GRANT USAGE ON SCHEMA public TO cc_runtime;
COMMIT;
