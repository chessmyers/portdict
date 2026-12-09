import type { Metadata } from "next";
import { notFound } from "next/navigation";
import GrammarGuideLayout from "@/components/grammar/grammar-guide-page";
import { loadGuideContent } from "@/lib/grammar/content";
import {
  GRAMMAR_GUIDES,
  getGrammarGuideBySegments,
} from "@/lib/grammar/guides";
import { buildGuideMetadata } from "@/lib/grammar/metadata";
import { buildSiteTitle } from "@/lib/site";

type GrammarGuidePageProps = {
  params: Promise<{ slug: string[] }>;
};

export const dynamicParams = false;

const RETIRED_GUIDE_SLUGS = [
  "lemmas-and-forms",
  "gender-and-number",
  "parts-of-speech",
  "verb-conjugations",
  "ambiguity-and-context",
];

export function generateStaticParams() {
  const guides = GRAMMAR_GUIDES.filter((guide) => guide.path.startsWith("/grammar/"))
    .map((guide) => ({ slug: guide.path.slice("/grammar/".length).split("/") }));

  // Prerender the 404s so these paths never fall through to the streaming dictionary route.
  return [...guides, ...RETIRED_GUIDE_SLUGS.map((slug) => ({ slug: [slug] }))];
}

export async function generateMetadata({
  params,
}: GrammarGuidePageProps): Promise<Metadata> {
  const guide = getGrammarGuideBySegments((await params).slug);

  if (!guide) {
    return {
      title: buildSiteTitle("Grammar guide not found"),
      robots: { index: false, follow: false },
    };
  }

  return buildGuideMetadata(guide);
}

export default async function GrammarGuidePage({
  params,
}: GrammarGuidePageProps) {
  const guide = getGrammarGuideBySegments((await params).slug);

  if (!guide) {
    notFound();
  }

  const Content = await loadGuideContent(guide.path);

  return (
    <GrammarGuideLayout guide={guide}>
      <Content />
    </GrammarGuideLayout>
  );
}
