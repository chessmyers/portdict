-- Preserve translation ranking independently of display text and source quality.
ALTER TABLE "Translation" ADD COLUMN "order" INTEGER NOT NULL DEFAULT 0;

-- Only verbs receive true/false values. Null means not applicable or not yet known.
ALTER TABLE "Lemma" ADD COLUMN "isIrregular" BOOLEAN;
