import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { differencePaths, entryMatches, expectedContent, multiset, storedContent, type StoredEntry } from "../scripts/import/content";
import { fixtureEntry } from "./helpers/import-fixtures";

function storedFixture(): StoredEntry {
  const content = expectedContent(fixtureEntry());
  return {
    ...content.lemma, id: "lemma-id", createdAt: new Date(0), updatedAt: new Date(0),
    aliases: content.aliases.map((f) => ({ ...f, id: "alias-id", lemmaId: "lemma-id", createdAt: new Date(0) })),
    conjugations: [],
    definitions: content.definitions.map((s) => ({
      ...s, id: "sense-id", lemmaId: "lemma-id", createdAt: new Date(0),
      translations: s.translations.map((t) => ({ ...t, id: "translation-id", definitionId: "sense-id", targetLemmaId: null, createdAt: new Date(0) })),
      examples: s.examples.map((e) => ({ ...e, id: "example-id", definitionId: "sense-id", createdAt: new Date(0) })),
    })),
  };
}
describe("import content comparison", () => {
  it("compares all dictionary fields while ignoring IDs, timestamps and target links", () => {
    const stored = storedFixture();
    assert.equal(entryMatches(fixtureEntry(), stored), true);
    stored.id = "different"; stored.updatedAt = new Date();
    stored.definitions[0].translations[0].targetLemmaId = "external-link";
    assert.equal(entryMatches(fixtureEntry(), stored), true);
    stored.definitions[0].examples[0].english = "Changed, same row count.";
    assert.equal(entryMatches(fixtureEntry(), stored), false);
    assert.match(differencePaths(expectedContent(fixtureEntry()), storedContent(stored)).join(), /examples.*english/);
  });
  it("keeps multiplicity, explicit ordering and accent distinctions", () => {
    assert.deepEqual(multiset(["b", "a", "a"]), ["a", "a", "b"]);
    const row = storedFixture(); row.aliases.push({ ...row.aliases[0], id: "extra" });
    assert.equal(entryMatches(fixtureEntry(), row), false);
    const original = fixtureEntry(); const changed = structuredClone(original); changed.senses[0].order = 2;
    assert.notDeepEqual(expectedContent(original), expectedContent(changed));
    assert.notDeepEqual(expectedContent(fixtureEntry("pt-avó-noun", "avó")), expectedContent(fixtureEntry("pt-avô-noun", "avô")));
  });
  it("compares contraction part order, multiplicity, omission and empty arrays", () => {
    const entry = fixtureEntry(); const row = storedFixture();
    assert.deepEqual(row.contractionParts, []);
    entry.contractionParts = [];
    assert.equal(entryMatches(entry, row), true);
    entry.contractionParts = ["de", "o"];
    assert.equal(entryMatches(entry, row), false);
    row.contractionParts = ["de", "o"];
    assert.equal(entryMatches(entry, row), true);
    row.contractionParts.reverse();
    assert.equal(entryMatches(entry, row), false);
    entry.contractionParts = ["a", "a"];
    row.contractionParts = ["a", "a"];
    assert.equal(entryMatches(entry, row), true);
    delete entry.contractionParts;
    assert.equal(entryMatches(entry, row), false);
  });

  it("preserves a previously assigned slug", () => {
    const row = storedFixture(); row.slug = "existing-public-url";
    assert.equal(entryMatches(fixtureEntry(), row), true);
  });
});
