import type { SearchLemma } from "@/lib/search";

type LemmaHrefOptions = {
  form?: string;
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
  lemma: Pick<SearchLemma, "language" | "slug">,
  options: LemmaHrefOptions = {},
) {
  const language = LANGUAGE_SEGMENTS[lemma.language];
  const path = `/${language}/${encodeURIComponent(lemma.slug)}`;
  const params = new URLSearchParams();

  if (options.form) {
    params.set("form", options.form);
  }

  const queryString = params.toString();

  return queryString ? `${path}?${queryString}` : path;
}
