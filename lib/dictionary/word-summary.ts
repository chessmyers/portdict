import { Language, PartOfSpeech, type Gender } from "@prisma/client";
import { formatGender } from "@/lib/dictionary/formatters";
import { toTitleCase } from "@/lib/utils";

export type WordSummaryInput = {
  language: Language;
  partOfSpeech: PartOfSpeech;
  lemma: string;
  gender: Gender | null;
  isIrregular: boolean | null;
  primaryTranslation: string | null;
};

export function generateWordSummary({
  gender,
  isIrregular,
  language,
  lemma,
  partOfSpeech,
  primaryTranslation,
}: WordSummaryInput) {
  const translation = primaryTranslation?.trim();
  const meaning = translation
    ? ` meaning ${
        partOfSpeech === PartOfSpeech.VERB && language === Language.PT
          ? /^to\b/i.test(translation)
            ? translation
            : `to ${translation}`
          : translation
      }`
    : "";

  if (partOfSpeech === PartOfSpeech.VERB) {
    const regularity =
      isIrregular === null ? null : isIrregular ? "Irregular" : "Regular";
    const conjugationEnding =
      language === Language.PT && isIrregular !== null
        ? `-${Array.from(lemma.trim()).slice(-2).join("").toLocaleLowerCase("pt")}`
        : null;
    const description = [regularity, conjugationEnding, "verb"]
      .filter((value): value is string => Boolean(value))
      .join(" ");

    // Potential outputs: "Regular -er verb meaning to eat."
    //                    "Irregular verb meaning comer."
    return `${description.charAt(0).toUpperCase()}${description.slice(1)}${meaning}.`;
  }

  const partOfSpeechLabel = partOfSpeech.toLocaleLowerCase().replace(/_/g, " ");
  const genderLabel = gender ? `${formatGender(gender)} ` : "";
  const description = genderLabel
    ? `${genderLabel}${partOfSpeechLabel}`
    : toTitleCase(partOfSpeechLabel);

  // Potential outputs: "Feminine noun meaning house."
  //                    "Adverb meaning how."
  return `${description}${meaning}.`;
}
