import { prisma } from "@/lib/prisma";
import type { SearchDataSource } from "./types";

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
    const [prefixLemmas, prefixAliases, fallbackLemmas, fallbackAliases] =
      await Promise.all([
        prisma.lemma.findMany({
          where: {
            normalizedText: {
              startsWith: normalizedTerm,
            },
          },
          select: lemmaSelect,
          take: limit,
          orderBy: [{ normalizedText: "asc" }, { text: "asc" }],
        }),
        prisma.searchAlias.findMany({
          where: {
            normalizedTerm: {
              startsWith: normalizedTerm,
            },
          },
          select: {
            term: true,
            normalizedTerm: true,
            description: true,
            lemma: {
              select: lemmaSelect,
            },
          },
          take: limit,
          orderBy: [{ normalizedTerm: "asc" }, { term: "asc" }],
        }),
        prisma.lemma.findMany({
          select: lemmaSelect,
          take: 100,
          orderBy: [{ normalizedText: "asc" }, { text: "asc" }],
        }),
        prisma.searchAlias.findMany({
          select: {
            term: true,
            normalizedTerm: true,
            description: true,
            lemma: {
              select: lemmaSelect,
            },
          },
          take: 100,
          orderBy: [{ normalizedTerm: "asc" }, { term: "asc" }],
        }),
      ]);

    return [
      ...prefixLemmas.map((lemma) => ({
        text: lemma.text,
        normalizedText: lemma.normalizedText,
        source: "lemma" as const,
        description: null,
        lemma,
      })),
      ...prefixAliases.map((alias) => ({
        text: alias.term,
        normalizedText: alias.normalizedTerm,
        source: "alias" as const,
        description: alias.description,
        lemma: alias.lemma,
      })),
      ...fallbackLemmas.map((lemma) => ({
        text: lemma.text,
        normalizedText: lemma.normalizedText,
        source: "lemma" as const,
        description: null,
        lemma,
      })),
      ...fallbackAliases.map((alias) => ({
        text: alias.term,
        normalizedText: alias.normalizedTerm,
        source: "alias" as const,
        description: alias.description,
        lemma: alias.lemma,
      })),
    ];
  },
};
