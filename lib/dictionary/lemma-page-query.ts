import { prisma } from "@/lib/prisma";
import { Language, type Prisma } from "@prisma/client";
import { normalizeSearchTerm, validateLemmaSlug } from "@/lib/search";

type LemmaPageData = Prisma.LemmaGetPayload<{
  include: typeof lemmaPageInclude;
}>;

const lemmaPageInclude = {
  image: true,
  definitions: {
    orderBy: qualityOrderBy([{ order: "asc" }]),
    include: {
      examples: {
        where: {
          translationId: null,
        },
        orderBy: qualityOrderBy([{ portuguese: "asc" }]),
      },
      translations: {
        orderBy: qualityOrderBy([{ order: "asc" }, { text: "asc" }]),
        include: {
          examples: {
            orderBy: qualityOrderBy([{ portuguese: "asc" }]),
          },
          targetLemma: {
            select: {
              text: true,
              language: true,
              slug: true,
            },
          },
        },
      },
    },
  },
  aliases: {
    orderBy: qualityOrderBy([{ term: "asc" }]),
  },
  conjugations: {
    orderBy: qualityOrderBy([
      { mood: "asc" },
      { tense: "asc" },
      { form: "asc" },
    ]),
  },
} satisfies Prisma.LemmaInclude;

function qualityOrderBy<T extends object>(orderBy: T[]) {
  return [
    { isManualOverride: "desc" as const },
    { confidence: "desc" as const },
    { sourceQuality: "desc" as const },
    ...orderBy,
  ];
}

export async function findLemmaForPage(
  language: Language,
  rawSlug: string,
): Promise<LemmaPageData | null> {
  const slug = validateLemmaSlug(rawSlug);

  if (!slug) {
    return null;
  }

  const directSlugMatch = await prisma.lemma.findUnique({
    where: {
      language_slug: {
        language,
        slug,
      },
    },
    include: lemmaPageInclude,
  });

  if (directSlugMatch) {
    return directSlugMatch;
  }

  const cleanMatches = await prisma.lemma.findMany({
    where: {
      language,
      normalizedText: normalizeSearchTerm(slug.replace(/-/g, " ")),
    },
    include: lemmaPageInclude,
    take: 2,
    orderBy: qualityOrderBy([{ partOfSpeech: "asc" }, { text: "asc" }]),
  });

  return cleanMatches.length === 1 ? cleanMatches[0] : null;
}
