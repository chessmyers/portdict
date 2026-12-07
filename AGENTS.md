# AGENTS.md

## Project
- English-Portuguese dictionary and translator website.
- Target users search English or Portuguese words and need root lemmas, meanings, translations, examples, and verb conjugations.
- Build real product features, not a mock landing page.

## Stack
- Next.js App Router
- TypeScript
- Tailwind CSS
- PostgreSQL
- Prisma ORM
- Server-rendered pages where practical
- Client components only for interactive UI such as search suggestions/autocomplete

## Commands
- Install: `npm.cmd install`
- Dev: `npm.cmd run dev`
- Build: `npm.cmd run build`
- Typecheck: `npm.cmd run typecheck`
- Lint: `npm.cmd run lint`
- Prisma generate: `npm.cmd run prisma:generate`
- Push schema: `npm.cmd run db:push`
- Seed data: `npm.cmd run db:seed`

Use `npm.cmd` on this Windows machine. Plain `npm` may point to a broken shim.

## Task guides

- Dictionary shard validation, imports, updates, and database verification use the [importer runbook](scripts/import/README.md).
- Pronunciation audio generation, upload, and playback use the [pronunciation runbook](scripts/pronunciation/README.md).
- Browser and importer integration tests use the database setup in the [test guide](tests/README.md).

## Product Requirements
- Search accepts English and Portuguese terms.
- Search should resolve inflected forms to root lemmas when possible.
- Example: `bebo` resolves to Portuguese verb `beber` and identifies first-person singular present indicative.
- Example: `casas` resolves to `casa`.
- Ambiguous terms must show a disambiguation/results page.
- Example: `como` may be an adverb/conjunction or a conjugated form of `comer`.
- Lemma pages show definitions, translations, and example sentences.
- Each translation needs a Portuguese example sentence and an English translation.
- Verb lemmas need a full conjugation table.
- Search input needs dynamic suggestions while typing.

## Existing Data Model
- Prisma schema already includes dictionary-specific entities:
  - `Lemma`
  - `SearchAlias`
  - `Definition`
  - `Translation`
  - `ExampleSentence`
  - `ConjugationForm`
  - `Language`
  - `PartOfSpeech`
- Use these models before adding new schema concepts.
- Prisma 7 uses `prisma.config.ts` for database config.
- `lib/prisma.ts` creates `PrismaClient` with the PostgreSQL adapter.

## Coding Guidelines
- Read existing code before changing it.
- Keep changes small and scoped to the request.
- Match existing naming, structure, and style.
- Keep code typed and testable.
- Prefer server components and server-rendered routes unless the feature requires browser interactivity.
- Use client components only for narrow interactive behavior.
- Handle errors explicitly. Do not fail silently.
- Do not hardcode secrets or credentials.
- Do not install new dependencies without asking.
- Do not delete or overwrite files without confirmation.
- Do not rewrite working code unless explicitly asked.

## Testing and Verification
- Run relevant checks after code changes:
  - `npm.cmd run typecheck`
  - `npm.cmd run lint`
  - `npm.cmd run build`
- Add focused tests for new behavior when tests exist or when the change is testable.
- For UI changes, verify the app in a browser, not only by build output.

## Git
- Keep commits small and focused when asked to commit.
- Never force push.
- Do not revert user changes unless explicitly asked.

## Response Style
- Be clear and concise.
- Use plain English.
- Explain blockers directly.
- If a task is large, break it into steps before making broad changes.
