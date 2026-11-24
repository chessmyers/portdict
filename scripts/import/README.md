# Import the finished dictionary

This importer reads the 100 top-level JSON arrays named
`complete_dictionary_1.json` through `complete_dictionary_100.json`. It does not
edit them. It uses the existing Prisma schema and the same `DATABASE_URL` contract
for local and remote PostgreSQL. Schema migrations are a separate step.

## Validate first

From the project root in PowerShell:

```powershell
npm.cmd run import:json -- scripts/dictionary-generation/complete_dictionary --dry-run
```

This mode needs no database connection. It checks all 100 files, global entry and
sense keys, enum values, required fields, bilingual examples, explicit ordering,
and PostgreSQL-incompatible NUL characters. Unknown fields are errors rather than
silently discarded metadata. Errors include file, zero-based entry index, key,
and field path. Resolve reported source errors separately; the importer never
guesses a correction. Optional conjugation person, number, and description fields
can contain explicit `null` values. A defective slot uses
`"isDefective": true` with `"form": ""`. The importer stores the flag and
slot metadata. Older marked slots with an omitted `form` are imported with an
empty string. Actual conjugation forms must normalize to nonempty text.

Database-connected modes also check that PostgreSQL supports every enum value
in the Prisma client before importing or verifying entries. If this check fails,
apply the committed migrations with `npm.cmd run db:migrate:deploy`. A successful
file-only dry run does not check the database schema.

The final JSON summary includes SHA-256 hashes and source counts, including
defective slots in the conjugation count. Failed content
validation also reports counts and hashes of the readable shards. If a file is
unreadable or invalid JSON, its totals cannot be included. Save the output with
your release evidence and use the same files and application commit remotely.

## First local import

1. Start PostgreSQL and create a fresh, empty database dedicated to the finished
   dictionary, using your PostgreSQL administration tool.
2. Set `DATABASE_URL` in your ignored `.env` file to that local database. Follow
   `.env.example`; use your actual database name, user, and password. Check for a
   process-level `DATABASE_URL`, which takes precedence over `.env`.
3. Apply the committed migrations and generate the Prisma client:

```powershell
npm.cmd run db:migrate:deploy
if ($LASTEXITCODE -ne 0) { throw "Migration failed; stop before importing." }
npm.cmd run prisma:generate
if ($LASTEXITCODE -ne 0) { throw "Client generation failed." }
```

4. Import, then independently verify persisted content:

```powershell
npm.cmd run import:json -- scripts/dictionary-generation/complete_dictionary
if ($LASTEXITCODE -ne 0) { throw "Import failed; read the summary before continuing." }
npm.cmd run import:json -- scripts/dictionary-generation/complete_dictionary --verify
```

5. Run `npm.cmd run dev` and check lemma pages, suggestions, `bebo`, `casas`,
   `como`, `avó`, `avô`, and separate homograph entries.

Do not run `db:seed` on this database: it loads demonstration entries. The e2e
test command also pushes the schema and reseeds its target, so it needs its own
test database. An existing database created with `db:push` may require migration
history reconciliation before `migrate deploy`; the fresh-database procedure
avoids that issue.

## Reruns, changes, and recovery

An ordinary import inserts missing source keys and skips identical content
without changing IDs or timestamps. Changed entries cause preflight to fail
before any writes. After reviewing intentional source changes, synchronize them:

```powershell
npm.cmd run import:json -- scripts/dictionary-generation/complete_dictionary --update
```

`--update` owns the dictionary content beneath the supplied source-keyed lemmas:
definitions, translations, examples, aliases, and conjugations. Obsolete senses
and child records are removed. Retained lemmas keep IDs, public slugs, images,
and incoming translation links; retained senses keep IDs. Child rows may receive
new IDs, and outgoing translation target links are not reconstructed from JSON.
Manually maintained dictionary children under an updated lemma are also replaced.
Lemmas absent from the files and other lemmas are never pruned or merged.

Source keys identify entries and senses. Changing a key means a different record,
not a rename; old lemmas are retained and sense ownership conflicts are errors.
Text, language and part of speech are not deduplication identities. Accents and
homographs remain distinct. New page slugs come from keys with the language
prefix removed. Accent folding is confined to normalized search fields.

Writes commit in batches of at most 100 entries, with inserts split into at most
1,000 rows. A failed transaction is rolled back; earlier batches remain committed.
The failure summary records the last committed batch. Fix the reported problem
and rerun the same command: committed identical entries are skipped. The importer
does not retry or suppress database errors. Keep other dictionary writers paused
while importing; an advisory lock excludes other instances of this importer and
verifier, but cannot control unrelated applications.

Source hashes are checked again whenever shards are reread. Do not edit or move
the files during a run. Full content verification runs after successful writes;
`--verify` performs the same comparison without writes. It checks values and
duplicate multiplicity, not just row totals, and ignores unrelated lemmas,
database-generated IDs/timestamps, images, and optional translation target links.
Collections with explicit order fields preserve those values; collections without
an order column are compared as multisets.

## Remote import

Use the same importer, source hashes, and reviewed commit after the local
rehearsal. For a first release, use a fresh remote database. Apply the committed
migrations through your deployment pipeline, then run the dictionary import as
an explicit operation, separate from normal app build/start commands.

For Render, the deployed app or a same-region import runner uses the internal
database URL. A workstation uses the full external URL with the provider's TLS
settings. You do not need to upload the JSON files to the web service when
running the importer from your workstation. A same-region runner can reduce
latency for large loads.

This PowerShell example temporarily sets the remote URL without placing it in
shell history or changing `.env`:

```powershell
$importPreviousUrl = $env:DATABASE_URL
try {
    $importSecret = Read-Host "Remote external database URL" -AsSecureString
    $env:DATABASE_URL = [System.Net.NetworkCredential]::new("", $importSecret).Password
    npm.cmd run db:migrate:status
    if ($LASTEXITCODE -ne 0) { throw "Remote migration history is not ready." }
    npm.cmd run import:json -- scripts/dictionary-generation/complete_dictionary
    if ($LASTEXITCODE -ne 0) { throw "Remote import failed; inspect the summary." }
    npm.cmd run import:json -- scripts/dictionary-generation/complete_dictionary --verify
    if ($LASTEXITCODE -ne 0) { throw "Remote content verification failed." }
}
finally {
    $env:DATABASE_URL = $importPreviousUrl
    Remove-Variable importSecret -ErrorAction SilentlyContinue
    Remove-Variable importPreviousUrl
}
```

For an existing populated remote database, take a backup and rehearse recovery
before applying updates. Record the persisted verification result and test the
deployed app before launch. Verification failure after writes does not roll back
already committed batches.

All current entries are Portuguese; their English translations are stored on
senses. This importer does not synthesize English lemmas or translation-derived
search aliases. Reverse lookup from English translations requires separate
application search work.

## Integration tests

```powershell
npm.cmd run test:unit
# Set IMPORT_TEST_DATABASE_URL to a fresh disposable local PostgreSQL database.
npm.cmd run test:import:integration
```

The integration command never falls back to `DATABASE_URL`. It accepts only a
loopback server and a database named `dictionary_import_test` or
`dictionary_import_test_<suffix>`. Use a dedicated empty container/database for
each run; the suite applies migrations and retains its test rows until you remove
that disposable database. It covers identity, updates, conflicts, content
verification, locking, batch rollback/resume, and bulk inserts over 1,000 rows.
