import type { Metadata } from "next";
import GrammarGuideStub from "@/components/grammar/grammar-guide-stub";
import { HOW_TO_USE_PATH, getGuideByPath } from "@/lib/grammar/guides";

const guide =
  getGuideByPath(HOW_TO_USE_PATH) ??
  missingGuide("The dictionary usage guide is not configured.");

export const metadata: Metadata = {
  title: `${guide.titleEn} | English-Portuguese Dictionary`,
  description: guide.summary,
  alternates: { canonical: guide.path },
  robots: { index: false, follow: true },
};

export default function HowToUseDictionaryPage() {
  return <GrammarGuideStub guide={guide} />;
}

function missingGuide(message: string): never {
  throw new Error(message);
}
