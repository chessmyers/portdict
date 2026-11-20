import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { PartOfSpeech } from "@prisma/client";
import MatchCard from "@/components/search/match-card";
import SearchNoExactMatchFound from "@/components/search/search-no-exact-match-found";
import type { SearchMatch } from "@/lib/search/types";
import type { MatchCardForms } from "@/lib/search/match-card-forms";
import { cardMatch, cardSuggestion, matchCardFixtures } from "./helpers/match-card-fixtures";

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

  it("shows the matched English translation and links directly to its Portuguese entry", () => {
    const match = {
      ...cardMatch("pão", "NOUN", "Dough prepared for making bread."),
      matchKind: "translation" as const,
      matchedText: "bread dough",
      normalizedMatchedText: "bread dough",
    };

    for (const html of [
      render(match),
      renderToStaticMarkup(createElement(MatchCard, { suggestion: cardSuggestion(match) })),
    ]) {
      assert.match(html, /href="\/pt\/p%C3%A3o-noun"/);
      assert.match(html, /<h2[^>]*>pão<\/h2>/);
      assert.match(html, /English translation<\/p><p lang="en"[^>]*>bread dough<\/p>/);
      assert.match(html, /Dough prepared for making bread\./);
      assert.doesNotMatch(html, /\?form=|Matched form|Suggested form/);
    }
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

  it("shows suggestion wording, meanings, and grammar in the no-match section", () => {
    const noun = matchCardFixtures[1];
    const adjective = matchCardFixtures[2];
    const html = renderToStaticMarkup(createElement(SearchNoExactMatchFound, {
      query: "cassa",
      suggestions: [cardSuggestion(noun.match), cardSuggestion(adjective.match)],
      forms: new Map([
        [noun.match.lemma.id, noun.forms!],
        [adjective.match.lemma.id, adjective.forms!],
      ]),
    }));

    assert.match(html, /No results for/);
    assert.match(html, /Suggested entry/);
    assert.match(html, /House; a building where someone lives\./);
    assert.match(html, /Portuguese/);
    assert.match(html, /Gender<\/dt><dd[^>]*>Feminine/);
    assert.match(html, /Plural<\/dt><dd[^>]*>casas/);
    assert.match(html, /Feminine<\/dt><dd[^>]*>bonita/);
    assert.match(html, /Explore casa/);
    assert.match(html, /href="\/pt\/casa-noun"/);
    assert.equal((html.match(/<a\b/g) ?? []).length, 2);
    assert.doesNotMatch(html, /Matched entry|Matched form|\?form=cassa/);
  });

  it("keeps suggested alias and conjugation forms, descriptions, and destination URLs", () => {
    const alias = {
      ...matchCardFixtures[1].match,
      lemma: { ...matchCardFixtures[1].match.lemma, slug: "casa-noun-alternate" },
      matchKind: "alias" as const,
      matchedText: "casas",
      description: "Plural form of casa.",
    };

    for (const match of [alias, matchCardFixtures[0].match]) {
      const html = renderToStaticMarkup(createElement(MatchCard, {
        suggestion: cardSuggestion(match),
      }));
      assert.match(html, /Suggested root lemma/);
      assert.match(html, /Suggested form/);
      assert.ok(html.includes(`?form=${match.matchedText}`));
      assert.ok(html.includes(match.lemma.slug));
      assert.ok(html.includes(match.description!));
      assert.doesNotMatch(html, /Matched entry|Matched form|Person<\/dt>|Tense<\/dt>|Mood<\/dt>/);
    }
  });

  it("keeps English suggestion URLs, definition fallbacks, and contraction details", () => {
    const english = cardSuggestion(cardMatch("house", "NOUN", ""));
    english.lemma.language = "EN";
    const html = renderToStaticMarkup(createElement(MatchCard, { suggestion: english }));
    assert.match(html, /href="\/en\/house-noun"/);
    assert.match(html, /English/);
    assert.match(html, /No short definition available\./);
    assert.doesNotMatch(html, /Suggested form|\?form=/);

    const contraction = cardSuggestion(cardMatch("do", "CONTRACTION", "Of the."));
    contraction.lemma.contractionParts = ["de", "o"];
    const contractionHtml = renderToStaticMarkup(createElement(MatchCard, { suggestion: contraction }));
    assert.match(contractionHtml, /Formed from/);
    assert.equal((contractionHtml.match(/<a\b/g) ?? []).length, 1);
  });

  it("shows the SVG illustration and search tips when there are no suggestions", () => {
    const html = renderToStaticMarkup(createElement(SearchNoExactMatchFound, {
      query: "zzzzz",
      suggestions: [],
    }));
    assert.match(html, /<img\b[^>]*src="\/images\/wordnotfoundsmall\.svg"/);
    assert.match(html, /Nothing close was found\./);
    assert.match(html, /Portuguese forms/);
    assert.doesNotMatch(html, /Suggested entry|Suggested root lemma/);
  });
});
