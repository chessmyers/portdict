import { normalizeSearchTerm } from "./normalize";
import { rankSuggestions } from "./suggestions";
import { isSearchQueryTooLong } from "./validation";
import type {
  SearchAliasMatch,
  SearchConjugationMatch,
  SearchDataSource,
  SearchLemma,
  SearchMatch,
  SearchMorphology,
  SearchResolutionResult,
} from "./types";

type ResolveSearchOptions = {
  suggestionLimit?: number;
};

const DEFAULT_SUGGESTION_LIMIT = 5;

export async function resolveSearchQuery(
  query: string,
  source: SearchDataSource,
  options: ResolveSearchOptions = {},
): Promise<SearchResolutionResult> {
  if (isSearchQueryTooLong(query)) {
    return {
      kind: "no_match",
      query,
      normalizedQuery: "",
      suggestions: [],
    };
  }

  const normalizedQuery = normalizeSearchTerm(query);
  const suggestionLimit =
    options.suggestionLimit ?? DEFAULT_SUGGESTION_LIMIT;

  if (!normalizedQuery) {
    return {
      kind: "no_match",
      query,
      normalizedQuery,
      suggestions: [],
    };
  }

  const [lemmas, conjugations, aliases, translations] = await Promise.all([
    source.findLemmasByNormalizedText(normalizedQuery),
    source.findConjugationsByNormalizedForm(normalizedQuery),
    source.findAliasesByNormalizedTerm(normalizedQuery),
    source.findTranslationsByNormalizedText(normalizedQuery),
  ]);

  const matches = dedupeMatches([
    ...lemmas.map((lemma) => lemmaToMatch(lemma)),
    ...conjugations.map((conjugation) =>
      conjugationToMatch(conjugation),
    ),
    ...aliases.map((alias) => aliasToMatch(alias)),
    ...translations.map(({ lemma, text, normalizedText }): SearchMatch => ({
      lemma,
      matchKind: "translation",
      matchedText: text,
      normalizedMatchedText: normalizedText,
      description: null,
      morphology: null,
    })),
  ]);

  const [onlyMatch] = matches;
  if (matches.length > 1 || onlyMatch?.matchKind === "translation") {
    return {
      kind: matches.length > 1 ? "ambiguous" : "translation",
      query,
      normalizedQuery,
      matches,
    };
  }

  if (onlyMatch?.matchKind === "lemma") {
    return {
      kind: "direct",
      query,
      normalizedQuery,
      match: onlyMatch,
    };
  }

  if (onlyMatch) {
    return {
      kind: "inflected",
      query,
      normalizedQuery,
      redirectTo: onlyMatch.lemma,
      match: onlyMatch,
    };
  }

  const suggestionCandidates = await source.findSuggestionCandidates(
    normalizedQuery,
    suggestionLimit * 8,
  );

  return {
    kind: "no_match",
    query,
    normalizedQuery,
    suggestions: rankSuggestions(
      normalizedQuery,
      suggestionCandidates,
      suggestionLimit,
      { dedupeByLemma: true },
    ),
  };
}

function lemmaToMatch(lemma: SearchLemma): SearchMatch {
  return {
    lemma,
    matchKind: "lemma",
    matchedText: lemma.text,
    normalizedMatchedText: lemma.normalizedText,
    description: null,
    morphology: null,
  };
}

function conjugationToMatch(
  conjugation: SearchConjugationMatch,
): SearchMatch {
  const morphology = conjugationToMorphology(conjugation);

  return {
    lemma: conjugation.lemma,
    matchKind: "conjugation",
    matchedText: conjugation.form,
    normalizedMatchedText: conjugation.normalizedForm,
    description: conjugation.description,
    morphology,
  };
}

function aliasToMatch(alias: SearchAliasMatch): SearchMatch {
  return {
    lemma: alias.lemma,
    matchKind: "alias",
    matchedText: alias.term,
    normalizedMatchedText: alias.normalizedTerm,
    description: alias.description,
    morphology: null,
  };
}

function conjugationToMorphology(
  conjugation: SearchConjugationMatch,
): SearchMorphology {
  return {
    form: conjugation.form,
    normalizedForm: conjugation.normalizedForm,
    mood: conjugation.mood,
    tense: conjugation.tense,
    person: conjugation.person,
    number: conjugation.number,
    description: conjugation.description,
  };
}

function dedupeMatches(matches: SearchMatch[]) {
  const byLemma = new Map<string, SearchMatch>();

  for (const match of matches) {
    const existing = byLemma.get(match.lemma.id);

    if (!existing || matchPriority(match) > matchPriority(existing)) {
      byLemma.set(match.lemma.id, match);
    }
  }

  return Array.from(byLemma.values()).sort(compareMatches);
}

function matchPriority(match: SearchMatch) {
  switch (match.matchKind) {
    case "lemma":
      return 3;
    case "conjugation":
      return 2;
    case "alias":
      return 1;
    case "translation":
      return 0;
  }
}

function compareMatches(a: SearchMatch, b: SearchMatch) {
  const priorityDifference = matchPriority(b) - matchPriority(a);

  if (priorityDifference !== 0) {
    return priorityDifference;
  }

  const languageDifference = a.lemma.language.localeCompare(b.lemma.language);

  if (languageDifference !== 0) {
    return languageDifference;
  }

  const textDifference = a.lemma.text.localeCompare(b.lemma.text);

  if (textDifference !== 0) {
    return textDifference;
  }

  return (
    a.lemma.partOfSpeech.localeCompare(b.lemma.partOfSpeech) ||
    a.lemma.id.localeCompare(b.lemma.id)
  );
}
