import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  COMMON_IRREGULAR_VERBS,
  filterIrregularVerbs,
  getIrregularVerbHref,
} from "@/lib/grammar/irregular-verbs";
import { HEADER_GRAMMAR_PATHS, getGuideByPath, getGuideBreadcrumbs } from "@/lib/grammar/guides";

describe("common irregular verbs", () => {
  it("provides 20 unique entries in Portuguese alphabetical order", () => {
    const texts = COMMON_IRREGULAR_VERBS.map((verb) => verb.text);
    assert.equal(texts.length, 20);
    assert.equal(new Set(texts).size, 20);
    assert.equal(new Set(COMMON_IRREGULAR_VERBS.map((verb) => verb.slug)).size, 20);
    assert.deepEqual(texts, [...texts].sort((a, b) => a.localeCompare(b, "pt")));
  });

  it("finds Portuguese verbs and English meanings regardless of case or accents", () => {
    assert.deepEqual(filterIrregularVerbs("  PÔR  ").map((verb) => verb.text), ["pôr"]);
    assert.deepEqual(filterIrregularVerbs("por").map((verb) => verb.text), ["pôr"]);
    assert.deepEqual(filterIrregularVerbs("SLEEP").map((verb) => verb.text), ["dormir"]);
    assert.deepEqual(filterIrregularVerbs("to be").map((verb) => verb.text), ["estar", "poder", "ser"]);
    assert.deepEqual(filterIrregularVerbs("\t "), COMMON_IRREGULAR_VERBS);
    assert.deepEqual(filterIrregularVerbs("xyz-no-matching-verb"), []);
  });

  it("preserves stored identity when linking to dictionary conjugations", () => {
    const por = COMMON_IRREGULAR_VERBS.find((verb) => verb.text === "pôr");
    assert.ok(por);
    assert.equal(getIrregularVerbHref(por), "/pt/p%C3%B4r-verb#conjugations-heading");
    assert.equal(por.slug, "pôr-verb");
    assert.equal(getIrregularVerbHref(COMMON_IRREGULAR_VERBS[0]), "/pt/dar-verb#conjugations-heading");
  });

  it("appears after tables in navigation with the matching breadcrumb parent", () => {
    const guide = getGuideByPath("/grammar/irregular-verbs");
    assert.ok(guide);
    assert.deepEqual(HEADER_GRAMMAR_PATHS.slice(0, 2), ["/grammar/conjugation-tables", guide.path]);
    assert.deepEqual(getGuideBreadcrumbs(guide).map((crumb) => crumb.path), ["/grammar/conjugation-tables", guide.path]);
  });
});
