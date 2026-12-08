import { PronunciationButtons } from "@/components/ui/play-aloud-button";
import { getPronunciationUrls, type PronunciationLocale } from "@/lib/dictionary/pronunciation";

export default function WordPronunciationPlayback({
  spelling,
  locale,
}: {
  spelling: string;
  locale: PronunciationLocale;
}) {
  return (
    <span className="mt-1.5 block">
      <PronunciationButtons
        spelling={spelling}
        urls={getPronunciationUrls(spelling)}
        locale={locale}
      />
    </span>
  );
}
