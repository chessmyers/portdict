import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Language } from "@prisma/client";
import DefinitionsSection from "@/components/dictionary/definitions-section";
import type {
  DefinitionSense,
  DefinitionTranslation,
} from "@/lib/dictionary/types";

function translation(
  text: string,
  language: Language,
  context: string | null = null,
): DefinitionTranslation {
  return { id: text, text, language, context, order: 1, usageLabels: [] };
}

function sense(
  id: string,
  translations: DefinitionTranslation[],
): DefinitionSense {
  return {
    id,
    order: 1,
    textEn: "An organized body.",
    textPt: "Um corpo organizado.",
    usageLabels: [],
    translations,
    examples: [],
  };
}

describe("DefinitionsSection translations", () => {
  it("groups interleaved languages with one badge per group and preserves term order and context", () => {
    const html = renderToStaticMarkup(
      createElement(DefinitionsSection, {
        senses: [
          sense("first", [
            translation("corporation", Language.EN),
            translation("empresa", Language.PT),
            translation("association", Language.EN, "professional"),
            translation("companhia", Language.PT),
            translation("organized body", Language.EN),
          ]),
        ],
      }),
    );
    const headings = [...html.matchAll(/<h4\b[^>]*>(.*?)<\/h4>/g)];

    assert.equal(headings.length, 2);
    assert.match(headings[0][0], /lang="en"/);
    assert.match(headings[0][1], /corporation.* · .*association.*\(professional\).* · .*organized body/);
    assert.match(headings[1][0], /lang="pt-BR"/);
    assert.match(headings[1][1], /empresa.* · .*companhia/);
    const images = html.match(/<img\b[^>]*>/g) ?? [];
    assert.equal(images.filter((image) => image.includes("usaiconsmall.png")).length, 1);
    assert.equal(images.filter((image) => image.includes("pticonsmall.png")).length, 1);
  });

  it("keeps language groups within their own sense without separators for single terms", () => {
    const html = renderToStaticMarkup(
      createElement(DefinitionsSection, {
        senses: [
          sense("first", [translation("corporation", Language.EN)]),
          sense("second", [translation("guild", Language.EN)]),
        ],
      }),
    );
    const articles = [...html.matchAll(/<article\b[^>]*>(.*?)<\/article>/g)];

    assert.equal(articles.length, 2);
    assert.match(articles[0][1], /corporation/);
    assert.doesNotMatch(articles[0][1], /guild/);
    assert.match(articles[1][1], /guild/);
    assert.doesNotMatch(html, / · /);
  });

  it("shows definitions when there are no translations", () => {
    const html = renderToStaticMarkup(
      createElement(DefinitionsSection, { senses: [sense("first", [])] }),
    );

    assert.match(html, /An organized body\./);
    assert.match(html, /Um corpo organizado\./);
    assert.doesNotMatch(html, /<h4/);
    assert.doesNotMatch(html, /iconsmall\.png/);
  });
});
