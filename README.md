# PortDict.com

PortDict.com is a Next.js English–Portuguese dictionary application for
resolving lemmas, inflected forms, meanings, translations, examples, and verb
conjugations.

## Stack

- Next.js App Router and TypeScript
- Tailwind CSS
- PostgreSQL
- Prisma ORM with the PostgreSQL driver adapter

## Product status

The starter application implements the original end-to-end dictionary flows:

- English and Portuguese search with accent, case, and surrounding-punctuation
  normalization.
- Root-lemma resolution for seeded plurals and Portuguese verb forms, including
  `casas` -> `casa` and `bebo` -> `beber` with morphology details.
- An ambiguity page for terms such as `como`, where direct meanings and the
  conjugated form of `comer` remain separate choices.
- Debounced autocomplete with keyboard and pointer support, root-lemma context,
  loading, empty, and recoverable-error states.
- Server-rendered lemma pages with definitions, translations, Portuguese
  examples, English example translations, source attribution, and SEO metadata.
- Expanded conjugation tables for the seeded regular Portuguese verbs `beber`
  and `comer`, covering simple indicative, conditional, subjunctive, imperative,
  personal and impersonal infinitive, gerund, and participle forms.
- Friendly validation, no-results, not-found, and runtime-error states without
  exposing server stack traces.

The checked-in seed is deliberately small: 11 lemmas intended to prove product
behavior, not to provide production dictionary breadth. Use the reviewed import
pipeline to add real lexical coverage.

## Prerequisites

- A current Node.js LTS release
- PostgreSQL locally, or a managed PostgreSQL database
- On this Windows workstation, invoke package scripts with `npm.cmd`. Vercel
  and Linux CI use the normal `npm` command shown in the production examples.

## Environment variables

Copy `.env.example` to `.env` for local development. Do not commit `.env` or
production credentials.

| Variable       | Required   | Purpose                                                                                                                                                                                                                           |
| -------------- | ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL` | Always     | PostgreSQL connection string used by Prisma at build time, runtime, migration, seed, and import time. Production URLs should require SSL. Use the provider's pooled runtime URL when it is compatible with Prisma's `pg` adapter. |
| `SITE_URL`     | Production | Exact public origin used for canonical metadata, for example `https://portdict.com`. Include the scheme and omit the trailing slash.                                                                                              |

If a managed database integration creates a connection variable with another
name, copy or map its value to `DATABASE_URL`. Keep production and preview
databases separate so a preview deployment cannot alter production data.

Some providers offer both pooled and direct connection strings. Use the pooled
URL for the deployed app. If the provider does not support migrations through
its pooler, temporarily supply its direct SSL URL as `DATABASE_URL` only to the
migration job.

## Local setup

1. Create the local environment file:

   ```powershell
   Copy-Item .env.example .env
   ```

2. Install dependencies:

   ```powershell
   npm.cmd install
   ```

   Installation also generates Prisma Client through `postinstall`, which is
   why `DATABASE_URL` must already be defined. Generation validates the URL but
   does not require the database server to be running.

3. Create the PostgreSQL database named in `DATABASE_URL`, then edit `.env`
   first if its host, database, user, or password differs from the example.

4. Apply the checked-in migrations and load the starter dictionary:

   ```powershell
   npm.cmd run db:migrate:deploy
   npm.cmd run db:seed
   ```

5. Start the development server and open
   [http://localhost:3000](http://localhost:3000):

   ```powershell
   npm.cmd run dev
   ```

## Prisma migrations

The committed `prisma/migrations` directory is the production schema history.
After changing `prisma/schema.prisma`, create and apply a development migration:

```powershell
npm.cmd run db:migrate:dev -- --name describe_the_change
npm.cmd run prisma:generate
```

Review the generated SQL and commit the schema and migration together. For
staging and production, apply only committed migrations:

```bash
npm run db:migrate:status
npm run db:migrate:deploy
```

Do not use `prisma migrate dev` or `db:push` against production. `db:push` is
retained for disposable test databases only. If an existing database was
previously created with `db:push`, follow Prisma's
[baseline procedure](https://www.prisma.io/docs/orm/prisma-migrate/workflows/baselining)
before applying this migration history; a new managed database needs no
baseline.

## Seed and dictionary imports

Run the starter seed after migrations when creating a new environment:

```bash
npm run db:seed
```

The seed is repeatable: it replaces its fixture rows using fixed IDs with the
`initial-dictionary-seed:` prefix. It stops before deleting anything if matching
dictionary entries already exist under different IDs, including fixtures created
by older seed versions. Use a separate empty database in that case.
It is not run automatically during builds or migrations, so production data is
never rewritten just because the app redeploys.

Every imported sense must include at least one example pair containing a
Portuguese sentence and its English translation. Translation-specific examples
remain optional. Invalid normalized datasets are rejected before any database
writes begin.

Portuguese lemmas, their senses, and Portuguese translations can optionally be
labeled with `usageRegion: "BRAZIL"` or `usageRegion: "PORTUGAL"`. Neutral
usage omits the field.

To load a reviewed normalized dictionary dataset:

```bash
npm run import:json -- path/to/dataset.json
```

Add `--replace-source` to delete and reload rows with the same dataset
`sourceId`:

```bash
npm run import:json -- path/to/dataset.json --replace-source
```

Run imports as an explicit one-off release or operations step with the target
`DATABASE_URL`; do not run them in a Vercel request or on every build. Validate
licensing, attribution, and backups first. The normalized format and source
rules are documented in [scripts/import/README.md](scripts/import/README.md).

## Build checks

Run the same production gate before each deployment:

```powershell
npm.cmd run check
```

`check` runs TypeScript checking, ESLint, unit tests, and `next build`. Browser
tests are separate because they push and seed a disposable PostgreSQL database:

```powershell
npm.cmd run test:e2e
```

Never point the e2e command at production.

The browser suite covers direct and inflected search, plural resolution,
autocomplete selection, ambiguity selection, bilingual lemma content, input
validation, no-results, and not-found routes.

## Future work

- Implement the Wiktextract, Tatoeba, and PanLex source adapters and run a
  licensed, reviewed production-scale import. The current adapter modules are
  explicit stubs; local normalized JSON import is the supported ingestion path.
- Add compound Portuguese tenses and broad irregular-verb conjugation data.
  The starter verbs currently provide full simple and non-finite paradigms.
- Add production observability, database backups/restore drills, and a CI job
  with an isolated PostgreSQL service for the Playwright suite.
- Add pronunciation/audio and richer morphology only after reliable lexical
  source data and licensing are in place.

## Deploy with Vercel and managed PostgreSQL

### 1. Provision PostgreSQL

1. Create a managed PostgreSQL database in the same or nearest region as the
   Vercel functions. Vercel Marketplace providers such as Neon, Supabase, and
   Aurora PostgreSQL are supported options.
2. Enable SSL and connection pooling appropriate for serverless workloads.
3. Create separate production and preview databases (or isolated branches).
4. Save the production connection string in the release environment as
   `DATABASE_URL`; do not paste it into source files or command history.
5. Enable automated backups and confirm the restore procedure before importing
   a full dictionary dataset.

Vercel documents its current storage integrations in
[Marketplace Storage](https://vercel.com/docs/marketplace-storage).

### 2. Prepare the production database

From a trusted CI/release job checked out at the exact commit being deployed,
expose the target production `DATABASE_URL` and then run:

```bash
npm ci
npm run check
npm run db:migrate:deploy
npm run db:seed
# Optional, after dataset review:
npm run import:json -- path/to/production-dataset.json
```

Keep the production `DATABASE_URL` scoped to this trusted release environment.
It is needed by `npm ci` for Prisma generation and by the build, migration,
seed, and import steps. Run `db:seed` for the first release and later only when
intentionally refreshing the starter entries. Prisma recommends
`migrate deploy` for non-development environments; it applies pending
migration files without resetting the database.

### 3. Configure and deploy the Vercel app

1. Import the Git repository into Vercel and keep the detected **Next.js**
   framework preset.
2. Use the repository root as the root directory. The defaults are sufficient:
   install command `npm install`, build command `npm run build`, and no custom
   output directory.
3. Add `DATABASE_URL` and `SITE_URL` to the **Production** environment. Add
   preview-specific values to **Preview**; do not reuse the production
   database for previews. `DATABASE_URL` is required during both dependency
   installation/Prisma generation and the build.
4. Set `SITE_URL` to the final HTTPS domain. If the custom domain is attached
   after the first deployment, update `SITE_URL` and redeploy.
5. Deploy only after the database migration step succeeds. For later releases,
   run `npm run check`, apply pending migrations, and then promote/deploy the
   same commit.

Do not configure Vercel builds to seed or import data. Migrations should be a
controlled pre-deployment release step; this avoids concurrent preview builds
mutating the same database.

### 4. Verify the release

After deployment:

1. Open the home page and search for `bebo`, `casas`, and `como`.
2. Confirm the lemma pages and `/api/suggest?q=beb` return data.
3. Check Vercel function logs for connection or SSL errors.
4. Run `npm run db:migrate:status` from the release environment and confirm no
   pending migrations remain.

## Commands

```text
npm.cmd run dev                 Start local development
npm.cmd run build               Create a production Next.js build
npm.cmd run start               Serve the production build
npm.cmd run check               Run the deployment quality gate
npm.cmd run test:unit           Run unit tests
npm.cmd run test:e2e            Run database-backed browser tests
npm.cmd run prisma:generate     Generate Prisma Client
npm.cmd run db:migrate:dev      Create/apply a local development migration
npm.cmd run db:migrate:deploy   Apply committed migrations
npm.cmd run db:migrate:status   Inspect migration state
npm.cmd run db:seed             Load starter dictionary data
npm.cmd run import:json -- ...  Import a normalized dictionary dataset
```
