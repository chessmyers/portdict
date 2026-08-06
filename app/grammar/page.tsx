import type { Metadata } from "next";
import GrammarGuidePage from "@/components/grammar/grammar-guide-page";
import { loadGuideContent } from "@/lib/grammar/content";
import { getGuideByPath } from "@/lib/grammar/guides";
import { buildGuideMetadata } from "@/lib/grammar/metadata";

const guide =
  getGuideByPath("/grammar") ??
  missingGuide("The Portuguese grammar guide is not configured.");

export const metadata: Metadata = buildGuideMetadata(guide);

export default async function GrammarPage() {
  const Content = await loadGuideContent(guide.path);

  return (
    <GrammarGuidePage guide={guide}>
      <Content />
    </GrammarGuidePage>
  );
}

function missingGuide(message: string): never {
  throw new Error(message);
}
