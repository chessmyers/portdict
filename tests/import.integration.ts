import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFile, rm } from "node:fs/promises";
import { test } from "node:test";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { Client } from "pg";
import { graphInclude } from "../scripts/import/content";
import { IMPORT_LOCK, ImportFailure, runImport } from "../scripts/import/runner";
import { fixtureDirectory, fixtureEntry, writeFixture } from "./helpers/import-fixtures";

test("PostgreSQL importer integration", async (t) => {
  const connectionString = process.env.IMPORT_TEST_DATABASE_URL;
  assert.ok(connectionString, "Set IMPORT_TEST_DATABASE_URL explicitly; DATABASE_URL is never used by this suite");
  const url = new URL(connectionString);
  assert.ok(["localhost", "127.0.0.1", "[::1]"].includes(url.hostname), "Integration tests require a local disposable server");
  assert.match(url.pathname, /^\/dictionary_import_test(?:_[a-z0-9_]+)?$/i, "Database name must begin with dictionary_import_test");
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
  const sql = new Client({ connectionString });
  const directories: string[] = [];
  async function fixture(entries: ReturnType<typeof fixtureEntry>[]) {
    const directory = await fixtureDirectory(entries); directories.push(directory); return directory;
  }
  try {
    await sql.connect();
    const tables = await sql.query<{ count: number }>("SELECT count(*)::int AS count FROM pg_tables WHERE schemaname = 'public'");
    assert.equal(tables.rows[0].count, 0, "Refusing to migrate a nonempty test schema; use a fresh disposable database");
    execFileSync(process.execPath, ["node_modules/prisma/build/index.js", "migrate", "deploy"], {
      env: { ...process.env, DATABASE_URL: connectionString }, stdio: "pipe",
    });
    assert.equal(await prisma.lemma.count(), 0, "Refusing to run integration tests on a populated database");
    const house = fixtureEntry();
    house.senses.push({ ...structuredClone(house.senses[0]), key: `${house.key}-sense-002`, order: 2 });
    const verb = fixtureEntry("pt-beber-verb", "beber");
    verb.partOfSpeech = "VERB"; delete verb.gender; verb.isIrregular = false;
    verb.usageLabels = ["VULGAR"];
    verb.senses[0].usageLabels = ["VULGAR"];
    verb.senses[0].translations[0].usageLabels = ["VULGAR"];
    verb.conjugations = [{ form: "bebo", mood: "indicative", tense: "present", person: "first", number: "singular", usageRegion: "BRAZIL", description: null }];
    const entries = [house, fixtureEntry("pt-avó-noun", "avó"), fixtureEntry("pt-avô-noun", "avô"),
      fixtureEntry("pt-lama-noun", "lama"), fixtureEntry("pt-lama-noun-common", "lama"), verb];
    const directory = await fixture(entries);
    const run = (mode: "import" | "verify" | "update" = "import") => runImport({ directory, mode }, connectionString);
    await t.test("enum drift is rejected before writes with an actionable migration error", async () => {
      await sql.query(`ALTER TYPE "UsageLabel" RENAME VALUE 'VULGAR' TO 'IMPORT_TEST_MISSING_VULGAR'`);
      try {
        await assert.rejects(run(), (e: unknown) => e instanceof ImportFailure
          && e.summary?.inserted === 0 && /UsageLabel.VULGAR.*db:migrate:deploy/.test(e.message));
        assert.equal(await prisma.lemma.count(), 0);
      } finally {
        await sql.query(`ALTER TYPE "UsageLabel" RENAME VALUE 'IMPORT_TEST_MISSING_VULGAR' TO 'VULGAR'`);
      }
    });
    await t.test("invalid source data fails before any database writes and all shards are checked", async () => {
      const invalid = structuredClone(entries); invalid[0].forms![0].form = "bad\0form";
      await writeFixture(directory, invalid);
      await assert.rejects(run(), (e: unknown) => e instanceof ImportFailure
        && e.summary?.files.length === 100 && e.summary.inserted === 0 && /NUL/.test(e.message));
      assert.equal(await prisma.lemma.count(), 0);
      await writeFixture(directory, entries);
    });
    await t.test("imports exact content, separate homographs, accents and conjugation metadata", async () => {
      const result = await run();
      assert.equal(result.inserted, 6); assert.equal(result.verified, 6); assert.equal(result.mismatches, 0);
      const accents = await prisma.lemma.findMany({ where: { text: { in: ["avó", "avô"] } } });
      assert.equal(new Set(accents.map((r) => r.id)).size, 2);
      assert.equal(await prisma.lemma.count({ where: { text: "lama" } }), 2);
      const form = await prisma.conjugationForm.findFirstOrThrow();
      assert.equal(form.usageRegion, "BRAZIL"); assert.equal(form.description, null);
      const sense = await prisma.definition.findUniqueOrThrow({ where: { sourceKey: house.senses[0].key }, include: { translations: true } });
      assert.equal(sense.textPt, "Uma habitação."); assert.deepEqual(sense.usageLabels, ["INFORMAL"]);
      assert.equal(sense.translations[0].context, "dwelling"); assert.equal(sense.translations[0].targetLemmaId, null);
      const vulgar = await prisma.lemma.findUniqueOrThrow({ where: { sourceKey: verb.key }, include: graphInclude });
      assert.deepEqual(vulgar.usageLabels, ["VULGAR"]);
      assert.deepEqual(vulgar.definitions[0].usageLabels, ["VULGAR"]);
      assert.deepEqual(vulgar.definitions[0].translations[0].usageLabels, ["VULGAR"]);
    });
    const original = await prisma.lemma.findUniqueOrThrow({ where: { sourceKey: house.key }, include: graphInclude });
    await prisma.lemma.update({ where: { id: original.id }, data: { slug: "existing-house-url" } });
    await prisma.lemmaImage.create({ data: { lemmaId: original.id, url: "/house.png", altTextEn: "A house" } });
    const unrelated = await prisma.lemma.create({ data: {
      sourceKey: "another-source:entry", text: "unrelated", normalizedText: "unrelated", language: "EN", partOfSpeech: "NOUN", slug: "unrelated-noun",
      definitions: { create: { sourceKey: "another-source:sense", textEn: "Unrelated.", textPt: "Sem relação.", order: 1,
        translations: { create: { text: "casa", normalizedText: "casa", language: "PT", order: 1, targetLemmaId: original.id } } } },
    } });
    const unrelatedSnapshot = await prisma.lemma.findUniqueOrThrow({ where: { id: unrelated.id }, include: graphInclude });
    await t.test("unchanged reruns preserve every ID and timestamp and ignore unrelated entries", async () => {
      const before = await prisma.lemma.findMany({ orderBy: { id: "asc" }, include: graphInclude });
      const result = await run();
      assert.equal(result.inserted, 0); assert.equal(result.unchanged, 6); assert.equal(result.updated, 0);
      assert.deepEqual(await prisma.lemma.findMany({ orderBy: { id: "asc" }, include: graphInclude }), before);
      assert.equal((await run("verify")).verified, 6);
    });
    const changed = structuredClone(entries);
    changed[0].senses[0].examples[0].english = "The house is big.";
    changed[0].senses.pop(); changed[0].forms = [];
    const added = fixtureEntry("pt-nova-noun", "nova");
    await writeFixture(directory, [...changed, added]);
    await t.test("preflight refuses changed content before inserting any missing entries", async () => {
      await assert.rejects(run(), (e: unknown) => e instanceof ImportFailure && e.summary?.inserted === 0 && /existing entries differ/.test(e.message));
      assert.equal(await prisma.lemma.findUnique({ where: { sourceKey: added.key } }), null);
      await assert.rejects(run("verify"), (e: unknown) => e instanceof ImportFailure && e.summary?.mismatches === 2);
    });
    await t.test("explicit updates remove obsolete children and retain lemma/sense identity, images and incoming links", async () => {
      const result = await run("update"); assert.equal(result.updated, 1); assert.equal(result.inserted, 1);
      const updated = await prisma.lemma.findUniqueOrThrow({ where: { sourceKey: house.key }, include: { ...graphInclude, image: true } });
      assert.equal(updated.id, original.id); assert.equal(updated.slug, "existing-house-url");
      assert.equal(updated.definitions.length, 1); assert.equal(updated.aliases.length, 0);
      assert.equal(updated.definitions[0].id, original.definitions.find((s) => s.sourceKey === house.senses[0].key)!.id);
      assert.equal(updated.definitions[0].examples[0].english, "The house is big.");
      assert.equal(updated.image!.url, "/house.png");
      assert.deepEqual(await prisma.lemma.findUnique({ where: { id: unrelated.id }, include: graphInclude }), unrelatedSnapshot);
    });
    await t.test("verification detects persisted corruption even when counts are unchanged", async () => {
      const example = await prisma.exampleSentence.findFirstOrThrow({ where: { definition: { sourceKey: house.senses[0].key } } });
      await prisma.exampleSentence.update({ where: { id: example.id }, data: { portuguese: "Corrupted content." } });
      await assert.rejects(run("verify"), /examples/);
      await assert.rejects(run(), /existing entries differ/);
      assert.equal((await run("update")).updated, 1);
    });
    await t.test("updates can add senses, examples and regional conjugation variants", async () => {
      const expanded = structuredClone(changed);
      expanded[0].senses.push({ ...structuredClone(expanded[0].senses[0]), key: `${house.key}-sense-new`, order: 3 });
      expanded[5].conjugations!.push({ form: "bebes", mood: "indicative", tense: "present", person: "second", number: "singular", usageRegion: "PORTUGAL" });
      await writeFixture(directory, [...expanded, added]);
      const result = await run("update"); assert.equal(result.updated, 2);
      assert.equal(await prisma.definition.count({ where: { sourceKey: `${house.key}-sense-new` } }), 1);
      assert.equal(await prisma.conjugationForm.count({ where: { lemma: { sourceKey: verb.key } } }), 2);
      await writeFixture(directory, [...changed, added]);
      assert.equal((await run("update")).updated, 2);
    });
    await t.test("unassigned slug owners and borrowed sense keys cause conflicts without writes", async () => {
      const collision = fixtureEntry("pt-collision-noun");
      await prisma.lemma.create({ data: { text: "other", normalizedText: "other", language: "PT", partOfSpeech: "NOUN", slug: "collision-noun" } });
      await writeFixture(directory, [collision]);
      await assert.rejects(run("update"), /slug.*belongs to/);
      assert.equal(await prisma.lemma.findUnique({ where: { sourceKey: collision.key } }), null);
      const borrowed = fixtureEntry("pt-borrowed-noun"); borrowed.senses[0].key = "another-source:sense";
      await writeFixture(directory, [borrowed]); await assert.rejects(run("update"), /sense key belongs/);
      assert.equal(await prisma.lemma.findUnique({ where: { sourceKey: borrowed.key } }), null);
    });
    await t.test("a second importer cannot run while the advisory lock is held", async () => {
      await writeFixture(directory, [changed[0]]);
      await sql.query("SELECT pg_advisory_lock($1, $2)", [...IMPORT_LOCK]);
      try { await assert.rejects(run(), /Another dictionary importer/); }
      finally { await sql.query("SELECT pg_advisory_unlock($1, $2)", [...IMPORT_LOCK]); }
    });
    await t.test("a failed batch rolls back completely and reruns resume from committed content", async () => {
      const batch = Array.from({ length: 101 }, (_, i) => fixtureEntry(`pt-batch-${i}-noun`, `batch ${i}`));
      batch[100].forms![0].form = "force-rollback";
      await writeFixture(directory, batch);
      await sql.query(`CREATE FUNCTION reject_import_test_alias() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN IF NEW.term = 'force-rollback' THEN RAISE EXCEPTION 'test forced rollback'; END IF; RETURN NEW; END $$`);
      await sql.query('CREATE TRIGGER reject_import_test_alias BEFORE INSERT ON "SearchAlias" FOR EACH ROW EXECUTE FUNCTION reject_import_test_alias()');
      try {
        await assert.rejects(run(), (e: unknown) => e instanceof ImportFailure && e.summary?.inserted === 100 && e.summary.lastCommittedBatch !== null);
        assert.equal(await prisma.lemma.count({ where: { sourceKey: { startsWith: "pt-batch-" } } }), 100);
        assert.equal(await prisma.lemma.findUnique({ where: { sourceKey: batch[100].key } }), null);
        assert.equal(await prisma.definition.count({ where: { sourceKey: batch[100].senses[0].key } }), 0);
        const before = await prisma.lemma.findUniqueOrThrow({ where: { id: original.id }, include: graphInclude });
        const invalidUpdate = structuredClone(changed[0]); invalidUpdate.forms = [{ form: "force-rollback" }];
        invalidUpdate.notes = "This update must roll back.";
        await writeFixture(directory, [invalidUpdate]);
        await assert.rejects(run("update"), ImportFailure);
        assert.deepEqual(await prisma.lemma.findUnique({ where: { id: original.id }, include: graphInclude }), before);
        await writeFixture(directory, batch);
      } finally {
        await sql.query('DROP TRIGGER reject_import_test_alias ON "SearchAlias"');
        await sql.query("DROP FUNCTION reject_import_test_alias()");
      }
      const resumed = await run();
      assert.equal(resumed.inserted, 1); assert.equal(resumed.unchanged, 100); assert.equal(resumed.verified, 101);
      assert.ok(await prisma.lemma.findUnique({ where: { id: original.id } }), "Absent source lemmas are never pruned");
    });
    await t.test("bulk inserts preserve more than 1000 identical forms and unordered collections", async () => {
      const large = fixtureEntry("pt-large-noun");
      large.forms = Array.from({ length: 1001 }, () => ({ form: "large", formKind: "INFLECTION" }));
      await writeFixture(directory, [large]);
      assert.equal((await run()).verified, 1);
      assert.equal(await prisma.searchAlias.count({ where: { lemma: { sourceKey: large.key } } }), 1001);
      assert.equal((await run()).unchanged, 1);
    });
    await t.test("lemma contraction parts round-trip, update and clear with sense content retained", async () => {
      const contraction = fixtureEntry("pt-pelo-contraction", "pelo");
      contraction.partOfSpeech = "CONTRACTION"; delete contraction.gender;
      contraction.contractionParts = ["per", "o"];
      const directory = await fixture([contraction]);
      const run = (mode: "import" | "verify" | "update" = "import") => runImport({ directory, mode }, connectionString);
      assert.equal((await run()).verified, 1);
      const read = () => prisma.lemma.findUniqueOrThrow({ where: { sourceKey: contraction.key } });
      const original = await read();
      const originalSense = await prisma.definition.findUniqueOrThrow({ where: { sourceKey: contraction.senses[0].key } });
      assert.deepEqual(original.contractionParts, ["per", "o"]);
      assert.equal((await run()).unchanged, 1);

      contraction.contractionParts = ["por", "o"];
      await writeFixture(directory, [contraction]);
      await assert.rejects(run(), /existing entries differ/);
      assert.equal((await run("update")).updated, 1);
      assert.equal((await read()).id, original.id);
      assert.deepEqual((await read()).contractionParts, ["por", "o"]);
      await prisma.lemma.update({ where: { id: original.id }, data: { contractionParts: ["o", "por"] } });
      await assert.rejects(run("verify"), /contractionParts/);
      assert.equal((await run("update")).verified, 1);

      delete contraction.contractionParts;
      await writeFixture(directory, [contraction]);
      assert.equal((await run("update")).updated, 1);
      assert.deepEqual((await read()).contractionParts, []);
      contraction.contractionParts = [];
      await writeFixture(directory, [contraction]);
      assert.equal((await run()).unchanged, 1);
      assert.equal((await run("verify")).verified, 1);
      assert.deepEqual(await prisma.definition.findUniqueOrThrow({ where: { id: originalSense.id } }), originalSense);
    });
    await t.test("moving breakdowns to lemmas preserves definitions and canonicalizes pelo", async () => {
      await sql.query('CREATE SCHEMA contraction_move_test');
      try {
        await sql.query('SET search_path TO contraction_move_test');
        await sql.query(`
          CREATE TABLE "Lemma" (id TEXT PRIMARY KEY, text TEXT, language TEXT, "partOfSpeech" TEXT);
          CREATE TABLE "Definition" (id TEXT PRIMARY KEY, "lemmaId" TEXT, "order" INTEGER, text TEXT, "contractionParts" TEXT[] DEFAULT ARRAY[]::TEXT[]);
          INSERT INTO "Lemma" VALUES ('do', 'do', 'PT', 'CONTRACTION'), ('pelo', 'pelo', 'PT', 'CONTRACTION'), ('empty', 'empty', 'PT', 'CONTRACTION'), ('noun', 'noun', 'PT', 'NOUN');
          INSERT INTO "Definition" VALUES
            ('do-1', 'do', 1, 'Original article sense.', ARRAY['de','o']),
            ('do-2', 'do', 2, 'Original pronoun sense.', ARRAY['de','o']),
            ('pelo-1', 'pelo', 1, 'Historical per with o.', ARRAY['per','o']),
            ('pelo-2', 'pelo', 2, 'Modern por with o.', ARRAY['por','o']),
            ('empty-1', 'empty', 1, 'No breakdown.', ARRAY[]::TEXT[]),
            ('noun-1', 'noun', 1, 'Not a contraction.', ARRAY[]::TEXT[]);
        `);
        const original = await sql.query('SELECT id, "lemmaId", "order", text FROM "Definition" ORDER BY id');
        await sql.query(await readFile('prisma/migrations/20261116010000_move_contraction_parts_to_lemma/migration.sql', 'utf8'));
        assert.deepEqual((await sql.query('SELECT id, "contractionParts" FROM "Lemma" ORDER BY id')).rows, [
          { id: 'do', contractionParts: ['de', 'o'] },
          { id: 'empty', contractionParts: [] },
          { id: 'noun', contractionParts: [] },
          { id: 'pelo', contractionParts: ['por', 'o'] },
        ]);
        assert.deepEqual((await sql.query('SELECT id, "lemmaId", "order", text FROM "Definition" ORDER BY id')).rows, original.rows);
        assert.equal((await sql.query("SELECT count(*)::int AS count FROM information_schema.columns WHERE table_schema='contraction_move_test' AND table_name='Definition' AND column_name='contractionParts'")).rows[0].count, 0);
      } finally {
        await sql.query('ROLLBACK');
        await sql.query('SET search_path TO public');
        await sql.query('DROP SCHEMA contraction_move_test CASCADE');
      }
    });
  } finally {
    await Promise.allSettled([prisma.$disconnect(), sql.end()]);
    await Promise.all(directories.map((dir) => rm(dir, { recursive: true, force: true })));
  }
});
