import type { SearchLemma } from "@/lib/search";

type LemmaHrefOptions = {
  form?: string;
  unique?: boolean;
};

type DictionaryLanguage = SearchLemma["language"];

const LANGUAGE_SEGMENTS = {
  EN: "en",
  PT: "pt",
} satisfies Record<SearchLemma["language"], string>;

export function parseLanguageSegment(
  segment: string,
): DictionaryLanguage | null {
  const language = (Object.keys(LANGUAGE_SEGMENTS) as DictionaryLanguage[]).find(
    (candidate) => LANGUAGE_SEGMENTS[candidate] === segment,
  );

  return language ?? null;
}

export function buildLemmaHref(
  lemma: Pick<
    SearchLemma,
    "language" | "slug" | "normalizedText" | "partOfSpeech"
  >,
  options: LemmaHrefOptions = {},
) {
  const language = LANGUAGE_SEGMENTS[lemma.language];
  const segment = options.unique ? lemma.slug : cleanLemmaSegment(lemma);
  const path = `/${language}/${encodeURIComponent(segment)}`;
  const params = new URLSearchParams();

  if (options.form) {
    params.set("form", options.form);
  }

  const queryString = params.toString();

  return queryString ? `${path}?${queryString}` : path;
}

function cleanLemmaSegment(
  lemma: Pick<SearchLemma, "slug" | "normalizedText" | "partOfSpeech">,
) {
  const normalizedSegment = lemma.normalizedText
    .trim()
    .replace(/\s+/g, "-");
  const suffix = `-${lemma.partOfSpeech.toLocaleLowerCase()}`;

  if (lemma.slug === normalizedSegment || !lemma.slug.endsWith(suffix)) {
    return lemma.slug;
  }

  const slugWithoutSuffix = lemma.slug.slice(0, -suffix.length);

  return slugWithoutSuffix === normalizedSegment ? normalizedSegment : lemma.slug;
}
