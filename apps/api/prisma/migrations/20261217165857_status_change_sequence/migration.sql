-- DropIndex
DROP INDEX "status_changes_application_id_changed_at_idx";

-- AlterTable
ALTER TABLE "status_changes" ADD COLUMN     "sequence" SERIAL NOT NULL;

-- CreateIndex
CREATE INDEX "status_changes_application_id_sequence_idx" ON "status_changes"("application_id", "sequence");

-- Existing rows got their numbers in physical order; renumber them by time so
-- the history keeps its order, then continue the sequence after the last one.
UPDATE "status_changes" AS s
SET "sequence" = o.rn
FROM (SELECT "id", row_number() OVER (ORDER BY "changed_at", "id") AS rn FROM "status_changes") AS o
WHERE s."id" = o."id";

SELECT setval(
  pg_get_serial_sequence('"status_changes"', 'sequence'),
  COALESCE((SELECT MAX("sequence") FROM "status_changes"), 0) + 1,
  false
);
