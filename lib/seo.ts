import { formatPartOfSpeech } from "./dictionary/formatters";
import { buildLemmaHref } from "./routes";
import { buildSiteTitle } from "./site";

type LemmaSeoInput = {
  text: string;
  language: "EN" | "PT";
  partOfSpeech: string;
  slug: string;
  hasConjugations: boolean;
  definitions: Array<{
    textEn: string;
    translations: Array<{
      text: string;
    }>;
  }>;
};

export type LemmaSeo = {
  title: string;
  description: string;
  canonicalPath: string;
};

export function buildLemmaSeo(lemma: LemmaSeoInput): LemmaSeo {
  const sourceLanguage = lemma.language === "PT" ? "Portuguese" : "English";
  const targetLanguage = lemma.language === "PT" ? "English" : "Portuguese";
  const dictionaryDirection =
    lemma.language === "PT" ? "Portuguese-English" : "English-Portuguese";
  const partOfSpeech = formatPartOfSpeech(lemma.partOfSpeech);
  const definition = lemma.definitions.find(
    (item) => item.textEn.trim(),
  )?.textEn;
  const translations = unique(
    lemma.definitions.flatMap((item) =>
      item.translations.map((translation) => translation.text.trim()),
    ),
  ).filter(Boolean);
  const descriptionParts = [`${lemma.text}: ${sourceLanguage} ${partOfSpeech}`];

  if (definition) {
    descriptionParts.push(trimFragment(definition, 80));
  }

  if (translations.length > 0) {
    const label = translations.length === 1 ? "translation" : "translations";
    descriptionParts.push(
      `${targetLanguage} ${label}: ${trimFragment(translations.slice(0, 3).join(", "), 48)}`,
    );
  }

  if (!definition && translations.length === 0) {
    descriptionParts.push(
      `View meanings, translations, examples, and usage in the ${dictionaryDirection} Dictionary`,
    );
  }

  const hasPortugueseConjugations =
    lemma.language === "PT" &&
    lemma.partOfSpeech === "VERB" &&
    lemma.hasConjugations;

  return {
    title: buildSiteTitle(
      hasPortugueseConjugations
        ? `${lemma.text} Meaning and Conjugation`
        : `${lemma.text} - ${dictionaryDirection} Dictionary`,
    ),
    description: finishDescription(descriptionParts.join(". ")),
    canonicalPath: buildLemmaHref(lemma),
  };
}

function trimFragment(value: string, maxLength: number) {
  const normalized = value.trim().replace(/\s+/g, " ").replace(/[.!?]+$/, "");

  if (normalized.length <= maxLength) {
    return normalized;
  }

  const shortened = normalized.slice(0, maxLength - 1);
  const lastSpace = shortened.lastIndexOf(" ");
  const boundary = lastSpace > maxLength / 2 ? lastSpace : shortened.length;

  return `${shortened.slice(0, boundary).trimEnd()}...`;
}

function finishDescription(value: string) {
  return /[.!?]$/.test(value) ? value : `${value}.`;
}

function unique(values: string[]) {
  return [...new Set(values)];
}
