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
          definition: "A place where someone lives.",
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
});
