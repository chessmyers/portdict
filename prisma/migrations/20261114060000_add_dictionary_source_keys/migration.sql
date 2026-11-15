-- Existing records remain unassigned until their source identity is verified.
ALTER TABLE "Lemma" ADD COLUMN "sourceKey" TEXT;
ALTER TABLE "Definition" ADD COLUMN "sourceKey" TEXT;

CREATE UNIQUE INDEX "Lemma_sourceKey_key" ON "Lemma"("sourceKey");
CREATE UNIQUE INDEX "Definition_sourceKey_key" ON "Definition"("sourceKey");

-- Separate source entries can share a spelling, language, and part of speech.
DROP INDEX "Lemma_text_language_partOfSpeech_key";
CREATE INDEX "Lemma_text_language_partOfSpeech_idx"
ON "Lemma"("text", "language", "partOfSpeech");
