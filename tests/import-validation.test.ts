import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseNormalizedLexicalDataset } from "@/scripts/import/validation";

const dataset = {
  schemaVersion: 2,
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
      gender: "FEMININE",
      senses: [
        {
          key: "dwelling",
          definitionEn: "A place where someone lives.",
          definitionPt: "Um lugar onde alguém mora.",
          translations: [
            {
              text: "house",
              language: "EN",
              order: 1,
            },
          ],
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
};

describe("normalized import validation", () => {
  it("accepts abbreviation forms and preserves their kind", () => {
    const abbreviationDataset = {
      ...dataset,
      lexemes: [
        {
          key: "pt-senhor-noun",
          text: "senhor",
          language: "PT",
          partOfSpeech: "NOUN",
          forms: [{ form: "Sr.", formKind: "ABBREVIATION" }],
        },
      ],
    };

    const parsed = parseNormalizedLexicalDataset(abbreviationDataset);
    assert.equal(parsed.lexemes[0].forms?.[0].formKind, "ABBREVIATION");
  });

  it("accepts existing form kinds and forms without a kind", () => {
    const formsDataset = {
      ...dataset,
      lexemes: [
        {
          ...dataset.lexemes[0],
          forms: [
            { form: "casas", formKind: "INFLECTION" },
            { form: "casinha", formKind: "DIMINUTIVE" },
            { form: "casão", formKind: "AUGMENTATIVE" },
            { form: "casas" },
          ],
        },
        {
          key: "pt-afetivo-adjective",
          text: "afetivo",
          language: "PT",
          partOfSpeech: "ADJECTIVE",
          forms: [
            { form: "afectivo", formKind: "SPELLING_VARIANT" },
            { form: "afetivíssimo", formKind: "SUPERLATIVE" },
          ],
        },
      ],
    };

    assert.doesNotThrow(() => parseNormalizedLexicalDataset(formsDataset));
  });

  it("rejects unknown and non-string form kinds", () => {
    for (const formKind of ["UNKNOWN", "abbreviation", null, 1, ["ABBREVIATION"]]) {
      const invalidDataset = {
        ...dataset,
        lexemes: [{ ...dataset.lexemes[0], forms: [{ form: "casas", formKind }] }],
      };

      assert.throws(
        () => parseNormalizedLexicalDataset(invalidDataset),
        /forms\[0\]\.formKind must be one of/,
      );
    }
  });

  it("accepts senses with a Portuguese-English example pair", () => {
    assert.doesNotThrow(() => parseNormalizedLexicalDataset(dataset));
  });

  it("rejects senses without a bilingual example", () => {
    const withoutExamples = structuredClone(dataset);
    withoutExamples.lexemes[0].senses[0].examples = [];

    assert.throws(
      () => parseNormalizedLexicalDataset(withoutExamples),
      /must contain at least one Portuguese-English example pair/,
    );
  });

  it("requires translation examples to be placed on the sense", () => {
    const withTranslationExample = structuredClone(dataset) as unknown as {
      lexemes: Array<{
        senses: Array<{
          translations: Array<{
            examples?: Array<{ portuguese: string; english: string }>;
          }>;
        }>;
      }>;
    };
    withTranslationExample.lexemes[0].senses[0].translations[0].examples = [
      {
        portuguese: "Esta casa parece um lar.",
        english: "This house feels like a home.",
      },
    ];

    assert.throws(
      () => parseNormalizedLexicalDataset(withTranslationExample),
      /translations\[0\]\.examples must be placed on the containing sense/,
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

  it("accepts verb irregularity and translation order", () => {
    const verbDataset = structuredClone(dataset) as unknown as {
      lexemes: Array<{
        partOfSpeech: string;
        isIrregular?: boolean;
      }>;
    };
    verbDataset.lexemes[0].partOfSpeech = "VERB";
    delete (verbDataset.lexemes[0] as { gender?: string }).gender;
    verbDataset.lexemes[0].isIrregular = false;

    assert.doesNotThrow(() => parseNormalizedLexicalDataset(verbDataset));
  });

  it("rejects irregularity on non-verbs", () => {
    const nounDataset = structuredClone(dataset) as unknown as {
      lexemes: Array<{ isIrregular?: boolean }>;
    };
    nounDataset.lexemes[0].isIrregular = false;

    assert.throws(
      () => parseNormalizedLexicalDataset(nounDataset),
      /isIrregular is only valid for verbs/,
    );
  });

  it("rejects unknown gender values and gender on non-nouns", () => {
    const unknownGender = structuredClone(dataset);
    unknownGender.lexemes[0].gender = "VARIABLE";

    assert.throws(
      () => parseNormalizedLexicalDataset(unknownGender),
      /gender must be one of MASCULINE, FEMININE, COMMON/,
    );

    const adjectiveGender = structuredClone(dataset);
    adjectiveGender.lexemes[0].partOfSpeech = "ADJECTIVE";

    assert.throws(
      () => parseNormalizedLexicalDataset(adjectiveGender),
      /gender is only valid for nouns/,
    );
  });

  it("rejects invalid translation order", () => {
    const invalidOrder = structuredClone(dataset);
    invalidOrder.lexemes[0].senses[0].translations[0].order = -1;

    assert.throws(
      () => parseNormalizedLexicalDataset(invalidOrder),
      /order must be a positive integer/,
    );
  });

  it("accepts regional usage on Portuguese lemmas and senses", () => {
    const regionalDataset = structuredClone(dataset) as unknown as {
      lexemes: Array<{
        usageRegion?: string;
        senses: Array<{ usageRegion?: string }>;
      }>;
    };
    regionalDataset.lexemes[0].usageRegion = "BRAZIL";
    regionalDataset.lexemes[0].senses[0].usageRegion = "PORTUGAL";

    assert.doesNotThrow(() =>
      parseNormalizedLexicalDataset(regionalDataset),
    );
  });

  it("accepts regional usage on Portuguese translations", () => {
    const regionalDataset = structuredClone(dataset) as unknown as {
      lexemes: Array<{
        senses: Array<{
          translations: Array<{
            language: string;
            usageRegion?: string;
          }>;
        }>;
      }>;
    };
    const translation =
      regionalDataset.lexemes[0].senses[0].translations[0];
    translation.language = "PT";
    translation.usageRegion = "PORTUGAL";

    assert.doesNotThrow(() =>
      parseNormalizedLexicalDataset(regionalDataset),
    );
  });

  it("accepts usage labels on senses and translations", () => {
    const labeledDataset = structuredClone(dataset) as unknown as {
      lexemes: Array<{
        senses: Array<{
          usageLabels?: string[];
          translations: Array<{ language: string; usageLabels?: string[] }>;
        }>;
      }>;
    };
    const sense = labeledDataset.lexemes[0].senses[0];
    sense.usageLabels = ["PORTUGAL", "INFORMAL"];
    sense.translations[0].language = "PT";
    sense.translations[0].usageLabels = ["BRAZIL"];

    assert.doesNotThrow(() => parseNormalizedLexicalDataset(labeledDataset));
  });

  it("rejects unknown, duplicate, and misplaced usage labels", () => {
    const invalidDataset = structuredClone(dataset) as unknown as {
      lexemes: Array<{
        language: string;
        senses: Array<{ usageLabels?: string[] }>;
      }>;
    };
    invalidDataset.lexemes[0].senses[0].usageLabels = ["REGIONAL"];
    assert.throws(
      () => parseNormalizedLexicalDataset(invalidDataset),
      /usageLabels\[0\] must be one of/,
    );

    invalidDataset.lexemes[0].senses[0].usageLabels = ["RARE", "RARE"];
    assert.throws(
      () => parseNormalizedLexicalDataset(invalidDataset),
      /usageLabels contains duplicate RARE/,
    );

    invalidDataset.lexemes[0].language = "EN";
    invalidDataset.lexemes[0].senses[0].usageLabels = ["PORTUGAL"];
    assert.throws(
      () => parseNormalizedLexicalDataset(invalidDataset),
      /usageLabels\[0\] is only valid for Portuguese/,
    );
  });

  it("rejects unknown usage regions and labels on English content", () => {
    const unknownRegion = structuredClone(dataset) as unknown as {
      lexemes: Array<{ usageRegion?: string }>;
    };
    unknownRegion.lexemes[0].usageRegion = "GLOBAL";

    assert.throws(
      () => parseNormalizedLexicalDataset(unknownRegion),
      /usageRegion must be one of BRAZIL, PORTUGAL/,
    );

    const englishTranslation = structuredClone(dataset) as unknown as {
      lexemes: Array<{
        senses: Array<{
          translations: Array<{ usageRegion?: string }>;
        }>;
      }>;
    };
    englishTranslation.lexemes[0].senses[0].translations[0].usageRegion =
      "BRAZIL";

    assert.throws(
      () => parseNormalizedLexicalDataset(englishTranslation),
      /usageRegion is only valid for Portuguese translations/,
    );

    const englishSense = structuredClone(dataset) as unknown as {
      lexemes: Array<{
        language: string;
        senses: Array<{ usageRegion?: string }>;
      }>;
    };
    englishSense.lexemes[0].language = "EN";
    englishSense.lexemes[0].senses[0].usageRegion = "PORTUGAL";

    assert.throws(
      () => parseNormalizedLexicalDataset(englishSense),
      /usageRegion is only valid for senses of Portuguese lemmas/,
    );
  });
});
