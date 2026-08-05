import type { Metadata } from "next";
import { notFound } from "next/navigation";
import GrammarGuideStub from "@/components/grammar/grammar-guide-stub";
import {
  GRAMMAR_GUIDES,
  getGrammarGuideBySegments,
} from "@/lib/grammar/guides";

type GrammarGuidePageProps = {
  params: Promise<{ slug: string[] }>;
};

export const dynamicParams = false;

export function generateStaticParams() {
  return GRAMMAR_GUIDES.filter((guide) => guide.path.startsWith("/grammar/"))
    .map((guide) => ({ slug: guide.path.slice("/grammar/".length).split("/") }));
}

export async function generateMetadata({
  params,
}: GrammarGuidePageProps): Promise<Metadata> {
  const guide = getGrammarGuideBySegments((await params).slug);

  if (!guide) {
    return {
      title: "Grammar guide not found",
      robots: { index: false, follow: false },
    };
  }

  return {
    title: `${guide.titleEn} | English-Portuguese Dictionary`,
    description: guide.summary,
    alternates: { canonical: guide.path },
    robots: { index: false, follow: true },
  };
}

export default async function GrammarGuidePage({
  params,
}: GrammarGuidePageProps) {
  const guide = getGrammarGuideBySegments((await params).slug);

  if (!guide) {
    notFound();
  }

  return <GrammarGuideStub guide={guide} />;
}
