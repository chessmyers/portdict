-- Regional lemmas without a definition cannot be represented by sense labels.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM "Lemma" AS lemma
    WHERE lemma."usageRegion" IS NOT NULL
      AND NOT EXISTS (
        SELECT 1 FROM "Definition" AS definition
        WHERE definition."lemmaId" = lemma.id
      )
  ) THEN
    RAISE EXCEPTION 'Regional lemmas without definitions need review before removing usageRegion';
  END IF;
END $$;

ALTER TABLE "Translation"
  ADD COLUMN "usageLabels" "UsageLabel"[] NOT NULL DEFAULT ARRAY[]::"UsageLabel"[];

-- A sense-specific region takes precedence over a region on its lemma.
UPDATE "Definition" AS definition
SET "usageLabels" = array_append(
  definition."usageLabels",
  COALESCE(definition."usageRegion", lemma."usageRegion")::text::"UsageLabel"
)
FROM "Lemma" AS lemma
WHERE definition."lemmaId" = lemma.id
  AND COALESCE(definition."usageRegion", lemma."usageRegion") IS NOT NULL
  AND array_position(
    definition."usageLabels",
    COALESCE(definition."usageRegion", lemma."usageRegion")::text::"UsageLabel"
  ) IS NULL;

UPDATE "Translation"
SET "usageLabels" = ARRAY["usageRegion"::text::"UsageLabel"]
WHERE "usageRegion" IS NOT NULL;

ALTER TABLE "Lemma" DROP COLUMN "usageRegion";
ALTER TABLE "Definition" DROP COLUMN "usageRegion";
ALTER TABLE "Translation" DROP COLUMN "usageRegion";
DROP TYPE "PortugueseUsageRegion";
