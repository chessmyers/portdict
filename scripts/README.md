# Scripts

Utility and ingestion scripts live here as the dictionary data pipeline grows.

- `import/`: [finished-dictionary importer](import/README.md), validation,
  read-only verification, and explicit updates for the 100 completed JSON shards.
- `dictionary-generation/`: offline Python/spaCy/OpenAI Batch generator that
  produces a normalized JSON dataset for the existing importer, plus the
  [sixth-pass entry correction script](dictionary-generation/README.md).
