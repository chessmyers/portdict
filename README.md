# English-Portuguese Dictionary

Initial Next.js App Router scaffold for an English-Portuguese dictionary and translator.

## Stack

- Next.js App Router
- TypeScript
- Tailwind CSS
- PostgreSQL
- Prisma ORM

## Setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Create an environment file:

   ```bash
   cp .env.example .env
   ```

3. Update `DATABASE_URL` in `.env` to point at your PostgreSQL database. In a
   deployed environment, set `SITE_URL` to the public site origin so canonical
   URLs use the production domain.

4. Generate the Prisma client:

   ```bash
   npm run prisma:generate
   ```

   Prisma reads `DATABASE_URL` from `.env` through `prisma.config.ts`.

5. Prepare the database, seed dictionary data, and start the development server:

   ```bash
   npm.cmd run app
   ```

6. Open [http://localhost:3000](http://localhost:3000).

## Useful Commands

```bash
npm.cmd run app
npm.cmd run test
npm.cmd run dev
npm.cmd run typecheck
npm.cmd run lint
npm.cmd run db:push
npm.cmd run db:seed
```

`npm.cmd run app` is safe to run repeatedly. It installs missing dependencies,
generates the Prisma client, pushes the schema, reseeds the seed-owned dictionary
data, and starts the development server.

`npm.cmd run test` runs unit tests plus Playwright route and browser-flow tests.
The e2e script pushes the Prisma schema, reseeds the dictionary data, and starts
the app on port 3100 before testing.

## Current Scope

The homepage includes a styled search form only. Lemma resolution, dynamic suggestions, disambiguation, dictionary pages, translations, examples, conjugation tables, and ingestion are intentionally left for subsequent implementation.
