import type { Metadata } from "next";
import type { GrammarGuide } from "@/lib/grammar/guides";

export function buildGuideMetadata(guide: GrammarGuide): Metadata {
  const isPublished = guide.status === "published";

  return {
    title: `${guide.titleEn} | English-Portuguese Dictionary`,
    description: guide.summary,
    alternates: { canonical: guide.path },
    robots: { index: isPublished, follow: true },
  };
}
