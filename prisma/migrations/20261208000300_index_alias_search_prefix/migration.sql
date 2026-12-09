CREATE INDEX CONCURRENTLY "SearchAlias_autocomplete_prefix_idx"
    ON "SearchAlias" ("normalizedTerm" COLLATE "C", "term" COLLATE "C", "id" COLLATE "C");
