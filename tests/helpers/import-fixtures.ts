import { mkdtemp, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import type { ImportEntry } from "../../scripts/import/types";
import { shardNames } from "../../scripts/import/files";

export function fixtureEntry(key = "pt-casa-noun", text = "casa"): ImportEntry {
  return {
    key, text, language: "PT", partOfSpeech: "NOUN", gender: "FEMININE",
    notes: "Retain this note.", usageLabels: ["PORTUGAL"],
    senses: [{
      key: `${key}-sense-001`, definitionEn: "A dwelling.", definitionPt: "Uma habitação.", order: 1,
      notes: "Sense note.", usageLabels: ["INFORMAL"],
      translations: [{ text: "house", language: "EN", order: 1, context: "dwelling", usageLabels: ["RARE"] }],
      examples: [{ portuguese: "A casa é grande.", english: "The house is large." }],
    }],
    forms: [{ form: "casas", formKind: "INFLECTION", gender: "FEMININE", number: "PLURAL", description: "plural" }],
  };
}
export async function fixtureDirectory(entries: ImportEntry[]) {
  const directory = await mkdtemp(path.join(os.tmpdir(), "dictionary-import-fixture-"));
  await Promise.all(shardNames.map((name, i) => writeFile(path.join(directory, name), JSON.stringify(i === 0 ? entries : []))));
  return directory;
}
export async function writeFixture(directory: string, entries: ImportEntry[], shard = 1) {
  await writeFile(path.join(directory, shardNames[shard - 1]), JSON.stringify(entries));
}
