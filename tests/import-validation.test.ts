import assert from "node:assert/strict";
import { rm, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { describe, it } from "node:test";
import { parseArguments, redactError } from "../scripts/import/cli";
import { entryBatches, validateDirectory } from "../scripts/import/files";
import { entrySlug, parseEntries } from "../scripts/import/validation";
import { runImport } from "../scripts/import/runner";
import { fixtureDirectory, fixtureEntry, writeFixture } from "./helpers/import-fixtures";

describe("finished dictionary validation", () => {
  it("preserves source strings, metadata, and nullable conjugation coordinates", () => {
    const entry = fixtureEntry("pt-águar-verb", " águar ");
    entry.partOfSpeech = "VERB"; delete entry.gender; entry.isIrregular = true;
    entry.conjugations = [{ form: "águo", mood: "indicative", tense: "present", person: null, number: null, description: null, usageRegion: "BRAZIL" }];
    const result = parseEntries([entry], "test.json")[0];
    assert.equal(result.text, " águar ");
    assert.equal(result.conjugations![0].description, null);
    assert.equal(entrySlug(result), "águar-verb");
    assert.deepEqual(result.senses[0], { ...entry.senses[0] });
  });
  it("accepts optional, empty, repeated, and ordered contraction parts", () => {
    const entry = fixtureEntry("pt-do-contraction", "do");
    entry.partOfSpeech = "CONTRACTION"; delete entry.gender;
    for (const parts of [undefined, [], ["de", "o"], ["a", "a"], ["em", "aquela", "outra"]]) {
      entry.contractionParts = parts;
      if (parts === undefined) delete entry.contractionParts;
      assert.deepEqual(parseEntries([entry], "test.json")[0].contractionParts, parts);
    }
    const noun = fixtureEntry(); noun.contractionParts = [];
    assert.deepEqual(parseEntries([noun], "test.json")[0].contractionParts, []);
  });

  it("rejects invalid breakdowns and populated parts on other parts of speech", () => {
    for (const parts of [null, "de + o", ["de"], ["de", " "], ["de", 1], ["de", "o\0"]]) {
      const entry = fixtureEntry("pt-do-contraction", "do");
      entry.partOfSpeech = "CONTRACTION"; delete entry.gender;
      Object.assign(entry, { contractionParts: parts });
      assert.throws(() => parseEntries([entry], "test.json"), /contractionParts/);
    }
    const noun = fixtureEntry(); noun.contractionParts = ["de", "o"];
    assert.throws(() => parseEntries([noun], "test.json"), /contractionParts: is only valid for contractions/);
  });

  it("rejects the old sense-level contraction field rather than silently ignoring it", () => {
    const entry = fixtureEntry("pt-do-contraction", "do");
    entry.partOfSpeech = "CONTRACTION"; delete entry.gender;
    Object.assign(entry.senses[0], { contractionParts: ["de", "o"] });
    assert.throws(() => parseEntries([entry], "test.json"), /senses\[0\]\.contractionParts: unknown field/);
  });

  it("reports precise locations for invalid and unknown fields", () => {
    const changes: Array<[(e: Record<string, unknown>) => void, RegExp]> = [
      [(e) => { e.source = "old-source"; }, /test.json\[0\]\.source: unknown field/],
      [(e) => { e.gender = "VARIABLE"; }, /pt-casa-noun.*gender/],
      [(e) => { e.text = " "; }, /\.text: must be a nonempty string/],
      [(e) => { e.isIrregular = false; }, /isIrregular/],
      [(e) => { e.senses = []; }, /senses: must be a nonempty array/],
      [(e) => { e.text = "bad\0text"; }, /must not contain NUL/],
    ];
    for (const [change, expected] of changes) {
      const entry = structuredClone(fixtureEntry()) as unknown as Record<string, unknown>;
      change(entry); assert.throws(() => parseEntries([entry], "test.json"), expected);
    }
    const entry = fixtureEntry();
    entry.senses[0].translations.push({ ...entry.senses[0].translations[0] });
    assert.throws(() => parseEntries([entry], "test.json"), /duplicate order/);
    entry.senses[0].translations.pop(); entry.senses[0].examples[0].english = "";
    assert.throws(() => parseEntries([entry], "test.json"), /examples\[0\]\.english/);
    entry.senses[0].examples = []; assert.throws(() => parseEntries([entry], "test.json"), /examples/);
  });
  it("preserves accented and homograph slugs and rejects unsafe keys", () => {
    assert.notEqual(entrySlug(fixtureEntry("pt-avó-noun")), entrySlug(fixtureEntry("pt-avô-noun")));
    assert.notEqual(entrySlug(fixtureEntry("pt-lama-noun")), entrySlug(fixtureEntry("pt-lama-noun-common")));
    for (const key of ["en-casa-noun", "pt-bad/slug", "pt-bad%2fslug", `pt-${"x".repeat(161)}`]) {
      assert.throws(() => parseEntries([fixtureEntry(key)], "test.json"), /key/);
    }
  });
  it("requires exactly 100 shards, detects global duplicates and changed files", async () => {
    const directory = await fixtureDirectory([fixtureEntry()]);
    try {
      const manifest = await validateDirectory(directory);
      assert.equal(manifest.files.length, 100);
      assert.deepEqual(manifest.counts, { lemmas: 1, senses: 1, translations: 1, examples: 1, forms: 1, conjugations: 0 });
      await writeFixture(directory, [fixtureEntry()], 2);
      await assert.rejects(validateDirectory(directory), /duplicate entry key/);
      const other = fixtureEntry("pt-outra-noun"); other.senses[0].key = fixtureEntry().senses[0].key;
      await writeFixture(directory, [other], 2);
      await assert.rejects(validateDirectory(directory), /duplicate sense key/);
      await writeFixture(directory, [], 2);
      await writeFixture(directory, [fixtureEntry("pt-outra-noun")]);
      await assert.rejects(async () => { for await (const batch of entryBatches(manifest)) void batch; }, /changed after validation/);
      await writeFile(path.join(directory, "extra.json"), "[]");
      await assert.rejects(validateDirectory(directory), /Unexpected JSON files: extra.json/);
      await unlink(path.join(directory, "complete_dictionary_100.json"));
      await assert.rejects(validateDirectory(directory), /Missing: complete_dictionary_100.json/);
    } finally { await rm(directory, { recursive: true, force: true }); }
  });
  it("dry-run requires no database connection", async () => {
    const directory = await fixtureDirectory([fixtureEntry()]);
    try {
      const summary = await runImport({ directory, mode: "dry-run" }, undefined);
      assert.equal(summary.status, "success"); assert.equal(summary.inserted, 0);
      assert.equal(summary.counts.lemmas, 1); assert.equal(summary.files[0].sha256.length, 64);
    } finally { await rm(directory, { recursive: true, force: true }); }
  });
  it("reports errors across all shards with source counts and zero writes", async () => {
    const bad = fixtureEntry(); bad.forms![0].form = "bad\0form";
    const directory = await fixtureDirectory([bad]);
    try {
      const other = fixtureEntry("pt-other-noun"); other.senses[0].examples[0].english = "";
      await writeFixture(directory, [other], 100);
      await assert.rejects(runImport({ directory, mode: "dry-run" }, undefined), (e: unknown) => {
        const error = e as { summary?: { files: unknown[]; counts: { lemmas: number }; inserted: number; mismatches: number; status: string } };
        assert.equal(error.summary?.status, "failed"); assert.equal(error.summary?.files.length, 100);
        assert.equal(error.summary?.counts.lemmas, 2); assert.equal(error.summary?.inserted, 0);
        assert.equal(error.summary?.mismatches, 2); return true;
      });
    } finally { await rm(directory, { recursive: true, force: true }); }
  });
});
describe("importer CLI", () => {
  it("accepts four modes and rejects ambiguous arguments", () => {
    assert.deepEqual(parseArguments(["data"]), { directory: "data", mode: "import" });
    for (const mode of ["dry-run", "verify", "update"]) assert.equal(parseArguments([`--${mode}`, "data"]).mode, mode);
    for (const args of [[], ["--verify"], ["a", "b"], ["a", "--replace-source"], ["a", "--update", "--verify"], ["a", "--verify", "--verify"]]) {
      assert.throws(() => parseArguments(args));
    }
  });
  it("redacts URLs and encoded or decoded passwords", () => {
    const url = "postgresql://user:private%21@localhost/db";
    const result = redactError(`${url} private! private%21 postgresql://other:secret@server/db`, url);
    assert.equal(result.includes("private"), false); assert.equal(result.includes("secret"), false);
  });
});
