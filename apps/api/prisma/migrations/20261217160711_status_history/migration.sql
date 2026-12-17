-- CreateTable
CREATE TABLE "status_changes" (
    "id" UUID NOT NULL,
    "application_id" UUID NOT NULL,
    "from_status" "ApplicationStatus",
    "to_status" "ApplicationStatus" NOT NULL,
    "changed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "status_changes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "status_changes_application_id_changed_at_idx" ON "status_changes"("application_id", "changed_at");

-- AddForeignKey
ALTER TABLE "status_changes" ADD CONSTRAINT "status_changes_application_id_fkey" FOREIGN KEY ("application_id") REFERENCES "applications"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Backfill: existing applications get their current status as the first
-- history entry, like new applications do (from_status = NULL).
INSERT INTO "status_changes" ("id", "application_id", "from_status", "to_status", "changed_at")
SELECT gen_random_uuid(), "id", NULL, "status", "created_at" FROM "applications";
