import { prisma } from "@/lib/prisma";
import type { Prisma } from "@prisma/client";
import type { SearchDataSource, SearchLemma, SearchTranslationMatch } from "./types";
import type { MatchCardFormAlias } from "./match-card-forms";
import { findPostgresSuggestionCandidates } from "./postgres-suggestions";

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

  findSuggestionCandidates: findPostgresSuggestionCandidates,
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
