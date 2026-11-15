BEGIN;

-- Keep translation ownership stable while validating and changing the schema.
LOCK TABLE "Translation", "Definition" IN SHARE ROW EXCLUSIVE MODE;

-- Do not guess a definition or discard conflicting ownership metadata.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM "Translation" WHERE "definitionId" IS NULL
  ) THEN
    RAISE EXCEPTION 'Translation rows without a definition need review before requiring definitionId';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM "Translation" AS translation
    JOIN "Definition" AS definition ON definition.id = translation."definitionId"
    WHERE translation."sourceLemmaId" IS DISTINCT FROM definition."lemmaId"
  ) THEN
    RAISE EXCEPTION 'Translation source lemmas disagree with their definitions; review before removing sourceLemmaId';
  END IF;
END $$;

-- DropForeignKey
ALTER TABLE "Translation" DROP CONSTRAINT "Translation_sourceLemmaId_fkey";

-- DropIndex
DROP INDEX "Translation_sourceLemmaId_idx";

-- AlterTable
ALTER TABLE "Translation" DROP COLUMN "sourceLemmaId",
ALTER COLUMN "definitionId" SET NOT NULL;

COMMIT;
