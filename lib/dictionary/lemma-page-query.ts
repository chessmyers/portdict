import { prisma } from "@/lib/prisma";
import { Language, type Prisma } from "@prisma/client";
import { normalizeSearchTerm, validateLemmaSlug } from "@/lib/search";

type LemmaPageData = Prisma.LemmaGetPayload<{
  include: typeof lemmaPageInclude;
}>;

const lemmaPageInclude = {
  image: true,
  definitions: {
    orderBy: [{ order: "asc" }],
    include: {
      examples: {
        orderBy: [{ portuguese: "asc" }],
      },
      translations: {
        orderBy: [{ order: "asc" }, { text: "asc" }],
        include: {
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
    orderBy: [{ term: "asc" }],
  },
  conjugations: {
    orderBy: [
      { mood: "asc" },
      { tense: "asc" },
      { form: "asc" },
    ],
  },
} satisfies Prisma.LemmaInclude;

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
    orderBy: [{ partOfSpeech: "asc" }, { text: "asc" }],
  });

  return cleanMatches.length === 1 ? cleanMatches[0] : null;
}
