import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Language, UsageLabel } from "@prisma/client";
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
  it("keeps definition and translation labels at their own scope", () => {
    const first = sense("first", [
      { ...translation("heart", Language.EN, "anatomy"), usageLabels: [UsageLabel.FORMAL] },
      translation("core", Language.EN),
      { ...translation("coração", Language.PT), usageLabels: [UsageLabel.RARE] },
    ]);
    first.usageLabels = [UsageLabel.LITERARY, UsageLabel.ARCHAIC];
    const html = renderToStaticMarkup(
      createElement(DefinitionsSection, {
        senses: [first, sense("second", [translation("color", Language.EN)])],
      }),
    );
    const articles = [...html.matchAll(/<article\b[^>]*>(.*?)<\/article>/g)];
    const headings = [...articles[0][1].matchAll(/<h4\b[^>]*>(.*?)<\/h4>/g)];

    assert.match(articles[0][1], /literary, archaic<\/span>.*<h4/);
    assert.match(articles[0][1], /border-r/);
    assert.match(headings[0][1], /heart <span[^>]*italic[^>]*>\(formal\)<\/span>.*\(anatomy\).* · .*core/);
    assert.doesNotMatch(headings[0][1], /\(rare\)/);
    assert.match(headings[1][1], /coração <span[^>]*>\(rare\)<\/span>/);
    assert.doesNotMatch(articles[1][1], /literary|archaic|formal|rare|\bborder-r\s|\(\)/);
  });

  it("shows sense labels without a divider when there are no translations", () => {
    const labeledSense = sense("first", []);
    labeledSense.usageLabels = [UsageLabel.TECHNICAL];
    const html = renderToStaticMarkup(
      createElement(DefinitionsSection, { senses: [labeledSense] }),
    );

    assert.match(html, /technical<\/span>.*An organized body\./);
    assert.doesNotMatch(html, /border-r|<h4/);
  });

  it("groups interleaved languages, shows only the Portuguese badge, and preserves term order and context", () => {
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
    assert.equal(images.filter((image) => image.includes("usaiconsmall.png")).length, 0);
    assert.equal(images.filter((image) => image.includes("pt-br-iconsmall.png")).length, 1);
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

describe("DefinitionsSection historical explanations", () => {
  it("retains historical and modern explanations without repeating a breakdown", () => {
    const historical = { ...sense("historical", []), textEn: "Contraction of per with o." };
    const modern = { ...sense("modern", []), textEn: "Contraction of por with o.", order: 2 };
    const html = renderToStaticMarkup(createElement(DefinitionsSection, {
      senses: [historical, modern],
    }));
    assert.match(html, /Contraction of per with o\./);
    assert.match(html, /Contraction of por with o\./);
    assert.doesNotMatch(html, /Formed from/);
  });
});
