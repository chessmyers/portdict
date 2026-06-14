import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Language, PartOfSpeech } from "@prisma/client";
import {
  conjugationDedupeKey,
  exampleDedupeKey,
  inflectedFormDedupeKey,
  lexemeDedupeKey,
  normalizeDedupeText,
  resolveImportQuality,
  shouldReplaceByQuality,
  translationDedupeKey,
} from "@/scripts/import/dedupe";
import type { SourceAttribution } from "@/scripts/import/types";

const importedSource: SourceAttribution = {
  sourceId: "wiktionary",
  name: "Wiktionary",
  attribution: "Wiktionary contributors.",
  confidence: 60,
  sourceQuality: 70,
};

describe("import dedupe utilities", () => {
  it("normalizes text for duplicate detection", () => {
    assert.equal(normalizeDedupeText("  ÁGUA   fria "), "agua fria");
  });

  it("builds stable lexeme keys from normalized text", () => {
    assert.equal(
      lexemeDedupeKey({
        text: "Água",
        language: Language.PT,
        partOfSpeech: PartOfSpeech.NOUN,
      }),
      lexemeDedupeKey({
        text: "agua",
        language: Language.PT,
        partOfSpeech: PartOfSpeech.NOUN,
      }),
    );
  });

  it("builds stable keys for forms, translations, examples, and conjugations", () => {
    assert.equal(
      inflectedFormDedupeKey({
        lemmaId: "lemma-1",
        form: "Casas",
        language: Language.PT,
      }),
      inflectedFormDedupeKey({
        lemmaId: "lemma-1",
        form: " casas ",
        language: Language.PT,
      }),
    );
    assert.equal(
      translationDedupeKey({
        sourceLemmaId: "lemma-1",
        definitionId: "definition-1",
        text: "House",
        language: Language.EN,
      }),
      translationDedupeKey({
        sourceLemmaId: "lemma-1",
        definitionId: "definition-1",
        text: " house ",
        language: Language.EN,
      }),
    );
    assert.equal(
      exampleDedupeKey({
        definitionId: "definition-1",
        translationId: "translation-1",
        portuguese: "A casa é grande.",
        english: "The house is big.",
      }),
      exampleDedupeKey({
        definitionId: "definition-1",
        translationId: "translation-1",
        portuguese: " A casa e grande. ",
        english: "the  house is big.",
      }),
    );
    assert.equal(
      conjugationDedupeKey({
        lemmaId: "lemma-1",
        form: "Bebíamos",
        mood: "Indicative",
        tense: "Imperfect",
        person: "First",
        number: "Plural",
      }),
      conjugationDedupeKey({
        lemmaId: "lemma-1",
        form: " bebiamos ",
        mood: "indicative",
        tense: "imperfect",
        person: "first",
        number: "plural",
      }),
    );
  });

  it("gives manual override rows default top priority", () => {
    const manual = resolveImportQuality(
      {
        sourceId: "manual-overrides",
        name: "Manual overrides",
        attribution: "Curated.",
      },
      {},
    );

    assert.equal(manual.isManualOverride, true);
    assert.equal(manual.confidence, 100);
    assert.equal(manual.sourceQuality, 100);
  });

  it("keeps curated rows over lower-quality imports", () => {
    const imported = resolveImportQuality(importedSource, {});
    const manual = resolveImportQuality(
      {
        sourceId: "manual-overrides",
        name: "Manual overrides",
        attribution: "Curated.",
      },
      {},
    );

    assert.equal(shouldReplaceByQuality(manual, imported), false);
    assert.equal(shouldReplaceByQuality(imported, manual), true);
  });
});
