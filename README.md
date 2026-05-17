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

3. Update `DATABASE_URL` in `.env` to point at your PostgreSQL database.

4. Generate the Prisma client:

   ```bash
   npm run prisma:generate
   ```

   Prisma reads `DATABASE_URL` from `.env` through `prisma.config.ts`.

5. Start the development server:

   ```bash
   npm run dev
   ```

6. Open [http://localhost:3000](http://localhost:3000).

## Useful Commands

```bash
npm run dev
npm run typecheck
npm run lint
npm run db:push
npm run db:seed
```

## Current Scope

The homepage includes a styled search form only. Lemma resolution, dynamic suggestions, disambiguation, dictionary pages, translations, examples, conjugation tables, and ingestion are intentionally left for subsequent implementation.
