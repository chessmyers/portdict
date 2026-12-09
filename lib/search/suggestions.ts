import { buildLemmaHref } from "@/lib/routes";
import { normalizeSearchTerm } from "./normalize";
import { isSearchQueryTooLong } from "./validation";
import type {
  SearchDataSource,
  SearchSuggestion,
  SearchSuggestionCandidate,
} from "./types";

const DEFAULT_SUGGESTION_LIMIT = 10;
const SUBSTRING_SCORE = 4000;
const TYPO_SCORE = 5000;

export type SuggestionResponseItem = {
  displayText: string;
  normalizedText: string;
  language: SearchSuggestion["lemma"]["language"];
  partOfSpeech: SearchSuggestion["lemma"]["partOfSpeech"];
  gender: SearchSuggestion["lemma"]["gender"];
  kind: SearchSuggestion["source"];
  matchedTranslation?: string;
  formSource: SearchSuggestion["formSource"];
  description: string | null;
  shortDefinition: string | null;
  formLabel: string | null;
  href: string;
  rootLemma: {
    text: string;
    normalizedText: string;
    language: SearchSuggestion["lemma"]["language"];
    partOfSpeech: SearchSuggestion["lemma"]["partOfSpeech"];
    href: string;
  } | null;
};

export async function suggestSearch(
  query: string,
  options: {
    limit?: number;
    source?: SearchDataSource;
  } = {},
) {
  if (isSearchQueryTooLong(query)) {
    return [];
  }

  const normalizedQuery = normalizeSearchTerm(query);
  const limit = clampSuggestionLimit(
    options.limit ?? DEFAULT_SUGGESTION_LIMIT,
  );

  if (!normalizedQuery) {
    return [];
  }

  const source = options.source ?? (await getDefaultSearchDataSource());
  return findRankedSuggestions(normalizedQuery, source, limit);
}

export async function findRankedSuggestions(
  normalizedQuery: string,
  source: SearchDataSource,
  limit: number,
  options: { dedupeByLemma?: boolean } = {},
) {
  if (limit <= 0) return [];

  const candidateLimit = limit * 8;
  const candidates = [...await source.findSuggestionCandidates(normalizedQuery, candidateLimit, "prefix")];
  let suggestions = rankSuggestions(normalizedQuery, candidates, limit, options);

  // LIKE patterns without a whole trigram can scan the entire index.
  if (!/[a-z0-9]{3}/.test(normalizedQuery)) {
    return suggestions;
  }

  if ((suggestions[limit - 1]?.score ?? Infinity) >= SUBSTRING_SCORE) {
    candidates.push(...await source.findSuggestionCandidates(normalizedQuery, candidateLimit, "substring"));
    suggestions = rankSuggestions(normalizedQuery, candidates, limit, options);
  }

  if (normalizedQuery.length >= 4 && (suggestions[limit - 1]?.score ?? Infinity) >= TYPO_SCORE) {
    candidates.push(...await source.findSuggestionCandidates(normalizedQuery, candidateLimit, "typo"));
    suggestions = rankSuggestions(normalizedQuery, candidates, limit, options);
  }

  return suggestions;
}

async function getDefaultSearchDataSource() {
  const { prismaSearchDataSource } = await import("./prisma-source");

  return prismaSearchDataSource;
}

export function toSuggestionResponseItem(
  suggestion: SearchSuggestion,
): SuggestionResponseItem {
  const href = buildLemmaHref(suggestion.lemma, {
    form: suggestion.source === "form" ? suggestion.text : undefined,
  });
  const isTranslation = suggestion.source === "translation";

  return {
    displayText: isTranslation ? suggestion.lemma.text : suggestion.text,
    normalizedText: suggestion.normalizedText,
    language: suggestion.lemma.language,
    partOfSpeech: suggestion.lemma.partOfSpeech,
    gender: suggestion.lemma.gender,
    kind: suggestion.source,
    ...(isTranslation ? { matchedTranslation: suggestion.text } : {}),
    formSource: suggestion.formSource,
    description: suggestion.description,
    shortDefinition: suggestion.lemma.shortDefinition,
    formLabel: suggestion.formLabel ?? null,
    href,
    rootLemma:
      suggestion.source === "form"
        ? {
            text: suggestion.lemma.text,
            normalizedText: suggestion.lemma.normalizedText,
            language: suggestion.lemma.language,
            partOfSpeech: suggestion.lemma.partOfSpeech,
            href: buildLemmaHref(suggestion.lemma),
          }
        : null,
  };
}

export function rankSuggestions(
  normalizedQuery: string,
  candidates: SearchSuggestionCandidate[],
  limit: number,
  { dedupeByLemma = false }: { dedupeByLemma?: boolean } = {},
) {
  const suggestionsByKey = new Map<string, SearchSuggestion>();

  for (const candidate of candidates) {
    const score = scoreSuggestion(normalizedQuery, candidate);

    if (score === null) {
      continue;
    }

    let key = candidate.lemma.id;
    if (!dedupeByLemma) {
      key = candidate.source === "translation"
        ? `translation:${candidate.lemma.id}`
        : `${candidate.lemma.id}:${candidate.normalizedText}`;
    }
    const suggestion: SearchSuggestion = {
      ...candidate,
      score,
    };
    const existing = suggestionsByKey.get(key);

    if (!existing || compareSuggestions(suggestion, existing) < 0) {
      suggestionsByKey.set(key, suggestion);
    }
  }

  return Array.from(suggestionsByKey.values())
    .sort(compareSuggestions)
    .slice(0, limit);
}

function scoreSuggestion(
  normalizedQuery: string,
  candidate: SearchSuggestionCandidate,
) {
  const { normalizedText } = candidate;

  if (normalizedText.startsWith(normalizedQuery)) {
    const extraLength = normalizedText.length - normalizedQuery.length;

    switch (candidate.source) {
      case "lemma":
        return extraLength;
      case "form":
        return extraLength === 0 ? 1000 : 3000 + extraLength;
      case "translation":
        return 2000 + extraLength;
    }
  }

  if (candidate.source === "translation") {
    return null;
  }

  const containsIndex = normalizedText.indexOf(normalizedQuery);

  if (containsIndex >= 0) {
    return (
      SUBSTRING_SCORE +
      containsIndex * 10 +
      normalizedText.length -
      normalizedQuery.length
    );
  }

  const distance = levenshteinDistance(normalizedQuery, normalizedText);
  const threshold = suggestionEditDistanceLimit(normalizedQuery);

  if (distance <= threshold) {
    return TYPO_SCORE + distance * 10 + normalizedText.length;
  }

  return null;
}

export function suggestionEditDistanceLimit(query: string) {
  return Math.max(2, Math.floor(query.length / 3));
}

function compareSuggestions(a: SearchSuggestion, b: SearchSuggestion) {
  const scoreDifference = a.score - b.score;

  if (scoreDifference !== 0) {
    return scoreDifference;
  }

  const languageDifference = a.lemma.language.localeCompare(b.lemma.language);

  if (languageDifference !== 0) {
    return languageDifference;
  }

  const textDifference = a.source === "translation" && b.source === "translation"
    ? a.normalizedText.localeCompare(b.normalizedText) || a.lemma.text.localeCompare(b.lemma.text)
    : a.text.localeCompare(b.text);

  if (textDifference !== 0) {
    return textDifference;
  }

  return (
    a.lemma.partOfSpeech.localeCompare(b.lemma.partOfSpeech) ||
    a.lemma.id.localeCompare(b.lemma.id) ||
    suggestionPriority(b) - suggestionPriority(a)
  );
}

function suggestionPriority(suggestion: SearchSuggestion) {
  if (suggestion.source === "lemma") {
    return 2;
  }

  return suggestion.formSource === "conjugation" ? 1 : 0;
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

function clampSuggestionLimit(limit: number) {
  if (!Number.isFinite(limit)) {
    return DEFAULT_SUGGESTION_LIMIT;
  }

  return Math.min(Math.max(Math.trunc(limit), 1), DEFAULT_SUGGESTION_LIMIT);
}
