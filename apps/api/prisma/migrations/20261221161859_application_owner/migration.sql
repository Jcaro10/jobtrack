-- Applications created before accounts existed have no owner. They were demo data, so they
-- are deleted (Phase 3 decision, ADR 0006); their status history goes with them (ON DELETE CASCADE).
DELETE FROM "applications";
-- AlterTable
ALTER TABLE "applications" ADD COLUMN     "user_id" UUID NOT NULL;

-- CreateIndex
CREATE INDEX "applications_user_id_idx" ON "applications"("user_id");

-- AddForeignKey
ALTER TABLE "applications" ADD CONSTRAINT "applications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
