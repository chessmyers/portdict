-- Preserve examples that only reference a translation when that translation has a definition.
UPDATE "ExampleSentence" AS example
SET "definitionId" = translation."definitionId"
FROM "Translation" AS translation
WHERE example."definitionId" IS NULL
  AND example."translationId" = translation.id
  AND translation."definitionId" IS NOT NULL;

-- Stop before changing the schema if any example still has no definition.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM "ExampleSentence" WHERE "definitionId" IS NULL
  ) THEN
    RAISE EXCEPTION 'ExampleSentence rows without a definition need review before removing translationId';
  END IF;
END $$;

ALTER TABLE "ExampleSentence"
  DROP CONSTRAINT "ExampleSentence_translationId_fkey";

ALTER TABLE "ExampleSentence"
  DROP COLUMN "translationId",
  ALTER COLUMN "definitionId" SET NOT NULL;

CREATE INDEX "ExampleSentence_definitionId_idx" ON "ExampleSentence"("definitionId");
