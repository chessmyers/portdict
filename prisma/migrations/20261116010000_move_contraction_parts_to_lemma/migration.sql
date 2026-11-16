BEGIN;

ALTER TABLE "Lemma" ADD COLUMN "contractionParts" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- Preserve existing breakdowns before removing the sense-level field.
-- Pelo uses the modern canonical form; historical explanations stay in its senses.
UPDATE "Lemma" AS lemma
SET "contractionParts" = CASE
  WHEN lemma."language" = 'PT' AND lemma."text" = 'pelo' THEN ARRAY['por', 'o']::TEXT[]
  ELSE source."contractionParts"
END
FROM (
  SELECT DISTINCT ON ("lemmaId") "lemmaId", "contractionParts"
  FROM "Definition"
  WHERE cardinality("contractionParts") >= 2
  ORDER BY "lemmaId", "order", "id"
) AS source
WHERE lemma."id" = source."lemmaId" AND lemma."partOfSpeech" = 'CONTRACTION';

ALTER TABLE "Definition" DROP COLUMN "contractionParts";

COMMIT;
