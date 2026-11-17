import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Gender, Language, PartOfSpeech } from "@prisma/client";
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
const casa = {
  ...lemma("lemma-casa", "casa", Language.PT, PartOfSpeech.NOUN),
  gender: Gender.FEMININE,
};
const alternateCasa = {
  ...casa,
  id: "lemma-casa-alternate",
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
    assert.equal(normalizeSearchTerm("  \u00c1GUA   Fria  "), "agua fria");
  });

  it("normalizes composed and decomposed diacritics the same way", () => {
    assert.equal(normalizeSearchTerm("cafe\u0301"), "cafe");
    assert.equal(
      normalizeSearchTerm("CAF\u00c9\tCOM\nLEITE"),
      "cafe com leite",
    );
  });
});

describe("resolveSearchQuery", () => {
  it("returns no match for blank input without hitting the data source", async () => {
    const result = await resolveSearchQuery("   ", throwingSource);

    assert.deepEqual(result, {
      kind: "no_match",
      query: "   ",
      normalizedQuery: "",
      suggestions: [],
    });
  });

  it("safely rejects overly long input without hitting the data source", async () => {
    const query = "a".repeat(101);
    const result = await resolveSearchQuery(query, throwingSource);

    assert.deepEqual(result, {
      kind: "no_match",
      query,
      normalizedQuery: "",
      suggestions: [],
    });
  });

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

  it("prefers a direct lemma match over an alias for the same lemma", async () => {
    const result = await resolveSearchQuery("beber", {
      ...testSource,
      async findAliasesByNormalizedTerm() {
        return [
          alias(
            "alias-beber-self",
            "beber",
            beber,
            "Search alias for beber.",
          ),
        ];
      },
    });

    assert.equal(result.kind, "direct");
    assert.equal(result.match.matchKind, "lemma");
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

  it("orders equivalent ambiguous results by stable lemma IDs", async () => {
    const first = lemma(
      "lemma-bank-a",
      "banco",
      Language.PT,
      PartOfSpeech.NOUN,
    );
    const second = lemma(
      "lemma-bank-b",
      "banco",
      Language.PT,
      PartOfSpeech.NOUN,
    );
    const result = await resolveSearchQuery("banco", {
      ...testSource,
      async findLemmasByNormalizedText() {
        return [second, first];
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
      ["lemma-bank-a", "lemma-bank-b"],
    );
  });
});

describe("rankSuggestions", () => {
  it("includes the first definition for headwords and forms, preserving missing meanings", () => {
    for (const shortDefinition of ["A building where someone lives.", null]) {
      const noun = { ...casa, shortDefinition };
      const candidates = [
        suggestion(noun),
        { ...formSuggestion("casas", noun, "Plural form of casa.", "alias"), formLabel: "Plural" },
      ];
      const responses = rankSuggestions("cas", candidates, 10).map(toSuggestionResponseItem);

      assert.equal(responses.length, 2);
      assert.equal(responses[0].shortDefinition, shortDefinition);
      assert.equal(responses[0].rootLemma, null);
      assert.equal(responses[1].shortDefinition, shortDefinition);
      assert.equal(responses[1].formLabel, "Plural");
      assert.equal(responses[1].rootLemma?.text, "casa");
      assert.equal(responses[1].href, "/pt/casa-noun?form=casas");
    }
  });

  it("includes lemma gender in suggestion response items", () => {
    const [nounSuggestion] = rankSuggestions("cas", [suggestion(casa)], 10);

    assert.ok(nounSuggestion);
    assert.equal(
      toSuggestionResponseItem(nounSuggestion).gender,
      Gender.FEMININE,
    );
  });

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
      gender: null,
      kind: "form",
      formSource: "conjugation",
      description: "eu como",
      shortDefinition: comer.shortDefinition,
      formLabel: null,
      href: "/pt/comer-verb?form=como",
      rootLemma: {
        text: "comer",
        normalizedText: "comer",
        language: Language.PT,
        partOfSpeech: PartOfSpeech.VERB,
        href: "/pt/comer-verb",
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
        formSuggestion("bebemos", beber, "nos bebemos", "conjugation"),
      ],
      10,
    );

    assert.deepEqual(
      suggestions.map((candidate) => candidate.text),
      ["beber", "bebo", "bebemos"],
    );
  });

  it("uses lemma IDs to break otherwise equivalent suggestion ties", () => {
    const suggestions = rankSuggestions(
      "casa",
      [suggestion(alternateCasa), suggestion(casa)],
      10,
    );

    assert.deepEqual(
      suggestions.map((candidate) => candidate.lemma.id),
      ["lemma-casa", "lemma-casa-alternate"],
    );
  });

  it("prefers conjugation metadata for duplicate forms in either input order", () => {
    const aliasBebo = formSuggestion("bebo", beber, "Alias form.", "alias");
    const conjugationBebo = formSuggestion(
      "bebo",
      beber,
      "First-person singular present indicative.",
      "conjugation",
    );

    for (const candidates of [
      [aliasBebo, conjugationBebo],
      [conjugationBebo, aliasBebo],
    ]) {
      const suggestions = rankSuggestions("bebo", candidates, 10);

      assert.equal(suggestions.length, 1);
      assert.equal(suggestions[0]?.description, conjugationBebo.description);
      assert.equal(suggestions[0]?.formSource, "conjugation");
    }
  });

  it("keeps a direct lemma over an alias when their suggestion scores tie", () => {
    const suggestions = rankSuggestions(
      "eber",
      [
        formSuggestion("beber", beber, "Alias form.", "alias"),
        suggestion(beber),
      ],
      10,
    );

    assert.equal(suggestions.length, 1);
    assert.equal(suggestions[0]?.source, "lemma");
  });

  it("includes close fuzzy matches and filters distant candidates", () => {
    const suggestions = rankSuggestions(
      "bebr",
      [
        suggestion(beber),
        formSuggestion("bebo", beber, "eu bebo", "conjugation"),
        suggestion(casa),
      ],
      10,
    );

    assert.deepEqual(
      suggestions.map((candidate) => candidate.text),
      ["bebo", "beber"],
    );
  });
});

describe("buildLemmaHref", () => {
  it("uses stored slugs and preserves searched forms", () => {
    assert.equal(buildLemmaHref(beber), "/pt/beber-verb");
    assert.equal(
      buildLemmaHref(beber, { form: "bebo" }),
      "/pt/beber-verb?form=bebo",
    );
    assert.equal(
      buildLemmaHref(casa, { form: "casas" }),
      "/pt/casa-noun?form=casas",
    );
  });

  it("uses stored slugs for ambiguous result links", () => {
    assert.equal(buildLemmaHref(comoAdverb), "/pt/como-adverb");
  });

  it("keeps homograph suggestions distinct regardless of source identity", () => {
    const lama = lemma("lemma-lama", "lama", Language.PT, PartOfSpeech.NOUN);
    const commonLama: SearchLemma = {
      ...lama,
      id: "lemma-lama-common",
      sourceKey: "pt-lama-noun-common",
      slug: "lama-noun-common",
    };

    for (const sourceKey of [
      undefined,
      null,
      "initial-dictionary-seed:lama",
      "pt-lama-noun",
    ]) {
      const firstLama: SearchLemma = { ...lama, sourceKey };
      const suggestions = rankSuggestions(
        "lama",
        [suggestion(commonLama), suggestion(firstLama)],
        10,
      ).map(toSuggestionResponseItem);

      assert.deepEqual(
        suggestions.map((candidate) => candidate.href).sort(),
        ["/pt/lama-noun", "/pt/lama-noun-common"],
      );
      assert.equal(
        buildLemmaHref(firstLama, { form: "lamas" }),
        "/pt/lama-noun?form=lamas",
      );
    }
  });

  it("encodes stored slugs and searched forms", () => {
    assert.equal(
      buildLemmaHref(
        { language: Language.PT, slug: "avó-noun" },
        { form: "avós" },
      ),
      "/pt/av%C3%B3-noun?form=av%C3%B3s",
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

const throwingSource: SearchDataSource = {
  async findLemmasByNormalizedText() {
    throw new Error("blank queries must not load lemmas");
  },
  async findConjugationsByNormalizedForm() {
    throw new Error("blank queries must not load conjugations");
  },
  async findAliasesByNormalizedTerm() {
    throw new Error("blank queries must not load aliases");
  },
  async findSuggestionCandidates() {
    throw new Error("blank queries must not load suggestions");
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
  },
];

const aliases: SearchAliasMatch[] = [
  alias(
    "alias-bebo",
    "bebo",
    beber,
    "First-person singular present indicative of beber.",
  ),
  alias("alias-casas", "casas", casa, "Plural form of casa."),
  alias(
    "alias-como-comer",
    "como",
    comer,
    "First-person singular present indicative of comer.",
  ),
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
    contractionParts: [],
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
    lemma: lemmaValue,
  };
}
