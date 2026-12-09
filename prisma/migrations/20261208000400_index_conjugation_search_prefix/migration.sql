CREATE INDEX CONCURRENTLY "ConjugationForm_autocomplete_prefix_idx"
    ON "ConjugationForm" ("normalizedForm" COLLATE "C", "form" COLLATE "C", "id" COLLATE "C")
    WHERE NOT "isDefective";
