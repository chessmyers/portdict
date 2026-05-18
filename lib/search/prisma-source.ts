import { prisma } from "@/lib/prisma";
import type { SearchDataSource, SearchLemma } from "./types";

const lemmaSelect = {
  id: true,
  text: true,
  normalizedText: true,
  language: true,
  partOfSpeech: true,
  slug: true,
  gender: true,
} as const;

export const prismaSearchDataSource: SearchDataSource = {
  findLemmasByNormalizedText(normalizedText) {
    return prisma.lemma.findMany({
      where: { normalizedText },
      select: lemmaSelect,
      orderBy: [{ language: "asc" }, { text: "asc" }],
    });
  },

  findConjugationsByNormalizedForm(normalizedForm) {
    return prisma.conjugationForm.findMany({
      where: { normalizedForm },
      select: {
        id: true,
        form: true,
        normalizedForm: true,
        mood: true,
        tense: true,
        person: true,
        number: true,
        description: true,
        lemma: {
          select: lemmaSelect,
        },
      },
      orderBy: [{ mood: "asc" }, { tense: "asc" }],
    });
  },

  findAliasesByNormalizedTerm(normalizedTerm) {
    return prisma.searchAlias.findMany({
      where: { normalizedTerm },
      select: {
        id: true,
        term: true,
        normalizedTerm: true,
        language: true,
        description: true,
        lemma: {
          select: lemmaSelect,
        },
      },
      orderBy: [{ language: "asc" }, { term: "asc" }],
    });
  },

  async findSuggestionCandidates(normalizedTerm, limit) {
    const candidateLimit = Math.max(limit, 20);
    const fallbackLimit = Math.max(limit * 2, 100);

    const [
      prefixLemmas,
      prefixAliases,
      prefixConjugations,
      containsLemmas,
      containsAliases,
      containsConjugations,
      fallbackLemmas,
      fallbackAliases,
      fallbackConjugations,
    ] = await Promise.all([
      prisma.lemma.findMany({
        where: {
          normalizedText: {
            startsWith: normalizedTerm,
          },
        },
        select: lemmaSelect,
        take: candidateLimit,
        orderBy: [{ normalizedText: "asc" }, { text: "asc" }],
      }),
      prisma.searchAlias.findMany({
        where: {
          normalizedTerm: {
            startsWith: normalizedTerm,
          },
        },
        select: suggestionAliasSelect,
        take: candidateLimit,
        orderBy: [{ normalizedTerm: "asc" }, { term: "asc" }],
      }),
      prisma.conjugationForm.findMany({
        where: {
          normalizedForm: {
            startsWith: normalizedTerm,
          },
        },
        select: suggestionConjugationSelect,
        take: candidateLimit,
        orderBy: [{ normalizedForm: "asc" }, { form: "asc" }],
      }),
      prisma.lemma.findMany({
        where: {
          normalizedText: {
            contains: normalizedTerm,
          },
        },
        select: lemmaSelect,
        take: candidateLimit,
        orderBy: [{ normalizedText: "asc" }, { text: "asc" }],
      }),
      prisma.searchAlias.findMany({
        where: {
          normalizedTerm: {
            contains: normalizedTerm,
          },
        },
        select: suggestionAliasSelect,
        take: candidateLimit,
        orderBy: [{ normalizedTerm: "asc" }, { term: "asc" }],
      }),
      prisma.conjugationForm.findMany({
        where: {
          normalizedForm: {
            contains: normalizedTerm,
          },
        },
        select: suggestionConjugationSelect,
        take: candidateLimit,
        orderBy: [{ normalizedForm: "asc" }, { form: "asc" }],
      }),
      prisma.lemma.findMany({
        select: lemmaSelect,
        take: fallbackLimit,
        orderBy: [{ normalizedText: "asc" }, { text: "asc" }],
      }),
      prisma.searchAlias.findMany({
        select: suggestionAliasSelect,
        take: fallbackLimit,
        orderBy: [{ normalizedTerm: "asc" }, { term: "asc" }],
      }),
      prisma.conjugationForm.findMany({
        select: suggestionConjugationSelect,
        take: fallbackLimit,
        orderBy: [{ normalizedForm: "asc" }, { form: "asc" }],
      }),
    ]);

    return [
      ...prefixLemmas.map((lemma) => ({
        text: lemma.text,
        normalizedText: lemma.normalizedText,
        source: "lemma" as const,
        formSource: null,
        description: null,
        lemma,
      })),
      ...[
        ...prefixAliases,
        ...containsAliases,
        ...fallbackAliases,
      ].map(aliasToSuggestionCandidate),
      ...[
        ...prefixConjugations,
        ...containsConjugations,
        ...fallbackConjugations,
      ].map(conjugationToSuggestionCandidate),
      ...containsLemmas.map((lemma) => ({
        text: lemma.text,
        normalizedText: lemma.normalizedText,
        source: "lemma" as const,
        formSource: null,
        description: null,
        lemma,
      })),
      ...fallbackLemmas.map((lemma) => ({
        text: lemma.text,
        normalizedText: lemma.normalizedText,
        source: "lemma" as const,
        formSource: null,
        description: null,
        lemma,
      })),
    ];
  },
};

const suggestionAliasSelect = {
  term: true,
  normalizedTerm: true,
  description: true,
  lemma: {
    select: lemmaSelect,
  },
} as const;

const suggestionConjugationSelect = {
  form: true,
  normalizedForm: true,
  description: true,
  lemma: {
    select: lemmaSelect,
  },
} as const;

function aliasToSuggestionCandidate(
  alias: {
    term: string;
    normalizedTerm: string;
    description: string | null;
    lemma: SearchLemma;
  },
) {
  return {
    text: alias.term,
    normalizedText: alias.normalizedTerm,
    source: "form" as const,
    formSource: "alias" as const,
    description: alias.description,
    lemma: alias.lemma,
  };
}

function conjugationToSuggestionCandidate(
  conjugation: {
    form: string;
    normalizedForm: string;
    description: string | null;
    lemma: SearchLemma;
  },
) {
  return {
    text: conjugation.form,
    normalizedText: conjugation.normalizedForm,
    source: "form" as const,
    formSource: "conjugation" as const,
    description: conjugation.description,
    lemma: conjugation.lemma,
  };
}
