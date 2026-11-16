import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { PartOfSpeech } from "@prisma/client";
import MatchCard from "@/components/search/match-card";
import type { SearchMatch } from "@/lib/search/types";
import type { MatchCardForms } from "@/lib/search/match-card-forms";
import { cardMatch, matchCardFixtures } from "./helpers/match-card-fixtures";

function render(match: SearchMatch, forms?: MatchCardForms, query = match.matchedText) {
  return renderToStaticMarkup(createElement(MatchCard, { match, query, forms }));
}

describe("MatchCard", () => {
  it("renders every part of speech with a meaning and a single navigation link", () => {
    assert.deepEqual(
      new Set(matchCardFixtures.map(({ match }) => match.lemma.partOfSpeech)),
      new Set(Object.values(PartOfSpeech)),
    );

    for (const { match, forms } of matchCardFixtures) {
      const html = render(match, forms);
      assert.ok(html.includes(match.lemma.shortDefinition!));
      assert.ok(html.includes(match.lemma.partOfSpeech.toLowerCase()));
      assert.match(html, /<h2[^>]*>.*<\/h2>/);
      assert.equal((html.match(/<a\b/g) ?? []).length, 1);
      assert.doesNotMatch(html, /<button\b|<img\b|Short definition:|Root lemma<\/dt>/);
    }
  });

  it("presents a root lemma separately from its conjugated form and grammar", () => {
    const html = render(matchCardFixtures[0].match, undefined, "COMO");
    assert.match(html, /href="\/pt\/comer-verb\?form=COMO"/);
    assert.match(html, /Root lemma/);
    assert.match(html, /<h2[^>]*>comer<\/h2>/);
    assert.match(html, /Matched form<\/p><p[^>]*>como<\/p>/);
    assert.match(html, /First-person singular/);
    assert.match(html, /Present/);
    assert.match(html, /Indicative/);
    assert.match(html, /Open comer/);
  });

  it("shows noun gender and stored plural forms", () => {
    const fixture = matchCardFixtures[1];
    const html = render(fixture.match, fixture.forms);
    assert.match(html, /Matched entry/);
    assert.match(html, /Gender<\/dt><dd[^>]*>Feminine/);
    assert.match(html, /Plural<\/dt><dd[^>]*>casas/);
    assert.match(html, /Open entry/);
    assert.doesNotMatch(html, /\?form=|Matched form/);
  });

  it("shows feminine adjective forms and both plurals", () => {
    const fixture = matchCardFixtures[2];
    const html = render(fixture.match, fixture.forms);
    assert.match(html, /Feminine<\/dt><dd[^>]*>bonita/);
    assert.match(html, /Plural<\/dt><dd[^>]*>bonitos \/ bonitas/);
  });

  it("keeps alias descriptions, searched forms, and the stored homograph slug", () => {
    const base = matchCardFixtures[1].match;
    const html = render({
      ...base,
      lemma: { ...base.lemma, slug: "casa-noun-alternate" },
      matchKind: "alias",
      matchedText: "casas",
      description: "Plural form of casa.",
    }, undefined, "casas");

    assert.match(html, /href="\/pt\/casa-noun-alternate\?form=casas"/);
    assert.match(html, /<h2[^>]*>casa<\/h2>/);
    assert.match(html, /Matched form<\/p><p[^>]*>casas/);
    assert.match(html, /Plural form of casa\./);
  });

  it("omits unavailable rows and contraction breakdowns", () => {
    const html = render(cardMatch("do", "CONTRACTION", "Of the."));
    assert.doesNotMatch(html, /<dl|Formed from|de \+ o|Gender|Plural|Feminine/);
    const noun = render(cardMatch("casa", "NOUN", "House."));
    assert.doesNotMatch(noun, /<dl|Gender|Plural/);
    const verb = render({
      ...matchCardFixtures[0].match,
      morphology: { ...matchCardFixtures[0].match.morphology!, person: null, number: null },
    });
    assert.doesNotMatch(verb, /Person<\/dt>|null|undefined/);
    assert.match(verb, /Present/);
  });

  it("renders structured contraction parts without adding nested links", () => {
    const match = cardMatch("do", "CONTRACTION", "Of the; from the.");
    match.lemma.contractionParts = ["de", "o"];
    const html = render(match);
    assert.match(html, /Formed from.*>de<.*>\+<.*>o<.*>→<.*>do</);
    assert.equal((html.match(/<a\b/g) ?? []).length, 1);
    assert.match(html, /href="\/pt\/do-contraction"/);
    match.lemma.partOfSpeech = "NOUN";
    assert.doesNotMatch(render(match), /Formed from/);
  });

  it("preserves repeated and three-part breakdowns", () => {
    const match = cardMatch("às", "CONTRACTION", "At the.");
    match.lemma.contractionParts = ["a", "a"];
    assert.match(render(match), />a<.*>\+<.*>a</);
    match.lemma.contractionParts = ["em", "aquela", "outra"];
    assert.match(render(match), />em<.*>\+<.*>aquela<.*>\+<.*>outra</);
  });

  it("uses a neutral fallback for missing or blank short definitions", () => {
    for (const shortDefinition of [null, "   "]) {
      const match = cardMatch("do", "CONTRACTION", "");
      match.lemma.shortDefinition = shortDefinition;
      assert.match(render(match), /No short definition available\./);
    }
  });

  it("supports English entries and safely encodes the stored slug and query", () => {
    const base = cardMatch("house", "NOUN", "A home.");
    assert.match(render({ ...base, lemma: { ...base.lemma, language: "EN" } }), /href="\/en\/house-noun"/);
    const match = cardMatch("avó", "NOUN", "Grandmother.");
    assert.match(render({ ...match, matchKind: "alias", matchedText: "avós" }, undefined, "avós"), /href="\/pt\/av%C3%B3-noun\?form=av%C3%B3s"/);
  });
});
