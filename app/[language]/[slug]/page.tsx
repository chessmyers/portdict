import { Language, PartOfSpeech } from "@prisma/client";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import DefinitionsSection from "@/components/dictionary/definitions-section";
import ConjugationTable from "@/components/dictionary/conjugation-table";
import EnglishVerbForms from "@/components/dictionary/english-verb-forms";
import { SearchBox } from "@/components/search/search-box";
import {
  buildFormNotice,
  getSummaryTranslations,
  getVerbNominalForms,
} from "@/lib/lemma-detail";
import { validateSearchQuery } from "@/lib/search";
import { buildLemmaSeo } from "@/lib/seo";
import SearchContextBanner from "@/components/search/search-context-banner";
import WordHeaderCard from "@/components/dictionary/word-header-card";
import SectionHeading from "@/components/dictionary/section-heading";
import TextPanel from "@/components/ui/text-panel";
import { findLemmaForPage } from "@/lib/dictionary/lemma-page-query";
import { getPronunciationUrls } from "@/lib/dictionary/pronunciation";
import { getSingleParam } from "@/lib/http/search-params";
import { parseLanguageSegment } from "@/lib/routes";
import { buildSiteTitle } from "@/lib/site";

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

  const seo = buildLemmaSeo({
    ...lemma,
    hasConjugations: lemma.conjugations.length > 0,
  });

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
  const translations = getSummaryTranslations(lemma.definitions);
  const pronunciationByConjugationId = lemma.language === Language.PT
    ? Object.fromEntries(
      lemma.conjugations
        .filter(({ form, isDefective }) => !isDefective && form.trim())
        .map(({ id, form }) => [id, getPronunciationUrls(form)]),
    )
    : {};

  return (
    <main className="min-h-screen px-4 py-5 sm:px-6 sm:py-8">
      <div className="mx-auto max-w-5xl">
        <header>
          <SearchBox defaultQuery={searchedForm || lemma.text} />
        </header>

        <article aria-labelledby="lemma-heading" className="mt-8 min-w-0">
          {formNotice ? (
            <SearchContextBanner
              queriedWord={formNotice.form}
              description={formNotice.description}
              lemmaText={formNotice.lemmaText}
              conjugationsHref={
                lemma.partOfSpeech === PartOfSpeech.VERB && lemma.conjugations.length > 0
                  ? "#conjugations-heading"
                  : undefined
              }
            />
          ) : null}

          <WordHeaderCard
            language={lemma.language}
            partOfSpeech={lemma.partOfSpeech}
            lemma={lemma.text}
            verbGerundForm={nominalForms.gerund}
            verbParticipleForms={nominalForms.participles}
            gender={lemma.gender}
            isIrregular={lemma.isIrregular}
            translations={translations}
            usageLabels={lemma.usageLabels}
            contractionParts={lemma.contractionParts}
            forms={lemma.aliases}
            searchedForm={searchedForm}
          />

          <SectionHeading id="definitions-heading" title="Definitions" />
          <DefinitionsSection senses={lemma.definitions} image={lemma.image} />

          {lemma.partOfSpeech === PartOfSpeech.VERB ? (
            <section
              aria-labelledby="conjugations-heading"
              className="mt-8 border-t border-border pt-6"
            >
              <SectionHeading id="conjugations-heading" title="Conjugations" />
              <div className="mt-5">
                {lemma.conjugations.length > 0 ? (
                  lemma.language === Language.EN ? (
                    <EnglishVerbForms lemma={lemma} />
                  ) : (
                    <ConjugationTable
                      lemma={lemma}
                      pronunciationByConjugationId={pronunciationByConjugationId}
                      searchedForm={searchedForm}
                    />
                  )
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
  title: buildSiteTitle("Dictionary entry not found"),
  robots: {
    index: false,
    follow: false,
  },
};
