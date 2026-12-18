-- Local Compose only. The API uses this DML-only role; migrations use `srm`.
-- Replace credentials and provision equivalent roles separately in production.
CREATE ROLE srm_runtime LOGIN PASSWORD 'srm_runtime_local_only';
GRANT CONNECT ON DATABASE srm TO srm_runtime;
\connect srm
GRANT USAGE ON SCHEMA public TO srm_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO srm_runtime;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO srm_runtime;
ALTER DEFAULT PRIVILEGES FOR ROLE srm IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO srm_runtime;
ALTER DEFAULT PRIVILEGES FOR ROLE srm IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO srm_runtime;
