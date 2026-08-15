-- Existing definitions are English. Keep the underlying `text` column and add
-- a nullable Portuguese counterpart so legacy rows are not assigned fabricated
-- Portuguese content. New normalized imports require both languages.
ALTER TABLE "Definition" ADD COLUMN "textPt" TEXT;
