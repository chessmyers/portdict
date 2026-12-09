CREATE INDEX CONCURRENTLY "Translation_autocomplete_prefix_idx"
    ON "Translation" ("language", "normalizedText" COLLATE "C", "text" COLLATE "C", "id" COLLATE "C");
