import { Language, PartOfSpeech } from "@prisma/client";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import DefinitionsSection from "@/components/dictionary/definitions-section";
import ConjugationTable from "@/components/dictionary/conjugation-table";
import { SearchBox } from "@/components/search/search-box";
import { buildFormNotice, getVerbNominalForms } from "@/lib/lemma-detail";
import { validateSearchQuery } from "@/lib/search";
import { buildLemmaSeo } from "@/lib/seo";
import SearchContextBanner from "@/components/search/search-context-banner";
import WordHeaderCard from "@/components/dictionary/word-header-card";
import SectionHeading from "@/components/dictionary/section-heading";
import TextPanel from "@/components/ui/text-panel";
import { findLemmaForPage } from "@/lib/dictionary/lemma-page-query";
import { formatLanguage } from "@/lib/dictionary/formatters";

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
  const nominalForms = getVerbNominalForms(lemma.conjugations);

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
            <SearchContextBanner
              queriedWord={formNotice.form}
              description={formNotice.description}
              lemmaText={formNotice.lemmaText}
            />
          ) : null}

          <WordHeaderCard
            language={formatLanguage(lemma.language)}
            partOfSpeech={lemma.partOfSpeech}
            lemma={lemma.text}
            verbGerundForm={nominalForms.gerund}
            verbParticipleForm={nominalForms.participle}
            gender={lemma.gender}
            summary={lemma.notes}
          />

          <SectionHeading id="definitions-heading" title="Definitions &amp; translations" />
          <DefinitionsSection senses={lemma.definitions} />

          {lemma.partOfSpeech === PartOfSpeech.VERB ? (
            <section
              aria-labelledby="conjugations-heading"
              className="mt-8 border-t border-stone-300 pt-6"
            >
              <SectionHeading id="conjugations-heading" title="Conjugations" />
              <div className="mt-5">
                {lemma.conjugations.length > 0 ? (
                  <ConjugationTable lemma={lemma} />
                ) : (
                  <TextPanel
                    title="No conjugation table yet"
                    body="This verb entry has not been seeded with conjugation forms."
                  />
                )}
              </div>
            </section>
          ) : null}
        </article>
      </div>
    </main>
  );
}

const getLemmaForPage = cache(findLemmaForPage);

const missingEntryMetadata: Metadata = {
  title: "Dictionary entry not found",
  robots: {
    index: false,
    follow: false,
  },
};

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
