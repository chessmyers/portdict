BEGIN;

LOCK TABLE "Definition" IN SHARE ROW EXCLUSIVE MODE;

-- Existing definitions need real Portuguese content before this is required.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM "Definition" WHERE "textPt" IS NULL
  ) THEN
    RAISE EXCEPTION 'Definition rows without Portuguese text need review before requiring textPt';
  END IF;
END $$;

ALTER TABLE "Definition" ALTER COLUMN "textPt" SET NOT NULL;

COMMIT;
