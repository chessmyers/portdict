import { Language, PartOfSpeech, type Prisma } from "@prisma/client";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ConjugationTable } from "@/components/conjugation-table";
import { SearchBox } from "@/components/search-box";
import { buildFormNotice } from "@/lib/lemma-detail";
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
  const formNotice = buildFormNotice({
    aliases: lemma.aliases,
    conjugations: lemma.conjugations,
    lemmaText: lemma.text,
    searchedForm,
  });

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
          {formNotice ? (
            <p className="mb-3 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-950">
              You searched for &lsquo;{formNotice.form}&rsquo;,{" "}
              {formNotice.description} of &lsquo;{formNotice.lemmaText}&rsquo;.
            </p>
          ) : null}
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-sm font-semibold uppercase tracking-[0.16em] text-emerald-700">
                {formatLanguage(lemma.language)}{" "}
                {formatPartOfSpeech(lemma.partOfSpeech)}
              </p>
              <h1 className="mt-2 text-4xl font-semibold text-stone-950">
                {lemma.text}
              </h1>
              {lemma.gender ? (
                <p className="mt-2 text-stone-700">Gender: {lemma.gender}</p>
              ) : null}
            </div>
          </div>
          {lemma.source || lemma.attribution ? (
            <dl className="mt-5 grid gap-2 rounded-lg border border-stone-200 bg-white px-4 py-3 text-sm text-stone-700 sm:grid-cols-2">
              {lemma.source ? (
                <div>
                  <dt className="font-semibold text-stone-950">Source</dt>
                  <dd>{lemma.source}</dd>
                </div>
              ) : null}
              {lemma.attribution ? (
                <div>
                  <dt className="font-semibold text-stone-950">
                    Attribution
                  </dt>
                  <dd>{lemma.attribution}</dd>
                </div>
              ) : null}
            </dl>
          ) : null}
        </section>

        <section className="mt-10 grid gap-6">
          <ContentPanel title="Definitions">
            {lemma.definitions.length > 0 ? (
              <ol className="grid gap-5">
                {lemma.definitions.map((definition, index) => (
                  <li key={definition.id}>
                    <p className="text-sm font-semibold uppercase tracking-[0.12em] text-emerald-700">
                      Sense {definition.order || index + 1}
                    </p>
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

          {lemma.partOfSpeech === PartOfSpeech.VERB &&
          lemma.conjugations.length > 0 ? (
            <ContentPanel title="Conjugations">
              <ConjugationTable conjugations={lemma.conjugations} />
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
    orderBy: qualityOrderBy([{ partOfSpeech: "asc" }, { text: "asc" }]),
  });

  return cleanMatches.length === 1 ? cleanMatches[0] : null;
}

const lemmaPageInclude = {
  definitions: {
    orderBy: qualityOrderBy([{ order: "asc" }]),
    include: {
      examples: {
        orderBy: qualityOrderBy([{ portuguese: "asc" }]),
      },
      translations: {
        orderBy: qualityOrderBy([{ text: "asc" }]),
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

function formatLanguage(language: Language) {
  return language === Language.PT ? "Portuguese" : "English";
}
