import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import MatchCard from "@/components/search/match-card";
import { cardMatch, matchCardFixtures } from "./match-card-fixtures";

process.stdout.write(renderToStaticMarkup(
  createElement("main", { className: "mx-auto grid max-w-4xl gap-3 p-4" },
    ...matchCardFixtures.map(({ match, forms }) =>
      createElement(MatchCard, { key: match.lemma.id, match, forms, query: match.matchedText }),
    ),
    createElement(MatchCard, {
      key: "long-entry",
      match: cardMatch("a".repeat(100), "NOUN", "A very long entry with an unbroken term."),
      query: "a".repeat(100),
      forms: { feminine: [], plural: ["b".repeat(100)] },
    }),
  ),
));
