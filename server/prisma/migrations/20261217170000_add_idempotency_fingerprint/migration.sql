-- Persist a hash of the validated create payload alongside the idempotency key.
-- Nullable for requests created before this migration and requests without a key.
ALTER TABLE "service_requests"
ADD COLUMN "idempotency_hash" CHAR(64);
