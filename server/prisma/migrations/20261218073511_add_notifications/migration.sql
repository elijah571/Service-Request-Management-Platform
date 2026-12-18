-- CreateEnum
CREATE TYPE "notification_type" AS ENUM ('NEW_REQUEST', 'REQUEST_ASSIGNED', 'STATUS_CHANGED', 'NOTE_ADDED');

-- NOTE: the GIN trigram indexes on service_requests (title, description) are
-- created in the init migration via raw SQL and cannot be modelled in the Prisma
-- schema, so `migrate dev` reports them as drift and emits DROP statements here.
-- Those DROPs are removed so the search indexes are preserved.

-- CreateTable
CREATE TABLE "notifications" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "type" "notification_type" NOT NULL,
    "message" VARCHAR(255) NOT NULL,
    "request_id" UUID,
    "read_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "notifications_user_id_created_at_idx" ON "notifications"("user_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "notifications_user_id_read_at_idx" ON "notifications"("user_id", "read_at");

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_request_id_fkey" FOREIGN KEY ("request_id") REFERENCES "service_requests"("id") ON DELETE SET NULL ON UPDATE CASCADE;
