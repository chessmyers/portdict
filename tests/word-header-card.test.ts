import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Language, PartOfSpeech } from "@prisma/client";
import WordHeaderCard from "@/components/dictionary/word-header-card";
import { getVerbNominalForms } from "@/lib/lemma-detail";

function render(participles: string[]) {
  const nominalForms = getVerbNominalForms([
    { form: "bem-querendo", mood: "gerund", tense: "present" },
    ...participles.map((form) => ({ form, mood: "participle", tense: "past" })),
  ]);

  return renderToStaticMarkup(createElement(WordHeaderCard, {
    language: Language.PT,
    partOfSpeech: PartOfSpeech.VERB,
    lemma: "bem-querer",
    gender: null,
    isIrregular: null,
    translations: [],
    usageLabels: [],
    contractionParts: [],
    verbGerundForm: nominalForms.gerund,
    verbParticipleForms: nominalForms.participles,
  }));
}

describe("WordHeaderCard past participles", () => {
  it("renders every past participle together under a single guide link", () => {
    const html = render(["bem-querido", "bem-quisto"]);

    assert.match(html, />bem-querido \/ bem-quisto<\/p>/);
    assert.equal((html.match(/Learn about the Portuguese past participle/g) ?? []).length, 1);
    assert.match(html, />bem-querendo<\/p>/);
  });

  it("keeps single participles without a separator and missing forms as a dash", () => {
    assert.match(render(["bem-querido"]), />bem-querido<\/p>/);
    assert.match(render([]), /Particípio<\/a><p[^>]*>—<\/p>/);
  });
});
