import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Language, PartOfSpeech } from "@prisma/client";
import { buildLemmaHref } from "@/lib/routes";
import { normalizeSearchTerm } from "@/lib/search/normalize";
import { resolveSearchQuery } from "@/lib/search/resolver";
import {
  rankSuggestions,
  toSuggestionResponseItem,
} from "@/lib/search/suggestions";
import type {
  SearchAliasMatch,
  SearchConjugationMatch,
  SearchDataSource,
  SearchLemma,
  SearchSuggestionCandidate,
} from "@/lib/search/types";

const beber = lemma("lemma-beber", "beber", Language.PT, PartOfSpeech.VERB);
const comer = lemma("lemma-comer", "comer", Language.PT, PartOfSpeech.VERB);
const casa = lemma("lemma-casa", "casa", Language.PT, PartOfSpeech.NOUN);
const trustedCasa = {
  ...casa,
  id: "lemma-casa-trusted",
  confidence: 95,
  sourceQuality: 90,
};
const comoAdverb = lemma(
  "lemma-como-adverb",
  "como",
  Language.PT,
  PartOfSpeech.ADVERB,
  "In what way or manner; how.",
);
const comoConjunction = lemma(
  "lemma-como-conjunction",
  "como",
  Language.PT,
  PartOfSpeech.CONJUNCTION,
  "Used to indicate a comparison, role, or manner; as or like.",
);

describe("normalizeSearchTerm", () => {
  it("trims, lowercases, collapses whitespace, and removes accents", () => {
    assert.equal(normalizeSearchTerm("  ÁGUA   Fria  "), "agua fria");
  });
});

describe("resolveSearchQuery", () => {
  it("returns a direct lemma match for exact lexemes", async () => {
    const result = await resolveSearchQuery(" BeBeR ", testSource);

    assert.equal(result.kind, "direct");
    assert.equal(result.match.lemma.text, "beber");
    assert.equal(result.normalizedQuery, "beber");
  });

  it("resolves bebo to beber with morphology metadata", async () => {
    const result = await resolveSearchQuery("bebo", testSource);

    assert.equal(result.kind, "inflected");
    assert.equal(result.redirectTo.text, "beber");
    assert.equal(result.match.matchKind, "conjugation");
    assert.deepEqual(result.match.morphology, {
      form: "bebo",
      normalizedForm: "bebo",
      mood: "indicative",
      tense: "present",
      person: "first",
      number: "singular",
      description: "eu bebo",
    });
  });

  it("resolves casas to casa through an inflected alias", async () => {
    const result = await resolveSearchQuery("casas", testSource);

    assert.equal(result.kind, "inflected");
    assert.equal(result.redirectTo.text, "casa");
    assert.equal(result.match.matchKind, "alias");
    assert.equal(result.match.description, "Plural form of casa.");
  });

  it("returns multiple possible results for como", async () => {
    const result = await resolveSearchQuery("como", testSource);

    assert.equal(result.kind, "ambiguous");
    assert.equal(result.matches.length, 3);
    assert.deepEqual(
      result.matches.map((match) => ({
        text: match.lemma.text,
        partOfSpeech: match.lemma.partOfSpeech,
        matchKind: match.matchKind,
        shortDefinition: match.lemma.shortDefinition,
      })),
      [
        {
          text: "como",
          partOfSpeech: PartOfSpeech.ADVERB,
          matchKind: "lemma",
          shortDefinition: "In what way or manner; how.",
        },
        {
          text: "como",
          partOfSpeech: PartOfSpeech.CONJUNCTION,
          matchKind: "lemma",
          shortDefinition:
            "Used to indicate a comparison, role, or manner; as or like.",
        },
        {
          text: "comer",
          partOfSpeech: PartOfSpeech.VERB,
          matchKind: "conjugation",
          shortDefinition: "comer definition.",
        },
      ],
    );
  });

  it("returns useful suggestions for unknown words", async () => {
    const result = await resolveSearchQuery("bebr", testSource);

    assert.equal(result.kind, "no_match");
    assert.ok(result.suggestions.length > 0);
    assert.equal(result.suggestions[0]?.lemma.text, "beber");
  });

  it("orders ambiguous results by manual and confidence priority", async () => {
    const imported = lemma(
      "lemma-bank-imported",
      "banco",
      Language.PT,
      PartOfSpeech.NOUN,
    );
    const manual = {
      ...lemma(
        "lemma-bank-manual",
        "banco",
        Language.PT,
        PartOfSpeech.NOUN,
      ),
      confidence: 65,
      sourceQuality: 65,
      isManualOverride: true,
    };
    const result = await resolveSearchQuery("banco", {
      ...testSource,
      async findLemmasByNormalizedText() {
        return [imported, manual];
      },
      async findConjugationsByNormalizedForm() {
        return [];
      },
      async findAliasesByNormalizedTerm() {
        return [];
      },
    });

    assert.equal(result.kind, "ambiguous");
    assert.deepEqual(
      result.matches.map((match) => match.lemma.id),
      ["lemma-bank-manual", "lemma-bank-imported"],
    );
  });
});

describe("rankSuggestions", () => {
  it("ranks prefix lemmas before forms and includes display metadata", () => {
    const suggestions = rankSuggestions(
      "com",
      [
        suggestion(comer),
        suggestion(comoAdverb),
        suggestion(comoConjunction),
        formSuggestion("como", comer, "eu como", "conjugation"),
      ],
      10,
    );

    assert.deepEqual(
      suggestions.map((candidate) => ({
        text: candidate.text,
        source: candidate.source,
        root: candidate.lemma.text,
        partOfSpeech: candidate.lemma.partOfSpeech,
      })),
      [
        {
          text: "como",
          source: "lemma",
          root: "como",
          partOfSpeech: PartOfSpeech.ADVERB,
        },
        {
          text: "como",
          source: "lemma",
          root: "como",
          partOfSpeech: PartOfSpeech.CONJUNCTION,
        },
        {
          text: "comer",
          source: "lemma",
          root: "comer",
          partOfSpeech: PartOfSpeech.VERB,
        },
        {
          text: "como",
          source: "form",
          root: "comer",
          partOfSpeech: PartOfSpeech.VERB,
        },
      ],
    );

    const form = suggestions.find(
      (candidate) =>
        candidate.source === "form" && candidate.lemma.text === "comer",
    );

    assert.ok(form);
    assert.deepEqual(toSuggestionResponseItem(form), {
      displayText: "como",
      normalizedText: "como",
      language: Language.PT,
      partOfSpeech: PartOfSpeech.VERB,
      kind: "form",
      formSource: "conjugation",
      description: "eu como",
      href: "/pt/comer?form=como",
      rootLemma: {
        text: "comer",
        normalizedText: "comer",
        language: Language.PT,
        partOfSpeech: PartOfSpeech.VERB,
        href: "/pt/comer",
      },
    });
  });

  it("returns related beber forms for a beb prefix", () => {
    const suggestions = rankSuggestions(
      "beb",
      [
        suggestion(beber),
        formSuggestion(
          "bebo",
          beber,
          "First-person singular present indicative of beber.",
          "alias",
        ),
        formSuggestion("bebemos", beber, "nós bebemos", "conjugation"),
      ],
      10,
    );

    assert.deepEqual(
      suggestions.map((candidate) => candidate.text),
      ["beber", "bebo", "bebemos"],
    );
  });

  it("uses confidence to break equivalent suggestion ties", () => {
    const suggestions = rankSuggestions(
      "casa",
      [suggestion(casa), suggestion(trustedCasa)],
      10,
    );

    assert.deepEqual(
      suggestions.map((candidate) => candidate.lemma.id),
      ["lemma-casa-trusted", "lemma-casa"],
    );
  });
});

describe("buildLemmaHref", () => {
  it("uses clean lemma URLs and preserves searched forms", () => {
    assert.equal(buildLemmaHref(beber), "/pt/beber");
    assert.equal(
      buildLemmaHref(beber, { form: "bebo" }),
      "/pt/beber?form=bebo",
    );
    assert.equal(
      buildLemmaHref(casa, { form: "casas" }),
      "/pt/casa?form=casas",
    );
  });

  it("can use unique seeded slugs for ambiguous result links", () => {
    assert.equal(
      buildLemmaHref(comoAdverb, { unique: true }),
      "/pt/como-adverb",
    );
  });
});

const testSource: SearchDataSource = {
  async findLemmasByNormalizedText(normalizedText) {
    return allLemmas.filter(
      (candidate) => candidate.normalizedText === normalizedText,
    );
  },

  async findConjugationsByNormalizedForm(normalizedForm) {
    return conjugations.filter(
      (candidate) => candidate.normalizedForm === normalizedForm,
    );
  },

  async findAliasesByNormalizedTerm(normalizedTerm) {
    return aliases.filter(
      (candidate) => candidate.normalizedTerm === normalizedTerm,
    );
  },

  async findSuggestionCandidates() {
    return suggestionCandidates;
  },
};

const allLemmas = [beber, comer, casa, comoAdverb, comoConjunction];

const conjugations: SearchConjugationMatch[] = [
  {
    id: "conjugation-bebo",
    lemma: beber,
    form: "bebo",
    normalizedForm: "bebo",
    mood: "indicative",
    tense: "present",
    person: "first",
    number: "singular",
    description: "eu bebo",
    confidence: 50,
    sourceQuality: 50,
    isManualOverride: false,
  },
  {
    id: "conjugation-como",
    lemma: comer,
    form: "como",
    normalizedForm: "como",
    mood: "indicative",
    tense: "present",
    person: "first",
    number: "singular",
    description: "eu como",
    confidence: 50,
    sourceQuality: 50,
    isManualOverride: false,
  },
];

const aliases: SearchAliasMatch[] = [
  alias("alias-bebo", "bebo", beber, "First-person singular present indicative of beber."),
  alias("alias-casas", "casas", casa, "Plural form of casa."),
  alias("alias-como-comer", "como", comer, "First-person singular present indicative of comer."),
  alias("alias-como-adverb", "como", comoAdverb, "Portuguese adverb meaning how."),
  alias(
    "alias-como-conjunction",
    "como",
    comoConjunction,
    "Portuguese conjunction meaning as or like.",
  ),
];

const suggestionCandidates: SearchSuggestionCandidate[] = [
  suggestion(beber),
  suggestion(comer),
  suggestion(casa),
  suggestion(comoAdverb),
  suggestion(comoConjunction),
  {
    text: "bebo",
    normalizedText: "bebo",
    source: "form",
    formSource: "alias",
    description: "First-person singular present indicative of beber.",
    confidence: 50,
    sourceQuality: 50,
    isManualOverride: false,
    lemma: beber,
  },
];

function lemma(
  id: string,
  text: string,
  language: Language,
  partOfSpeech: PartOfSpeech,
  shortDefinition = `${text} definition.`,
): SearchLemma {
  const normalizedText = normalizeSearchTerm(text);

  return {
    id,
    text,
    normalizedText,
    language,
    partOfSpeech,
    slug: `${normalizedText}-${partOfSpeech.toLocaleLowerCase()}`,
    gender: null,
    shortDefinition,
    confidence: 50,
    sourceQuality: 50,
    isManualOverride: false,
  };
}

function alias(
  id: string,
  term: string,
  lemmaValue: SearchLemma,
  description: string,
): SearchAliasMatch {
  return {
    id,
    term,
    normalizedTerm: normalizeSearchTerm(term),
    language: lemmaValue.language,
    description,
    confidence: 50,
    sourceQuality: 50,
    isManualOverride: false,
    lemma: lemmaValue,
  };
}

function suggestion(lemmaValue: SearchLemma): SearchSuggestionCandidate {
  return {
    text: lemmaValue.text,
    normalizedText: lemmaValue.normalizedText,
    source: "lemma",
    formSource: null,
    description: null,
    confidence: lemmaValue.confidence,
    sourceQuality: lemmaValue.sourceQuality,
    isManualOverride: lemmaValue.isManualOverride,
    lemma: lemmaValue,
  };
}

function formSuggestion(
  form: string,
  lemmaValue: SearchLemma,
  description: string,
  formSource: "alias" | "conjugation",
): SearchSuggestionCandidate {
  return {
    text: form,
    normalizedText: normalizeSearchTerm(form),
    source: "form",
    formSource,
    description,
    confidence: 50,
    sourceQuality: 50,
    isManualOverride: false,
    lemma: lemmaValue,
  };
}
