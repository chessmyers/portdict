import { prisma } from "@/lib/prisma";
import type { Prisma } from "@prisma/client";
import type { SearchDataSource, SearchLemma } from "./types";

const lemmaSelect = {
  id: true,
  text: true,
  normalizedText: true,
  language: true,
  partOfSpeech: true,
  slug: true,
  gender: true,
  confidence: true,
  sourceQuality: true,
  isManualOverride: true,
  definitions: {
    select: {
      textEn: true,
    },
    orderBy: [
      { isManualOverride: "desc" },
      { confidence: "desc" },
      { sourceQuality: "desc" },
      { order: "asc" },
    ],
    take: 1,
  },
} satisfies Prisma.LemmaSelect;

type SelectedLemma = Prisma.LemmaGetPayload<{ select: typeof lemmaSelect }>;

export const prismaSearchDataSource: SearchDataSource = {
  async findLemmasByNormalizedText(normalizedText) {
    const lemmas = await prisma.lemma.findMany({
      where: { normalizedText },
      select: lemmaSelect,
      orderBy: qualityOrderBy([{ language: "asc" }, { text: "asc" }]),
    });

    return lemmas.map(toSearchLemma);
  },

  async findConjugationsByNormalizedForm(normalizedForm) {
    const conjugations = await prisma.conjugationForm.findMany({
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
        confidence: true,
        sourceQuality: true,
        isManualOverride: true,
        lemma: {
          select: lemmaSelect,
        },
      },
      orderBy: qualityOrderBy([{ mood: "asc" }, { tense: "asc" }]),
    });

    return conjugations.map((conjugation) => ({
      ...conjugation,
      lemma: toSearchLemma(conjugation.lemma),
    }));
  },

  async findAliasesByNormalizedTerm(normalizedTerm) {
    const aliases = await prisma.searchAlias.findMany({
      where: { normalizedTerm },
      select: {
        id: true,
        term: true,
        normalizedTerm: true,
        language: true,
        description: true,
        confidence: true,
        sourceQuality: true,
        isManualOverride: true,
        lemma: {
          select: lemmaSelect,
        },
      },
      orderBy: qualityOrderBy([{ language: "asc" }, { term: "asc" }]),
    });

    return aliases.map((alias) => ({
      ...alias,
      lemma: toSearchLemma(alias.lemma),
    }));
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
        orderBy: qualityOrderBy([{ normalizedText: "asc" }, { text: "asc" }]),
      }),
      prisma.searchAlias.findMany({
        where: {
          normalizedTerm: {
            startsWith: normalizedTerm,
          },
        },
        select: suggestionAliasSelect,
        take: candidateLimit,
        orderBy: qualityOrderBy([{ normalizedTerm: "asc" }, { term: "asc" }]),
      }),
      prisma.conjugationForm.findMany({
        where: {
          normalizedForm: {
            startsWith: normalizedTerm,
          },
        },
        select: suggestionConjugationSelect,
        take: candidateLimit,
        orderBy: qualityOrderBy([{ normalizedForm: "asc" }, { form: "asc" }]),
      }),
      prisma.lemma.findMany({
        where: {
          normalizedText: {
            contains: normalizedTerm,
          },
        },
        select: lemmaSelect,
        take: candidateLimit,
        orderBy: qualityOrderBy([{ normalizedText: "asc" }, { text: "asc" }]),
      }),
      prisma.searchAlias.findMany({
        where: {
          normalizedTerm: {
            contains: normalizedTerm,
          },
        },
        select: suggestionAliasSelect,
        take: candidateLimit,
        orderBy: qualityOrderBy([{ normalizedTerm: "asc" }, { term: "asc" }]),
      }),
      prisma.conjugationForm.findMany({
        where: {
          normalizedForm: {
            contains: normalizedTerm,
          },
        },
        select: suggestionConjugationSelect,
        take: candidateLimit,
        orderBy: qualityOrderBy([{ normalizedForm: "asc" }, { form: "asc" }]),
      }),
      prisma.lemma.findMany({
        select: lemmaSelect,
        take: fallbackLimit,
        orderBy: qualityOrderBy([{ normalizedText: "asc" }, { text: "asc" }]),
      }),
      prisma.searchAlias.findMany({
        select: suggestionAliasSelect,
        take: fallbackLimit,
        orderBy: qualityOrderBy([{ normalizedTerm: "asc" }, { term: "asc" }]),
      }),
      prisma.conjugationForm.findMany({
        select: suggestionConjugationSelect,
        take: fallbackLimit,
        orderBy: qualityOrderBy([{ normalizedForm: "asc" }, { form: "asc" }]),
      }),
    ]);

    return [
      ...prefixLemmas.map(toLemmaSuggestionCandidate),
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
      ...containsLemmas.map(toLemmaSuggestionCandidate),
      ...fallbackLemmas.map(toLemmaSuggestionCandidate),
    ];
  },
};

function toSearchLemma(lemma: SelectedLemma): SearchLemma {
  const [definition] = lemma.definitions;

  return {
    id: lemma.id,
    text: lemma.text,
    normalizedText: lemma.normalizedText,
    language: lemma.language,
    partOfSpeech: lemma.partOfSpeech,
    slug: lemma.slug,
    gender: lemma.gender,
    shortDefinition: definition?.textEn ?? null,
    confidence: lemma.confidence,
    sourceQuality: lemma.sourceQuality,
    isManualOverride: lemma.isManualOverride,
  };
}

function toLemmaSuggestionCandidate(lemma: SelectedLemma) {
  const searchLemma = toSearchLemma(lemma);

  return {
    text: searchLemma.text,
    normalizedText: searchLemma.normalizedText,
    source: "lemma" as const,
    formSource: null,
    description: null,
    confidence: searchLemma.confidence,
    sourceQuality: searchLemma.sourceQuality,
    isManualOverride: searchLemma.isManualOverride,
    lemma: searchLemma,
  };
}

const suggestionAliasSelect = {
  term: true,
  normalizedTerm: true,
  description: true,
  confidence: true,
  sourceQuality: true,
  isManualOverride: true,
  lemma: {
    select: lemmaSelect,
  },
} as const;

const suggestionConjugationSelect = {
  form: true,
  normalizedForm: true,
  description: true,
  confidence: true,
  sourceQuality: true,
  isManualOverride: true,
  lemma: {
    select: lemmaSelect,
  },
} as const;

function aliasToSuggestionCandidate(
  alias: {
    term: string;
    normalizedTerm: string;
    description: string | null;
    confidence: number;
    sourceQuality: number;
    isManualOverride: boolean;
    lemma: SelectedLemma;
  },
) {
  return {
    text: alias.term,
    normalizedText: alias.normalizedTerm,
    source: "form" as const,
    formSource: "alias" as const,
    description: alias.description,
    confidence: alias.confidence,
    sourceQuality: alias.sourceQuality,
    isManualOverride: alias.isManualOverride,
    lemma: toSearchLemma(alias.lemma),
  };
}

function conjugationToSuggestionCandidate(
  conjugation: {
    form: string;
    normalizedForm: string;
    description: string | null;
    confidence: number;
    sourceQuality: number;
    isManualOverride: boolean;
    lemma: SelectedLemma;
  },
) {
  return {
    text: conjugation.form,
    normalizedText: conjugation.normalizedForm,
    source: "form" as const,
    formSource: "conjugation" as const,
    description: conjugation.description,
    confidence: conjugation.confidence,
    sourceQuality: conjugation.sourceQuality,
    isManualOverride: conjugation.isManualOverride,
    lemma: toSearchLemma(conjugation.lemma),
  };
}

function qualityOrderBy<T extends object>(orderBy: T[]) {
  return [
    { isManualOverride: "desc" as const },
    { confidence: "desc" as const },
    { sourceQuality: "desc" as const },
    ...orderBy,
  ];
}
