import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Gender, Language, PartOfSpeech } from "@prisma/client";
import { generateWordSummary } from "@/lib/dictionary/word-summary";

const baseInput = {
  language: Language.PT,
  lemma: "casa",
  gender: null,
  isIrregular: null,
  primaryTranslation: null,
};

describe("generateWordSummary", () => {
  it("describes regular Portuguese verbs with their ending and translation", () => {
    assert.equal(
      generateWordSummary({
        ...baseInput,
        lemma: "comer",
        partOfSpeech: PartOfSpeech.VERB,
        isIrregular: false,
        primaryTranslation: "eat",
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
        primaryTranslation: "comer",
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
        primaryTranslation: "house",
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
        primaryTranslation: "student",
      }),
      "Common gender noun meaning student.",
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
          primaryTranslation: "translation",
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
});
