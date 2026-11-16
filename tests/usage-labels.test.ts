import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Gender, Language, PartOfSpeech, UsageLabel } from "@prisma/client";
import UsageLabels from "@/components/dictionary/usage-labels";
import WordHeaderCard from "@/components/dictionary/word-header-card";

describe("UsageLabels", () => {
  it("formats every supported label with proper country names and lowercase usage terms", () => {
    const html = renderToStaticMarkup(
      createElement(UsageLabels, { labels: Object.values(UsageLabel) }),
    );

    assert.match(html, /more common in Brazil, more common in Portugal, more common in Mozambique, rare, archaic, obsolete, informal, slang, formal, literary, technical, vulgar/);
    assert.match(html, /lang="en"/);
    assert.match(html, /font-serif.*italic.*text-muted-foreground/);
  });

  it("renders nothing for empty labels, including parentheses and spacing", () => {
    assert.equal(
      renderToStaticMarkup(createElement(UsageLabels, {
        labels: [], parenthesized: true, className: "mt-2 block",
      })),
      "",
    );
  });

  it("preserves label order inside translation parentheses", () => {
    const html = renderToStaticMarkup(createElement(UsageLabels, {
      labels: [UsageLabel.SLANG, UsageLabel.BRAZIL], parenthesized: true,
    }));

    assert.match(html, />\(slang, more common in Brazil\)<\/span>/);
  });
});

describe("WordHeaderCard usage labels", () => {
  const props = {
    language: Language.PT,
    partOfSpeech: PartOfSpeech.NOUN,
    lemma: "cor",
    gender: Gender.MASCULINE,
    isIrregular: null,
    verbGerundForm: null,
    verbParticipleForm: null,
    translations: ["heart", "color", "character"],
    contractionParts: [],
  };

  it("shows lemma labels beneath the summary with middle-dot separators", () => {
    const html = renderToStaticMarkup(createElement(WordHeaderCard, {
      ...props, usageLabels: [UsageLabel.PORTUGAL, UsageLabel.RARE],
    }));

    assert.match(html, /Masculine noun meaning heart, color, or character\.<\/p><span[^>]*>more common in Portugal · rare<\/span>/);
    assert.doesNotMatch(html, /\(more common in Portugal/);
  });

  it("omits the label line when the lemma has no labels", () => {
    const html = renderToStaticMarkup(createElement(WordHeaderCard, {
      ...props, usageLabels: [],
    }));

    assert.doesNotMatch(html, /italic|mt-2 block/);
  });

  it("shows the canonical breakdown once in the contraction header", () => {
    const html = renderToStaticMarkup(createElement(WordHeaderCard, {
      ...props, partOfSpeech: PartOfSpeech.CONTRACTION, lemma: "pelo", gender: null,
      usageLabels: [], contractionParts: ["por", "o"],
    }));
    assert.equal((html.match(/Formed from/g) ?? []).length, 1);
    assert.match(html, /Formed from.*>por<.*>\+<.*>o<.*>→<.*>pelo</);
    assert.doesNotMatch(html, />per</);
  });

  it("hides the breakdown for missing data and other parts of speech", () => {
    for (const overrides of [
      { partOfSpeech: PartOfSpeech.CONTRACTION, contractionParts: [] },
      { partOfSpeech: PartOfSpeech.NOUN, contractionParts: ["de", "o"] },
    ]) {
      const html = renderToStaticMarkup(createElement(WordHeaderCard, {
        ...props, ...overrides, usageLabels: [],
      }));
      assert.doesNotMatch(html, /Formed from/);
    }
  });
});
