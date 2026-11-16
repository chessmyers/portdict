import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Gender, Language, PartOfSpeech } from "@prisma/client";
import {
  generateWordSummary,
  generateWordSummaryParts,
} from "@/lib/dictionary/word-summary";

const baseInput = {
  language: Language.PT,
  lemma: "casa",
  gender: null,
  isIrregular: null,
  translations: [],
};

describe("generateWordSummary", () => {
  it("identifies complete translations separately from summary text and punctuation", () => {
    const parts = generateWordSummaryParts({
      ...baseInput,
      lemma: "beber",
      partOfSpeech: PartOfSpeech.VERB,
      translations: [" drink ", "to toast", "", "absorb"],
    });

    assert.deepEqual(
      parts.filter(({ type }) => type === "element").map(({ value }) => value),
      ["to drink", "to toast", "to absorb"],
    );
    assert.equal(
      parts.map(({ value }) => value).join(""),
      "Verb meaning to drink, to toast, or to absorb.",
    );
  });

  it("has no translation elements when translations are blank", () => {
    assert.deepEqual(
      generateWordSummaryParts({
        ...baseInput,
        partOfSpeech: PartOfSpeech.NOUN,
        translations: [" "],
      }),
      [
        { type: "literal", value: "Noun" },
        { type: "literal", value: "." },
      ],
    );
  });

  it("describes regular Portuguese verbs with their ending and translation", () => {
    assert.equal(
      generateWordSummary({
        ...baseInput,
        lemma: "comer",
        partOfSpeech: PartOfSpeech.VERB,
        isIrregular: false,
        translations: ["eat"],
      }),
      "Regular -er verb meaning to eat.",
    );
  });

  it("does not invent a conjugation class for English verbs", () => {
    assert.equal(
      generateWordSummary({
        ...baseInput,
        language: Language.EN,
        lemma: "eat",
        partOfSpeech: PartOfSpeech.VERB,
        isIrregular: true,
        translations: ["comer"],
      }),
      "Irregular verb meaning comer.",
    );
  });

  it("includes gender in noun summaries", () => {
    assert.equal(
      generateWordSummary({
        ...baseInput,
        partOfSpeech: PartOfSpeech.NOUN,
        gender: Gender.FEMININE,
        translations: ["house"],
      }),
      "Feminine noun meaning house.",
    );
  });

  it("labels common-gender nouns clearly", () => {
    assert.equal(
      generateWordSummary({
        ...baseInput,
        lemma: "estudante",
        partOfSpeech: PartOfSpeech.NOUN,
        gender: Gender.COMMON,
        translations: ["student"],
      }),
      "Masculine or Feminine noun meaning student.",
    );
  });

  it("uses the same grammatical fallback for every other part of speech", () => {
    const expectedLabels: Record<PartOfSpeech, string> = {
      NOUN: "Noun meaning translation.",
      VERB: "Verb meaning to translation.",
      ADJECTIVE: "Adjective meaning translation.",
      ADVERB: "Adverb meaning translation.",
      CONJUNCTION: "Conjunction meaning translation.",
      PREPOSITION: "Preposition meaning translation.",
      PRONOUN: "Pronoun meaning translation.",
      INTERJECTION: "Interjection meaning translation.",
      CONTRACTION: "Contraction meaning translation.",
    };

    for (const partOfSpeech of Object.values(PartOfSpeech)) {
      assert.equal(
        generateWordSummary({
          ...baseInput,
          partOfSpeech,
          translations: ["translation"],
        }),
        expectedLabels[partOfSpeech],
      );
    }
  });

  it("omits the meaning clause when no translation is available", () => {
    assert.equal(
      generateWordSummary({
        ...baseInput,
        partOfSpeech: PartOfSpeech.ADVERB,
      }),
      "Adverb.",
    );
  });

  it("lists three or more meanings with commas and a final or", () => {
    assert.equal(
      generateWordSummary({
        ...baseInput,
        partOfSpeech: PartOfSpeech.NOUN,
        gender: Gender.MASCULINE,
        translations: ["heart", "color", "character"],
      }),
      "Masculine noun meaning heart, color, or character.",
    );
  });

  it("joins two meanings with or", () => {
    assert.equal(
      generateWordSummary({
        ...baseInput,
        partOfSpeech: PartOfSpeech.NOUN,
        translations: ["house", "home"],
      }),
      "Noun meaning house or home.",
    );
  });

  it("formats every Portuguese verb meaning without repeating to", () => {
    assert.equal(
      generateWordSummary({
        ...baseInput,
        lemma: "comer",
        partOfSpeech: PartOfSpeech.VERB,
        isIrregular: false,
        translations: ["eat", "to consume", "have a meal"],
      }),
      "Regular -er verb meaning to eat, to consume, or to have a meal.",
    );
  });
});
