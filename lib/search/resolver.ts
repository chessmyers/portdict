import { normalizeSearchTerm } from "./normalize";
import type {
  SearchAliasMatch,
  SearchConjugationMatch,
  SearchDataSource,
  SearchLemma,
  SearchMatch,
  SearchMorphology,
  SearchResolutionResult,
  SearchSuggestion,
  SearchSuggestionCandidate,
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

  const [lemmas, conjugations, aliases] = await Promise.all([
    source.findLemmasByNormalizedText(normalizedQuery),
    source.findConjugationsByNormalizedForm(normalizedQuery),
    source.findAliasesByNormalizedTerm(normalizedQuery),
  ]);

  const matches = dedupeMatches([
    ...lemmas.map((lemma) => lemmaToMatch(lemma)),
    ...conjugations.map((conjugation) =>
      conjugationToMatch(conjugation),
    ),
    ...aliases.map((alias) => aliasToMatch(alias)),
  ]);

  if (matches.length > 1) {
    return {
      kind: "ambiguous",
      query,
      normalizedQuery,
      matches,
    };
  }

  const [onlyMatch] = matches;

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

  return a.lemma.partOfSpeech.localeCompare(b.lemma.partOfSpeech);
}

function rankSuggestions(
  normalizedQuery: string,
  candidates: SearchSuggestionCandidate[],
  limit: number,
) {
  const suggestionsByKey = new Map<string, SearchSuggestion>();

  for (const candidate of candidates) {
    const score = scoreSuggestion(normalizedQuery, candidate.normalizedText);

    if (score === null) {
      continue;
    }

    const key = `${candidate.lemma.id}:${candidate.normalizedText}`;
    const suggestion: SearchSuggestion = {
      ...candidate,
      score,
    };
    const existing = suggestionsByKey.get(key);

    if (!existing || suggestion.score < existing.score) {
      suggestionsByKey.set(key, suggestion);
    }
  }

  return Array.from(suggestionsByKey.values())
    .sort((a, b) => {
      const scoreDifference = a.score - b.score;

      if (scoreDifference !== 0) {
        return scoreDifference;
      }

      return a.text.localeCompare(b.text);
    })
    .slice(0, limit);
}

function scoreSuggestion(normalizedQuery: string, candidate: string) {
  if (candidate.startsWith(normalizedQuery)) {
    return candidate.length - normalizedQuery.length;
  }

  const containsIndex = candidate.indexOf(normalizedQuery);

  if (containsIndex >= 0) {
    return 20 + containsIndex + candidate.length - normalizedQuery.length;
  }

  const distance = levenshteinDistance(normalizedQuery, candidate);
  const threshold = Math.max(2, Math.floor(normalizedQuery.length / 3));

  if (distance <= threshold) {
    return 40 + distance;
  }

  return null;
}

function levenshteinDistance(a: string, b: string) {
  const previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  const current = Array.from({ length: b.length + 1 }, () => 0);

  for (let aIndex = 1; aIndex <= a.length; aIndex += 1) {
    current[0] = aIndex;

    for (let bIndex = 1; bIndex <= b.length; bIndex += 1) {
      const cost = a[aIndex - 1] === b[bIndex - 1] ? 0 : 1;

      current[bIndex] = Math.min(
        current[bIndex - 1] + 1,
        previous[bIndex] + 1,
        previous[bIndex - 1] + cost,
      );
    }

    previous.splice(0, previous.length, ...current);
  }

  return previous[b.length];
}
