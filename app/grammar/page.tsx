import type { Metadata } from "next";
import GrammarGuideStub from "@/components/grammar/grammar-guide-stub";
import { getGuideByPath } from "@/lib/grammar/guides";

const guide =
  getGuideByPath("/grammar") ??
  missingGuide("The Portuguese grammar guide is not configured.");

export const metadata: Metadata = {
  title: `${guide.titleEn} | English-Portuguese Dictionary`,
  description: guide.summary,
  alternates: { canonical: guide.path },
  robots: { index: false, follow: true },
};

export default function GrammarPage() {
  return <GrammarGuideStub guide={guide} />;
}

function missingGuide(message: string): never {
  throw new Error(message);
}
