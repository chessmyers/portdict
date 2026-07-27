# Tests

Run the complete test suite with:

```bash
npm.cmd run test
```

That command runs:

- `npm.cmd run test:unit` for Node unit tests in `tests/**/*.test.ts`
- `npm.cmd run test:e2e` for Playwright route and browser-flow tests in `tests/e2e`

The e2e script runs `db:push`, reseeds the dictionary, and then Playwright
starts a Next dev server on `127.0.0.1:3100`. `DATABASE_URL` must point at a
PostgreSQL database that is safe for seeded test data.

The browser suite verifies direct and inflected search, plural aliases,
autocomplete selection, ambiguity selection, bilingual lemma details,
conjugation rendering, validation, no-results, and not-found behavior.
