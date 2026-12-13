import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { GUIDE_CONTENT_PATHS } from "@/lib/grammar/content";
import {
  GRAMMAR_GUIDES,
  HEADER_GRAMMAR_PATHS,
  NOMINAL_FORM_GUIDE_PATHS,
  WORD_FORM_GUIDE_HREFS,
  getConjugationGuideHref,
  getGrammarGuideBySegments,
  getGuideByPath,
  getGuideBreadcrumbs,
  getGuideChildren,
} from "@/lib/grammar/guides";
import { buildGuideMetadata } from "@/lib/grammar/metadata";

describe("grammar guide registry", () => {
  it("contains unique, connected routes for the approved guide hierarchy", () => {
    const paths = GRAMMAR_GUIDES.map((guide) => guide.path);

    assert.equal(new Set(paths).size, paths.length);
    assert.deepEqual(
      GRAMMAR_GUIDES.filter((guide) => guide.path.startsWith("/grammar/"))
        .map((guide) => guide.path)
        .sort(),
      expectedGrammarPaths.sort(),
    );

    for (const guide of GRAMMAR_GUIDES) {
      if (guide.parentPath) {
        assert.ok(
          getGuideByPath(guide.parentPath),
          `Missing parent guide for ${guide.path}`,
        );
      }
    }
  });

  it("resolves configured route segments and rejects unknown routes", () => {
    assert.equal(
      getGrammarGuideBySegments([
        "verb-conjugations",
        "indicative",
        "preterite-perfect",
      ])?.titlePt,
      "Pretérito perfeito simples",
    );
    assert.equal(getGrammarGuideBySegments(["not-configured"]), null);
    assert.equal(getGuideByPath("/grammar"), null);
    assert.equal(getGuideByPath("/grammar/ambiguity-and-context"), null);
    assert.equal(getGrammarGuideBySegments(["verb-conjugations"]), null);
  });

  it("rejects removed introductory guide routes", () => {
    for (const slug of ["lemmas-and-forms", "gender-and-number", "parts-of-speech"]) {
      const path = `/grammar/${slug}`;

      assert.equal(getGuideByPath(path), null);
      assert.equal(getGrammarGuideBySegments([slug]), null);
      assert.ok(!GUIDE_CONTENT_PATHS.includes(path));
      assert.ok(!HEADER_GRAMMAR_PATHS.some((headerPath) => headerPath === path));
    }
  });

  it("rejects the removed dictionary usage guide", () => {
    const path = "/guides/how-to-use-the-dictionary";

    assert.equal(getGuideByPath(path), null);
    assert.ok(!GUIDE_CONTENT_PATHS.includes(path));
  });

  it("maps every displayed finite conjugation section to a guide", () => {
    assert.equal(
      getConjugationGuideHref("indicative", "present"),
      "/grammar/verb-conjugations/indicative/present",
    );
    assert.equal(
      getConjugationGuideHref("subjunctive", "future"),
      "/grammar/verb-conjugations/subjunctive/future",
    );
    assert.equal(
      getConjugationGuideHref("imperative", "affirmative"),
      "/grammar/verb-conjugations/imperative#affirmative",
    );
    assert.equal(
      getConjugationGuideHref("imperative", "negative"),
      "/grammar/verb-conjugations/imperative#negative",
    );
    assert.equal(
      getConjugationGuideHref("conditional", "present"),
      "/grammar/verb-conjugations/conditional",
    );
    assert.equal(getConjugationGuideHref("unknown", "future"), null);
  });

  it("keeps header and nominal-form destinations in the guide registry", () => {
    for (const path of [
      ...HEADER_GRAMMAR_PATHS,
      ...Object.values(NOMINAL_FORM_GUIDE_PATHS),
    ]) {
      assert.ok(getGuideByPath(path), `Missing configured guide for ${path}`);
    }
  });

  it("maps word forms to the six anchored sections of one reference guide", () => {
    const guide = getGrammarGuideBySegments(["word-forms"]);
    assert.ok(guide);
    assert.ok(guide.sections);
    assert.ok(HEADER_GRAMMAR_PATHS.includes("/grammar/word-forms"));
    assert.deepEqual(
      Object.values(WORD_FORM_GUIDE_HREFS),
      guide.sections.map(({ id }) => `${guide.path}#${id}`),
    );
  });

  it("maps exactly one editable content module to every guide", () => {
    assert.deepEqual(
      [...GUIDE_CONTENT_PATHS].sort(),
      GRAMMAR_GUIDES.map((guide) => guide.path).sort(),
    );
  });

  it("exposes contractions as a top-level draft reference in the header", () => {
    const guide = getGrammarGuideBySegments(["contractions"]);

    assert.ok(guide);
    assert.equal(guide.titlePt, "Contrações");
    assert.equal(guide.titleEn, "Contractions");
    assert.equal(guide.parentPath, null);
    assert.equal(HEADER_GRAMMAR_PATHS.at(-1), guide.path);
    assert.ok(GUIDE_CONTENT_PATHS.includes(guide.path));
    assert.deepEqual(buildGuideMetadata(guide).robots, { index: false, follow: true });
  });

  it("exposes conjugation tables as the top-level verb topic", () => {
    const guide = getGrammarGuideBySegments(["conjugation-tables"]);

    assert.ok(guide);
    assert.equal(guide.titleEn, "Conjugation Tables");
    assert.equal(guide.parentPath, null);
    assert.equal(HEADER_GRAMMAR_PATHS[0], guide.path);
    assert.deepEqual(getGuideChildren(guide.path).map((child) => child.path), [
      "/grammar/irregular-verbs",
      "/grammar/verb-conjugations/indicative",
      "/grammar/verb-conjugations/subjunctive",
      "/grammar/verb-conjugations/imperative",
      "/grammar/verb-conjugations/conditional",
      "/grammar/verb-conjugations/non-finite-forms",
    ]);
    const tense = getGuideByPath("/grammar/verb-conjugations/indicative/present");
    assert.ok(tense);
    assert.deepEqual(getGuideBreadcrumbs(tense).map((crumb) => crumb.path), [
      guide.path,
      "/grammar/verb-conjugations/indicative",
      tense.path,
    ]);
    assert.ok(GUIDE_CONTENT_PATHS.includes(guide.path));
    assert.deepEqual(buildGuideMetadata(guide).robots, { index: false, follow: true });
  });

  it("keeps drafts out of search indexes until a guide is published", () => {
    const draftGuide = GRAMMAR_GUIDES[0];

    assert.ok(draftGuide);
    assert.equal(draftGuide.status, "draft");
    assert.equal(
      buildGuideMetadata(draftGuide).title,
      `${draftGuide.titleEn} | PortDict.com`,
    );
    assert.deepEqual(buildGuideMetadata(draftGuide).robots, {
      index: false,
      follow: true,
    });
    assert.deepEqual(
      buildGuideMetadata({ ...draftGuide, status: "published" }).robots,
      { index: true, follow: true },
    );
  });

  it("makes the reviewed pronunciation and regional guides eligible for indexing", () => {
    const pronunciation = getGuideByPath("/grammar/pronunciation");
    const regional = getGuideByPath("/grammar/brazilian-vs-european-portuguese");
    assert.ok(pronunciation);
    assert.ok(regional);
    assert.equal(
      buildGuideMetadata(pronunciation).title,
      "Portuguese Pronunciation in Brazil and Portugal | PortDict.com",
    );
    for (const guide of [pronunciation, regional]) {
      const metadata = buildGuideMetadata(guide);
      assert.equal(metadata.alternates?.canonical, guide.path);
      assert.deepEqual(metadata.robots, { index: true, follow: true });
    }
  });
});

const expectedGrammarPaths = [
  "/grammar/contractions",
  "/grammar/pronunciation",
  "/grammar/word-forms",
  "/grammar/brazilian-vs-european-portuguese",
  "/grammar/conjugation-tables",
  "/grammar/irregular-verbs",
  "/grammar/verb-conjugations/conditional",
  "/grammar/verb-conjugations/imperative",
  "/grammar/verb-conjugations/indicative",
  "/grammar/verb-conjugations/indicative/future",
  "/grammar/verb-conjugations/indicative/imperfect",
  "/grammar/verb-conjugations/indicative/pluperfect",
  "/grammar/verb-conjugations/indicative/present",
  "/grammar/verb-conjugations/indicative/preterite-perfect",
  "/grammar/verb-conjugations/non-finite-forms",
  "/grammar/verb-conjugations/non-finite-forms/gerund",
  "/grammar/verb-conjugations/non-finite-forms/infinitive",
  "/grammar/verb-conjugations/non-finite-forms/past-participle",
  "/grammar/verb-conjugations/subjunctive",
  "/grammar/verb-conjugations/subjunctive/future",
  "/grammar/verb-conjugations/subjunctive/imperfect",
  "/grammar/verb-conjugations/subjunctive/present",
];
