CREATE INDEX CONCURRENTLY "SearchAlias_autocomplete_trgm_idx"
    ON "SearchAlias" USING GIN ("normalizedTerm" gin_trgm_ops);
