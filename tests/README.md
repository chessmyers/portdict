# Tests

Run the complete test suite with:

```bash
npm.cmd run test
```

That command runs:

- `npm.cmd run test:unit` for Node unit tests in `tests/**/*.test.ts`
- `npm.cmd run test:e2e` for Playwright route and browser-flow tests in `tests/e2e`

The e2e script applies Prisma migrations and seeds the starter dictionary and
fixtures for the irregular-verb and word-form guide links. Playwright then
starts a Next dev server on `127.0.0.1:3100`. Point `DATABASE_URL`
at a fresh disposable PostgreSQL database or one already initialized with
the same migrations. The test role needs permission to create the `pg_trgm`
extension and search indexes.

The browser suite verifies direct and inflected search, plural aliases,
autocomplete selection, ambiguity selection, bilingual lemma details,
conjugation rendering, validation, no-results, and not-found behavior.

Importer unit tests run with `test:unit`. PostgreSQL importer tests run separately:

```powershell
# Requires a fresh, disposable local database named dictionary_import_test
# or dictionary_import_test_<suffix>, supplied through IMPORT_TEST_DATABASE_URL.
npm.cmd run test:import:integration
```

The importer integration suite never uses `DATABASE_URL`; it applies migrations
to its explicitly configured test database and leaves fixture rows there.
Use a new disposable database for each run. See the
[importer guide](../scripts/import/README.md) for import and update behavior.
