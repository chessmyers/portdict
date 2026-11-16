import { Language, PartOfSpeech, type Gender } from "@prisma/client";
import { formatGender } from "@/lib/dictionary/formatters";
import { toTitleCase } from "@/lib/utils";

export type WordSummaryInput = {
  language: Language;
  partOfSpeech: PartOfSpeech;
  lemma: string;
  gender: Gender | null;
  isIrregular: boolean | null;
  translations: readonly string[];
};

export function generateWordSummary(input: WordSummaryInput) {
  return generateWordSummaryParts(input)
    .map(({ value }) => value)
    .join("");
}

export function generateWordSummaryParts({
  gender,
  isIrregular,
  language,
  lemma,
  partOfSpeech,
  translations,
}: WordSummaryInput): { type: "literal" | "element"; value: string }[] {
  const meanings = translations
    .map((translation) => translation.trim())
    .filter(Boolean)
    .map((translation) =>
      partOfSpeech === PartOfSpeech.VERB && language === Language.PT
        ? /^to\b/i.test(translation)
          ? translation
          : `to ${translation}`
        : translation,
    );
  const meaning: { type: "literal" | "element"; value: string }[] = meanings.length
    ? [
        { type: "literal", value: " meaning " },
        ...new Intl.ListFormat("en", { type: "disjunction" }).formatToParts(meanings),
      ]
    : [];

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
    return [
      {
        type: "literal",
        value: `${description.charAt(0).toUpperCase()}${description.slice(1)}`,
      },
      ...meaning,
      { type: "literal", value: "." },
    ];
  }

  const partOfSpeechLabel = partOfSpeech.toLocaleLowerCase().replace(/_/g, " ");
  const genderLabel = gender ? `${formatGender(gender)} ` : "";
  const description = genderLabel
    ? `${genderLabel}${partOfSpeechLabel}`
    : toTitleCase(partOfSpeechLabel);

  // Potential outputs: "Feminine noun meaning house."
  //                    "Adverb meaning how."
  return [
    { type: "literal", value: description },
    ...meaning,
    { type: "literal", value: "." },
  ];
}
