CREATE INDEX CONCURRENTLY "Lemma_autocomplete_trgm_idx"
    ON "Lemma" USING GIN ("normalizedText" gin_trgm_ops);
