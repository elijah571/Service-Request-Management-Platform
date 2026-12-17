-- Replace the fixed category enum with an editable lookup table while keeping
-- every existing request category and its relationship intact.
CREATE TABLE "request_categories" (
    "id" UUID NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "description" VARCHAR(255),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "request_categories_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "request_categories_name_key" ON "request_categories"("name");
CREATE INDEX "request_categories_is_active_name_idx" ON "request_categories"("is_active", "name");

INSERT INTO "request_categories" ("id", "name", "updated_at") VALUES
    ('00000000-0000-4000-8000-000000000001', 'HARDWARE', CURRENT_TIMESTAMP),
    ('00000000-0000-4000-8000-000000000002', 'SOFTWARE', CURRENT_TIMESTAMP),
    ('00000000-0000-4000-8000-000000000003', 'NETWORK', CURRENT_TIMESTAMP),
    ('00000000-0000-4000-8000-000000000004', 'ACCOUNT', CURRENT_TIMESTAMP),
    ('00000000-0000-4000-8000-000000000005', 'BILLING', CURRENT_TIMESTAMP),
    ('00000000-0000-4000-8000-000000000006', 'OTHER', CURRENT_TIMESTAMP);

ALTER TABLE "service_requests" ADD COLUMN "category_id" UUID;
UPDATE "service_requests" AS request
SET "category_id" = category."id"
FROM "request_categories" AS category
WHERE category."name" = request."category"::text;
ALTER TABLE "service_requests" ALTER COLUMN "category_id" SET NOT NULL;
ALTER TABLE "service_requests" ADD CONSTRAINT "service_requests_category_id_fkey"
    FOREIGN KEY ("category_id") REFERENCES "request_categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "service_requests_category_id_status_idx" ON "service_requests"("category_id", "status");
ALTER TABLE "service_requests" DROP COLUMN "category";
DROP TYPE "request_category";

ALTER TABLE "request_categories" ADD CONSTRAINT "request_categories_created_by_id_fkey"
    FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Keep expired verification codes inexpensive to clean up.
CREATE INDEX "verification_codes_expires_at_idx" ON "verification_codes"("expires_at");
