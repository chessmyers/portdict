import { prismaSearchDataSource } from "./prisma-source";
import { resolveSearchQuery } from "./resolver";

export { normalizeSearchTerm } from "./normalize";
export {
  MAX_LEMMA_SLUG_LENGTH,
  MAX_SEARCH_QUERY_LENGTH,
  validateLemmaSlug,
  validateSearchQuery,
} from "./validation";
export type { SearchQueryValidation } from "./validation";
export { resolveSearchQuery } from "./resolver";
export {
  rankSuggestions,
  suggestSearch,
  toSuggestionResponseItem,
} from "./suggestions";
export type { SuggestionResponseItem } from "./suggestions";
export type {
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

export function resolveSearch(query: string) {
  return resolveSearchQuery(query, prismaSearchDataSource);
}
