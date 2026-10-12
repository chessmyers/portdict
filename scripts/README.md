# Scripts

Utility and ingestion scripts live here as the dictionary data pipeline grows.

- `import/`: normalized dictionary import types, source-adapter stubs, sample
  data, and the local JSON-to-Prisma loader.
- `dictionary-generation/`: offline Python/spaCy/OpenAI Batch generator that
  produces a normalized JSON dataset for the existing importer, plus the
  [sixth-pass entry correction script](dictionary-generation/README.md).
