import { normalizeSearchTerm } from "./normalize";

export const MAX_SEARCH_QUERY_LENGTH = 100;
export const MAX_LEMMA_SLUG_LENGTH = 160;

export type SearchQueryValidation =
  | {
      ok: true;
      query: string;
      normalizedQuery: string;
    }
  | {
      ok: false;
      code: "empty" | "invalid" | "too_long";
      message: string;
    };

export function validateSearchQuery(value: unknown): SearchQueryValidation {
  if (typeof value !== "string") {
    return invalidSearchQuery();
  }

  const query = value.trim();

  if (!query) {
    return {
      ok: false,
      code: "empty",
      message: "Enter a word to search.",
    };
  }

  if (query.length > MAX_SEARCH_QUERY_LENGTH) {
    return {
      ok: false,
      code: "too_long",
      message: `Searches must be ${MAX_SEARCH_QUERY_LENGTH} characters or fewer.`,
    };
  }

  if (hasControlCharacters(query)) {
    return invalidSearchQuery();
  }

  const normalizedQuery = normalizeSearchTerm(query);

  if (!normalizedQuery) {
    return invalidSearchQuery("Enter a word, not only punctuation.");
  }

  return {
    ok: true,
    query,
    normalizedQuery,
  };
}

export function isSearchQueryTooLong(value: string) {
  return value.trim().length > MAX_SEARCH_QUERY_LENGTH;
}

export function validateLemmaSlug(value: unknown) {
  if (typeof value !== "string" || !value || value.length > MAX_LEMMA_SLUG_LENGTH) {
    return null;
  }

  let decodedValue: string;

  try {
    decodedValue = decodeURIComponent(value);
  } catch {
    return null;
  }

  const slug = decodedValue.trim();

  if (
    !slug ||
    slug.length > MAX_LEMMA_SLUG_LENGTH ||
    hasControlCharacters(slug) ||
    slug.includes("/") ||
    slug.includes("\\")
  ) {
    return null;
  }

  return slug;
}

function hasControlCharacters(value: string) {
  return /[\u0000-\u001f\u007f]/.test(value);
}

function invalidSearchQuery(
  message = "Enter a valid English or Portuguese word.",
): SearchQueryValidation {
  return {
    ok: false,
    code: "invalid",
    message,
  };
}
