import { prisma } from "@/lib/prisma";
import { Language, type Prisma } from "@prisma/client";
import { validateLemmaSlug } from "@/lib/search/validation";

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

  return prisma.lemma.findUnique({
    where: {
      language_slug: {
        language,
        slug,
      },
    },
    include: lemmaPageInclude,
  });
}
