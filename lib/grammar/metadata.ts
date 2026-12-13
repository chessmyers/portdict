import type { Metadata } from "next";
import type { GrammarGuide } from "@/lib/grammar/guides";
import { buildSiteTitle } from "@/lib/site";

export function buildGuideMetadata(guide: GrammarGuide): Metadata {
  const isPublished = guide.status === "published";

  return {
    title: buildSiteTitle(guide.seoTitle ?? guide.titleEn),
    description: guide.summary,
    alternates: { canonical: guide.path },
    robots: { index: isPublished, follow: true },
  };
}
