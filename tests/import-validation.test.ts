import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseNormalizedLexicalDataset } from "@/scripts/import/validation";

const dataset = {
  schemaVersion: 1,
  source: {
    sourceId: "test-source",
    name: "Test source",
    attribution: "Test data.",
  },
  lexemes: [
    {
      key: "pt-casa-noun",
      text: "casa",
      language: "PT",
      partOfSpeech: "NOUN",
      senses: [
        {
          key: "dwelling",
          definitionEn: "A place where someone lives.",
          definitionPt: "Um lugar onde alguém mora.",
          translations: [
            {
              text: "house",
              language: "EN",
              examples: [
                {
                  portuguese: "A casa e tranquila.",
                  english: "The house is quiet.",
                },
              ],
            },
          ],
        },
      ],
    },
  ],
};

describe("normalized import validation", () => {
  it("accepts translations with a Portuguese-English example pair", () => {
    assert.doesNotThrow(() => parseNormalizedLexicalDataset(dataset));
  });

  it("rejects translations without a bilingual example", () => {
    const withoutExamples = structuredClone(dataset);
    withoutExamples.lexemes[0].senses[0].translations[0].examples = [];

    assert.throws(
      () => parseNormalizedLexicalDataset(withoutExamples),
      /must contain at least one Portuguese-English example pair/,
    );
  });

  it("requires both English and Portuguese definitions", () => {
    const withoutPortugueseDefinition = structuredClone(dataset);
    delete (
      withoutPortugueseDefinition.lexemes[0].senses[0] as {
        definitionPt?: string;
      }
    ).definitionPt;

    assert.throws(
      () => parseNormalizedLexicalDataset(withoutPortugueseDefinition),
      /definitionPt must be a non-empty string/,
    );
  });
});
