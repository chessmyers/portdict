CREATE INDEX CONCURRENTLY "Lemma_autocomplete_prefix_idx"
    ON "Lemma" ("normalizedText" COLLATE "C", "text" COLLATE "C", "id" COLLATE "C");
