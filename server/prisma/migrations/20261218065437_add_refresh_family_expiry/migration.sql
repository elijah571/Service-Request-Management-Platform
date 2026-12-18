-- Hard lifetime ceiling for a refresh-token family (sign-in to forced re-login).
-- Nullable: legacy rows predate the keyed-hash change and are no longer matchable,
-- so they are treated as expired on the next rotation. New tokens always set it.
--
-- NOTE: the GIN trigram indexes on service_requests (title, description) are
-- created in the init migration via raw SQL and cannot be expressed in the Prisma
-- schema. `prisma migrate dev` reports them as drift and tries to DROP them here;
-- those DROP statements have been removed so the search indexes are preserved.
ALTER TABLE "refresh_tokens" ADD COLUMN "family_expires_at" TIMESTAMPTZ(6);
