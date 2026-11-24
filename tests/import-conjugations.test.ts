import assert from "node:assert/strict";
import { test } from "node:test";
import { conjugationFields } from "../scripts/import/content";
import { parseEntries } from "../scripts/import/validation";
import { fixtureEntry } from "./helpers/import-fixtures";

const slot = { mood: "indicative", tense: "present", person: "first", number: "singular" };
const verb = fixtureEntry("pt-ressarcir-verb", "ressarcir");
verb.partOfSpeech = "VERB";
delete verb.gender;

test("defective conjugation slots are omitted from the database projection", () => {
  const [parsed] = parseEntries([{
    ...verb,
    conjugations: [
      { ...slot, mood: "subjunctive", isDefective: true },
      { ...slot, form: "ressarço" },
    ],
  }], "dictionary.json");

  assert.deepEqual(conjugationFields(parsed).map(({ form, normalizedForm }) => ({ form, normalizedForm })), [
    { form: "ressarço", normalizedForm: "ressarco" },
  ]);
});

test("conjugation validation rejects placeholders and malformed defective slots", () => {
  const parse = (conjugation: object) => parseEntries([{ ...verb, conjugations: [conjugation] }], "dictionary.json");

  assert.throws(() => parse({ ...slot, form: "–" }), /\.conjugations\[0\]\.form: must have a nonempty normalized form/);
  assert.throws(() => parse({ ...slot, form: "ressarço", isDefective: true }), /\.form: must be omitted/);
  assert.throws(() => parse({ ...slot, isDefective: false }), /\.isDefective: must be true/);
  assert.throws(() => parse({ ...slot, tense: null, isDefective: true }), /\.tense: must be a nonempty string/);
  assert.throws(() => parse(slot), /\.form: must be a nonempty string/);
});
