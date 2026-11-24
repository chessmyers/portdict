import { prisma } from "@/lib/prisma";
import type { Prisma } from "@prisma/client";
import type { SearchDataSource, SearchLemma, SearchTranslationMatch } from "./types";
import type { MatchCardFormAlias } from "./match-card-forms";

export function findMatchCardFormAliases(
  lemmaIds: string[],
): Promise<MatchCardFormAlias[]> {
  return prisma.searchAlias.findMany({
    where: {
      lemmaId: { in: lemmaIds },
      formKind: "INFLECTION",
      OR: [
        { number: { in: ["PLURAL", "BOTH"] } },
        { gender: "FEMININE", number: "SINGULAR" },
      ],
    },
    select: {
      lemmaId: true,
      term: true,
      formKind: true,
      gender: true,
      number: true,
    },
    orderBy: [{ gender: "asc" }, { term: "asc" }],
  });
}

const lemmaIdentitySelect = {
  id: true,
  sourceKey: true,
  text: true,
  normalizedText: true,
  language: true,
  partOfSpeech: true,
  slug: true,
  gender: true,
  contractionParts: true,
} satisfies Prisma.LemmaSelect;

const lemmaSelect = {
  ...lemmaIdentitySelect,
  definitions: {
    select: {
      textEn: true,
    },
    orderBy: [{ order: "asc" }],
    take: 1,
  },
} satisfies Prisma.LemmaSelect;

type SelectedLemma = Prisma.LemmaGetPayload<{ select: typeof lemmaSelect }>;

const translationSelect = {
  text: true,
  normalizedText: true,
  definition: {
    select: {
      textEn: true,
      lemma: { select: lemmaIdentitySelect },
    },
  },
} satisfies Prisma.TranslationSelect;

const englishTranslationOfPortugueseEntry = {
  language: "EN",
  definition: { lemma: { language: "PT" } },
} satisfies Prisma.TranslationWhereInput;

const translationSenseOrder = [
  { definition: { order: "asc" } },
  { order: "asc" },
  { id: "asc" },
] satisfies Prisma.TranslationOrderByWithRelationInput[];

export const prismaSearchDataSource: SearchDataSource = {
  async findLemmasByNormalizedText(normalizedText) {
    const lemmas = await prisma.lemma.findMany({
      where: { normalizedText },
      select: lemmaSelect,
      orderBy: [{ language: "asc" }, { text: "asc" }],
    });

    return lemmas.map(toSearchLemma);
  },

  async findConjugationsByNormalizedForm(normalizedForm) {
    const conjugations = await prisma.conjugationForm.findMany({
      where: { normalizedForm, isDefective: false },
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
        lemma: {
          select: lemmaSelect,
        },
      },
      orderBy: [{ language: "asc" }, { term: "asc" }],
    });

    return aliases.map((alias) => ({
      ...alias,
      lemma: toSearchLemma(alias.lemma),
    }));
  },

  async findTranslationsByNormalizedText(normalizedText) {
    const translations = await prisma.translation.findMany({
      where: { ...englishTranslationOfPortugueseEntry, normalizedText },
      select: translationSelect,
      orderBy: translationSenseOrder,
    });

    return translations.map(toTranslationMatch);
  },

  async findSuggestionCandidates(normalizedTerm, limit) {
    const candidateLimit = Math.max(limit, 20);
    const fallbackLimit = Math.max(limit * 2, 100);

    const [
      prefixLemmas,
      prefixAliases,
      prefixConjugations,
      prefixTranslations,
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
          isDefective: false,
          normalizedForm: {
            startsWith: normalizedTerm,
          },
        },
        select: suggestionConjugationSelect,
        take: candidateLimit,
        orderBy: [{ normalizedForm: "asc" }, { form: "asc" }],
      }),
      prisma.translation.findMany({
        where: {
          ...englishTranslationOfPortugueseEntry,
          normalizedText: normalizedTerm.length < 3
            ? normalizedTerm
            : { startsWith: normalizedTerm.replace(/[\\%_]/g, "\\$&") },
        },
        select: translationSelect,
        take: candidateLimit,
        orderBy: [{ normalizedText: "asc" }, ...translationSenseOrder],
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
          isDefective: false,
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
        where: { isDefective: false, normalizedForm: { not: "" } },
        select: suggestionConjugationSelect,
        take: fallbackLimit,
        orderBy: [{ normalizedForm: "asc" }, { form: "asc" }],
      }),
    ]);

    return [
      ...prefixLemmas.map(toLemmaSuggestionCandidate),
      ...prefixTranslations.map((translation) => ({
        ...toTranslationMatch(translation),
        source: "translation" as const,
        formSource: null,
        description: null,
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
      ...containsLemmas.map(toLemmaSuggestionCandidate),
      ...fallbackLemmas.map(toLemmaSuggestionCandidate),
    ];
  },
};

function toSearchLemma({ definitions: [definition], ...lemma }: SelectedLemma): SearchLemma {
  return {
    ...lemma,
    shortDefinition: definition?.textEn ?? null,
  };
}

function toTranslationMatch(
  { definition, ...translation }: Prisma.TranslationGetPayload<{ select: typeof translationSelect }>,
): SearchTranslationMatch {
  return {
    ...translation,
    lemma: { ...definition.lemma, shortDefinition: definition.textEn },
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
    lemma: searchLemma,
  };
}

const suggestionAliasSelect = {
  term: true,
  normalizedTerm: true,
  description: true,
  formKind: true,
  number: true,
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
  alias: Prisma.SearchAliasGetPayload<{ select: typeof suggestionAliasSelect }>,
) {
  return {
    text: alias.term,
    normalizedText: alias.normalizedTerm,
    source: "form" as const,
    formSource: "alias" as const,
    description: alias.description,
    formLabel:
      alias.formKind === "INFLECTION" && alias.number === "PLURAL"
        ? "Plural"
        : undefined,
    lemma: toSearchLemma(alias.lemma),
  };
}

function conjugationToSuggestionCandidate(
  conjugation: {
    form: string;
    normalizedForm: string;
    description: string | null;
    lemma: SelectedLemma;
  },
) {
  return {
    text: conjugation.form,
    normalizedText: conjugation.normalizedForm,
    source: "form" as const,
    formSource: "conjugation" as const,
    description: conjugation.description,
    lemma: toSearchLemma(conjugation.lemma),
  };
}
