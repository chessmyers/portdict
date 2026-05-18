import { Language, type Prisma } from "@prisma/client";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SearchBox } from "@/components/search-box";
import { normalizeSearchTerm } from "@/lib/search";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

type LemmaPageProps = {
  params: Promise<{
    language: string;
    slug: string;
  }>;
  searchParams: Promise<{
    form?: string | string[];
  }>;
};

export default async function LemmaPage({
  params,
  searchParams,
}: LemmaPageProps) {
  const [{ language, slug }, { form }] = await Promise.all([
    params,
    searchParams,
  ]);
  const resolvedLanguage = parseLanguageSegment(language);

  if (!resolvedLanguage) {
    notFound();
  }

  const lemma = await findLemmaForPage(resolvedLanguage, slug);

  if (!lemma) {
    notFound();
  }

  const searchedForm = getSingleParam(form).trim();

  return (
    <main className="min-h-screen px-6 py-10">
      <div className="mx-auto max-w-4xl">
        <Link
          href="/"
          className="text-sm font-semibold text-emerald-800 hover:text-emerald-950"
        >
          English-Portuguese Dictionary
        </Link>
        <div className="mt-6">
          <SearchBox defaultQuery={searchedForm || lemma.text} />
        </div>

        <section className="mt-10">
          {searchedForm ? (
            <p className="mb-3 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-950">
              &ldquo;{searchedForm}&rdquo; resolves to the lemma{" "}
              <strong>{lemma.text}</strong>.
            </p>
          ) : null}
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-sm font-semibold uppercase tracking-[0.16em] text-emerald-700">
                {lemma.language} {formatPartOfSpeech(lemma.partOfSpeech)}
              </p>
              <h1 className="mt-2 text-4xl font-semibold text-stone-950">
                {lemma.text}
              </h1>
              {lemma.gender ? (
                <p className="mt-2 text-stone-700">Gender: {lemma.gender}</p>
              ) : null}
            </div>
          </div>
        </section>

        <section className="mt-10 grid gap-6">
          <ContentPanel title="Definitions">
            {lemma.definitions.length > 0 ? (
              <ol className="grid gap-5">
                {lemma.definitions.map((definition) => (
                  <li key={definition.id}>
                    <p className="font-medium text-stone-950">
                      {definition.text}
                    </p>
                    {definition.translations.length > 0 ? (
                      <div className="mt-3 grid gap-3">
                        {definition.translations.map((translation) => (
                          <div
                            key={translation.id}
                            className="rounded-md border border-stone-200 p-4"
                          >
                            <p className="text-sm font-semibold uppercase tracking-[0.08em] text-stone-600">
                              Translation
                            </p>
                            <p className="mt-1 text-lg font-semibold text-stone-950">
                              {translation.text}
                            </p>
                            {translation.context ? (
                              <p className="mt-1 text-sm text-stone-700">
                                {translation.context}
                              </p>
                            ) : null}
                            {translation.examples.map((example) => (
                              <blockquote
                                key={example.id}
                                className="mt-3 border-l-2 border-emerald-700 pl-3 text-sm text-stone-700"
                              >
                                <p>{example.portuguese}</p>
                                <p className="mt-1">{example.english}</p>
                              </blockquote>
                            ))}
                          </div>
                        ))}
                      </div>
                    ) : null}
                    {definition.examples.map((example) => (
                      <blockquote
                        key={example.id}
                        className="mt-3 border-l-2 border-stone-300 pl-3 text-sm text-stone-700"
                      >
                        <p>{example.portuguese}</p>
                        <p className="mt-1">{example.english}</p>
                      </blockquote>
                    ))}
                  </li>
                ))}
              </ol>
            ) : (
              <p className="text-stone-700">No definitions seeded yet.</p>
            )}
          </ContentPanel>

          {lemma.conjugations.length > 0 ? (
            <ContentPanel title="Conjugations">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-stone-200 text-stone-600">
                      <th className="py-2 pr-4 font-semibold">Form</th>
                      <th className="py-2 pr-4 font-semibold">Mood</th>
                      <th className="py-2 pr-4 font-semibold">Tense</th>
                      <th className="py-2 pr-4 font-semibold">Person</th>
                      <th className="py-2 pr-4 font-semibold">Number</th>
                    </tr>
                  </thead>
                  <tbody>
                    {lemma.conjugations.map((conjugation) => (
                      <tr
                        key={conjugation.id}
                        className="border-b border-stone-100"
                      >
                        <td className="py-2 pr-4 font-medium text-stone-950">
                          {conjugation.form}
                        </td>
                        <td className="py-2 pr-4 text-stone-700">
                          {conjugation.mood}
                        </td>
                        <td className="py-2 pr-4 text-stone-700">
                          {conjugation.tense}
                        </td>
                        <td className="py-2 pr-4 text-stone-700">
                          {conjugation.person ?? "-"}
                        </td>
                        <td className="py-2 pr-4 text-stone-700">
                          {conjugation.number ?? "-"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </ContentPanel>
          ) : null}
        </section>
      </div>
    </main>
  );
}

function ContentPanel({
  children,
  title,
}: Readonly<{
  children: React.ReactNode;
  title: string;
}>) {
  return (
    <section className="rounded-lg border border-stone-300 bg-white p-6 shadow-sm">
      <h2 className="text-2xl font-semibold text-stone-950">{title}</h2>
      <div className="mt-5">{children}</div>
    </section>
  );
}

type LemmaPageData = Prisma.LemmaGetPayload<{
  include: typeof lemmaPageInclude;
}>;

async function findLemmaForPage(
  language: Language,
  rawSlug: string,
): Promise<LemmaPageData | null> {
  const slug = decodeURIComponent(rawSlug);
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

const lemmaPageInclude = {
  definitions: {
    orderBy: {
      order: "asc",
    },
    include: {
      examples: true,
      translations: {
        orderBy: {
          text: "asc",
        },
        include: {
          examples: true,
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
  conjugations: {
    orderBy: [{ mood: "asc" }, { tense: "asc" }, { form: "asc" }],
  },
} satisfies Prisma.LemmaInclude;

function parseLanguageSegment(segment: string) {
  if (segment === "en") {
    return Language.EN;
  }

  if (segment === "pt") {
    return Language.PT;
  }

  return null;
}

function getSingleParam(value: string | string[] | undefined) {
  if (Array.isArray(value)) {
    return value[0] ?? "";
  }

  return value ?? "";
}

function formatPartOfSpeech(partOfSpeech: string) {
  return partOfSpeech.toLocaleLowerCase().replace(/_/g, " ");
}
