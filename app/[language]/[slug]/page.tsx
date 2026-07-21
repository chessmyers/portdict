import { Language, PartOfSpeech, type Prisma } from "@prisma/client";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { ConjugationTable } from "@/components/conjugation-table";
import { SearchBox } from "@/components/search-box";
import { buildFormNotice } from "@/lib/lemma-detail";
import {
  normalizeSearchTerm,
  validateLemmaSlug,
  validateSearchQuery,
} from "@/lib/search";
import { buildLemmaSeo } from "@/lib/seo";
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

export async function generateMetadata({
  params,
}: LemmaPageProps): Promise<Metadata> {
  const { language, slug } = await params;
  const resolvedLanguage = parseLanguageSegment(language);

  if (!resolvedLanguage) {
    return missingEntryMetadata;
  }

  const lemma = await getLemmaForPage(resolvedLanguage, slug);

  if (!lemma) {
    return missingEntryMetadata;
  }

  const seo = buildLemmaSeo(lemma);

  return {
    title: seo.title,
    description: seo.description,
    alternates: {
      canonical: seo.canonicalPath,
    },
  };
}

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

  const lemma = await getLemmaForPage(resolvedLanguage, slug);

  if (!lemma) {
    notFound();
  }

  const formValidation = validateSearchQuery(getSingleParam(form));
  const searchedForm = formValidation.ok ? formValidation.query : "";
  const formNotice = buildFormNotice({
    aliases: lemma.aliases,
    conjugations: lemma.conjugations,
    lemmaText: lemma.text,
    searchedForm,
  });
  const sourceAttributions = collectSourceAttributions(lemma);

  return (
    <main className="min-h-screen px-4 py-5 sm:px-6 sm:py-8">
      <div className="mx-auto max-w-5xl">
        <header className="border-b border-stone-300 pb-6">
          <Link
            href="/"
            className="text-sm font-semibold text-emerald-800 hover:text-emerald-950"
          >
            English-Portuguese Dictionary
          </Link>
          <div className="mt-5">
            <SearchBox defaultQuery={searchedForm || lemma.text} />
          </div>
        </header>

        <article aria-labelledby="lemma-heading" className="mt-8 min-w-0">
          {formNotice ? (
            <p className="mb-3 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-950">
              You searched for &lsquo;{formNotice.form}&rsquo;,{" "}
              {formNotice.description} of &lsquo;{formNotice.lemmaText}&rsquo;.
            </p>
          ) : null}
          <header className="rounded-lg border border-stone-300 bg-white p-5 shadow-sm sm:p-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-emerald-700">
                  {formatLanguage(lemma.language)}{" "}
                  {formatPartOfSpeech(lemma.partOfSpeech)}
                </p>
                <h1
                  className="mt-2 break-words text-4xl font-semibold text-stone-950 sm:text-5xl"
                  id="lemma-heading"
                >
                  {lemma.text}
                </h1>
                {lemma.notes ? (
                  <p className="mt-3 max-w-3xl break-words text-sm leading-6 text-stone-700 sm:text-base">
                    {lemma.notes}
                  </p>
                ) : null}
              </div>
              <dl className="flex flex-wrap gap-2 text-sm">
                <div className="rounded-md bg-stone-100 px-3 py-2">
                  <dt className="sr-only">Language</dt>
                  <dd className="font-semibold text-stone-800">
                    {formatLanguage(lemma.language)}
                  </dd>
                </div>
                <div className="rounded-md bg-stone-100 px-3 py-2">
                  <dt className="sr-only">Part of speech</dt>
                  <dd className="font-semibold text-stone-800">
                    {formatPartOfSpeech(lemma.partOfSpeech)}
                  </dd>
                </div>
                {lemma.gender ? (
                  <div className="rounded-md bg-stone-100 px-3 py-2">
                    <dt className="sr-only">Gender</dt>
                    <dd className="font-semibold text-stone-800">
                      {lemma.gender}
                    </dd>
                  </div>
                ) : null}
              </dl>
            </div>
          </header>

          <section
            aria-labelledby="definitions-heading"
            className="mt-8 border-t border-stone-300 pt-6"
          >
            <SectionHeading
              id="definitions-heading"
              title="Definitions and translations"
            />
            {lemma.definitions.length > 0 ? (
              <ol className="mt-5 divide-y divide-stone-200 rounded-lg border border-stone-300 bg-white shadow-sm">
                {lemma.definitions.map((definition, index) => (
                  <li className="min-w-0 p-5 sm:p-6" key={definition.id}>
                    <p className="text-xs font-semibold uppercase tracking-[0.12em] text-emerald-700">
                      Sense {definition.order || index + 1}
                    </p>
                    <p className="mt-2 break-words text-lg font-semibold leading-7 text-stone-950">
                      {definition.text}
                    </p>
                    {definition.translations.length > 0 ? (
                      <div className="mt-5 grid gap-3">
                        {definition.translations.map((translation) => (
                          <div
                            key={translation.id}
                            className="min-w-0 rounded-md border border-stone-200 bg-stone-50 p-4"
                          >
                            <p className="text-xs font-semibold uppercase tracking-[0.08em] text-stone-600">
                              Translation
                            </p>
                            <p className="mt-1 break-words text-lg font-semibold text-stone-950">
                              {translation.text}
                            </p>
                            {translation.context ? (
                              <p className="mt-2 break-words text-sm leading-6 text-stone-700">
                                {translation.context}
                              </p>
                            ) : null}
                            {translation.examples.map((example) => (
                              <blockquote
                                key={example.id}
                                className="mt-3 min-w-0 border-l-2 border-emerald-700 pl-3 text-sm leading-6 text-stone-700"
                              >
                                <p className="break-words font-medium text-stone-950">
                                  {example.portuguese}
                                </p>
                                <p className="mt-1 break-words">
                                  {example.english}
                                </p>
                              </blockquote>
                            ))}
                          </div>
                        ))}
                      </div>
                    ) : null}
                    {definition.examples.map((example) => (
                      <blockquote
                        key={example.id}
                        className="mt-4 min-w-0 border-l-2 border-stone-300 pl-3 text-sm leading-6 text-stone-700"
                      >
                        <p className="break-words font-medium text-stone-950">
                          {example.portuguese}
                        </p>
                        <p className="mt-1 break-words">{example.english}</p>
                      </blockquote>
                    ))}
                  </li>
                ))}
              </ol>
            ) : (
              <EmptyPanel
                title="No definitions yet"
                body="This entry exists, but no definitions have been seeded for it."
              />
            )}
          </section>

          {lemma.partOfSpeech === PartOfSpeech.VERB ? (
            <section
              aria-labelledby="conjugations-heading"
              className="mt-8 border-t border-stone-300 pt-6"
            >
              <SectionHeading
                id="conjugations-heading"
                title="Conjugations"
              />
              <div className="mt-5">
                {lemma.conjugations.length > 0 ? (
                  <ConjugationTable conjugations={lemma.conjugations} />
                ) : (
                  <EmptyPanel
                    title="No conjugation table yet"
                    body="This verb entry has not been seeded with conjugation forms."
                  />
                )}
              </div>
            </section>
          ) : null}

          <SourceAttribution items={sourceAttributions} />
        </article>
      </div>
    </main>
  );
}

function SectionHeading({ id, title }: Readonly<{ id: string; title: string }>) {
  return (
    <h2 className="text-xl font-semibold text-stone-950 sm:text-2xl" id={id}>
      {title}
    </h2>
  );
}

function EmptyPanel({
  body,
  title,
}: Readonly<{
  body: string;
  title: string;
}>) {
  return (
    <div className="mt-5 rounded-lg border border-stone-300 bg-white p-5 text-sm shadow-sm">
      <h3 className="font-semibold text-stone-950">{title}</h3>
      <p className="mt-2 leading-6 text-stone-700">{body}</p>
    </div>
  );
}

type SourceAttributionItem = {
  label: string;
  source: string | null;
  attribution: string | null;
};

function SourceAttribution({
  items,
}: Readonly<{
  items: SourceAttributionItem[];
}>) {
  return (
    <footer className="mt-8 border-t border-stone-300 pt-6">
      <h2 className="text-base font-semibold text-stone-950">
        Source attribution
      </h2>
      {items.length > 0 ? (
        <dl className="mt-3 grid gap-3 rounded-lg border border-stone-300 bg-white p-4 text-sm shadow-sm">
          {items.map((item) => (
            <div
              className="min-w-0"
              key={`${item.label}:${item.source}:${item.attribution}`}
            >
              <dt className="font-semibold text-stone-950">{item.label}</dt>
              <dd className="mt-1 break-words leading-6 text-stone-700">
                {[item.source, item.attribution].filter(Boolean).join(" - ")}
              </dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="mt-3 rounded-lg border border-stone-300 bg-white p-4 text-sm leading-6 text-stone-700 shadow-sm">
          Source information has not been added for this entry yet.
        </p>
      )}
    </footer>
  );
}

type LemmaPageData = Prisma.LemmaGetPayload<{
  include: typeof lemmaPageInclude;
}>;

function collectSourceAttributions(lemma: LemmaPageData) {
  const items: SourceAttributionItem[] = [];
  const seen = new Set<string>();

  function add(
    label: string,
    source: string | null,
    attribution: string | null,
  ) {
    if (!source && !attribution) {
      return;
    }

    const key = `${label}:${source ?? ""}:${attribution ?? ""}`;

    if (seen.has(key)) {
      return;
    }

    seen.add(key);
    items.push({ label, source, attribution });
  }

  add("Entry", lemma.source, lemma.attribution);

  for (const definition of lemma.definitions) {
    add("Definition", definition.source, definition.attribution);

    for (const translation of definition.translations) {
      add("Translation", translation.source, translation.attribution);

      for (const example of translation.examples) {
        add("Example sentence", example.source, example.attribution);
      }
    }

    for (const example of definition.examples) {
      add("Example sentence", example.source, example.attribution);
    }
  }

  for (const conjugation of lemma.conjugations) {
    add("Conjugation table", conjugation.source, conjugation.attribution);
  }

  return items;
}

async function findLemmaForPage(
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

const getLemmaForPage = cache(findLemmaForPage);

const missingEntryMetadata: Metadata = {
  title: "Dictionary entry not found",
  robots: {
    index: false,
    follow: false,
  },
};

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
