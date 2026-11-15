import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Gender } from "@prisma/client";
import DefinitionsSection from "@/components/dictionary/definitions-section";
import type { DefinitionSense } from "@/lib/dictionary/types";

function sense(id: string, genderOverride: Gender | null): DefinitionSense {
  return {
    id,
    order: 1,
    textEn: `Meaning of ${id}`,
    textPt: `Sentido de ${id}`,
    genderOverride,
    usageLabels: [],
    translations: [],
    examples: [],
  };
}

describe("sense gender overrides", () => {
  it("labels masculine, feminine, and common overrides on their own senses", () => {
    const html = renderToStaticMarkup(
      createElement(DefinitionsSection, {
        senses: [
          sense("masculine", Gender.MASCULINE),
          sense("feminine", Gender.FEMININE),
          sense("common", Gender.COMMON),
        ],
      }),
    );

    const articles = html.match(/<article\b[\s\S]*?<\/article>/g) ?? [];
    assert.equal(articles.length, 3);
    for (const [index, gender] of [
      "Masculine",
      "Feminine",
      "Masculine or Feminine",
    ].entries()) {
      assert.ok(articles[index].includes(`>${gender}<`));
    }
  });

  it("keeps inherited senses unlabeled and confines an override to its sense", () => {
    const html = renderToStaticMarkup(
      createElement(DefinitionsSection, {
        senses: [sense("inherited", null), sense("override", Gender.COMMON)],
      }),
    );

    const articles = html.match(/<article\b[\s\S]*?<\/article>/g) ?? [];
    assert.ok(articles[0]);
    assert.ok(articles[1]);
    assert.ok(!articles[0].includes(">Masculine or Feminine<"));
    assert.ok(!articles[0].includes(">Masculine<"));
    assert.ok(!articles[0].includes(">Feminine<"));
    assert.ok(articles[1].includes(">Masculine or Feminine<"));
  });
});
