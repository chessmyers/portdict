import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  MAX_LEMMA_SLUG_LENGTH,
  MAX_SEARCH_QUERY_LENGTH,
  validateLemmaSlug,
  validateSearchQuery,
} from "@/lib/search/validation";
import { normalizeSearchTerm } from "@/lib/search/normalize";

describe("search input validation", () => {
  it("normalizes uppercase, accented, unaccented, and punctuated input", () => {
    assert.equal(normalizeSearchTerm("ÁGUA"), "agua");
    assert.equal(normalizeSearchTerm("agua"), "agua");
    assert.equal(normalizeSearchTerm("  “ÁGUA!”  "), "agua");
  });

  it("accepts a normal query and exposes its normalized value", () => {
    assert.deepEqual(validateSearchQuery("  ÁGUA!  "), {
      ok: true,
      query: "ÁGUA!",
      normalizedQuery: "agua",
    });
  });

  it("rejects blank, punctuation-only, control, and overly long queries", () => {
    assert.equal(validateSearchQuery("   ").ok, false);
    assert.deepEqual(validateSearchQuery("..."), {
      ok: false,
      code: "invalid",
      message: "Enter a word, not only punctuation.",
    });
    assert.equal(validateSearchQuery("casa\u0000").ok, false);
    assert.deepEqual(
      validateSearchQuery("a".repeat(MAX_SEARCH_QUERY_LENGTH + 1)),
      {
        ok: false,
        code: "too_long",
        message: `Searches must be ${MAX_SEARCH_QUERY_LENGTH} characters or fewer.`,
      },
    );
  });
});

describe("lemma route validation", () => {
  it("accepts ordinary and encoded slugs", () => {
    assert.equal(validateLemmaSlug("agua"), "agua");
    assert.equal(validateLemmaSlug("caf%C3%A9"), "café");
  });

  it("rejects malformed, path-like, and overly long slugs", () => {
    assert.equal(validateLemmaSlug("%E0%A4%A"), null);
    assert.equal(validateLemmaSlug("casa%2Fextra"), null);
    assert.equal(validateLemmaSlug("a".repeat(MAX_LEMMA_SLUG_LENGTH + 1)), null);
  });
});
