-- AlterTable
ALTER TABLE "applications" ADD COLUMN     "follow_up_at" DATE;

-- Existing applications get the date the API would have given them (follow-up.ts):
-- 7 days after applying, or 5 days after reaching a later stage. Wishlist and final
-- statuses have none. An application moved to APPLIED counts from that move.
UPDATE "applications" AS a
SET "follow_up_at" = CASE
  WHEN a."status" = 'APPLIED' AND last."from_status" IS NULL THEN a."applied_at" + 7
  WHEN a."status" = 'APPLIED' THEN last."changed_at"::date + 7
  ELSE last."changed_at"::date + 5
END
FROM (
  SELECT DISTINCT ON ("application_id") "application_id", "from_status", "changed_at"
  FROM "status_changes"
  ORDER BY "application_id", "sequence" DESC
) AS last
WHERE last."application_id" = a."id"
  AND a."status" IN ('APPLIED', 'SCREENING', 'TECHNICAL_INTERVIEW', 'FINAL_INTERVIEW', 'OFFER');
