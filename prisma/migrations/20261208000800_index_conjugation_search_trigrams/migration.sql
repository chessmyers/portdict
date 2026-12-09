CREATE INDEX CONCURRENTLY "ConjugationForm_autocomplete_trgm_idx"
    ON "ConjugationForm" USING GIN ("normalizedForm" gin_trgm_ops)
    WHERE NOT "isDefective";
