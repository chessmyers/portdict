import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import MatchCard from "@/components/search/match-card";
import SearchNoExactMatchFound from "@/components/search/search-no-exact-match-found";
import { cardMatch, cardSuggestion, matchCardFixtures } from "./match-card-fixtures";

const fixtures = [
  ...matchCardFixtures,
  {
    match: cardMatch("a".repeat(100), "NOUN", "A very long entry with an unbroken term."),
    forms: { feminine: [], plural: ["b".repeat(100)] },
  },
];

const content = process.argv.includes("--suggestions")
  ? createElement(SearchNoExactMatchFound, {
    query: "cassa",
    suggestions: fixtures.map(({ match }) => cardSuggestion(match)),
    forms: new Map(fixtures.flatMap(({ match, forms }) =>
      forms ? [[match.lemma.id, forms] as const] : [],
    )),
  })
  : fixtures.map(({ match, forms }) =>
    createElement(MatchCard, { key: match.lemma.id, match, forms, query: match.matchedText }),
  );

process.stdout.write(renderToStaticMarkup(
  createElement("main", { className: "mx-auto grid max-w-4xl gap-3 p-4" }, content),
));
