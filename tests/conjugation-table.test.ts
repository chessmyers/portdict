import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { ConjugationForm, Lemma } from "@prisma/client";
import ConjugationTable from "@/components/dictionary/conjugation-table";
import { normalizeSearchTerm } from "@/lib/search/normalize";

function conjugation(
  id: string,
  form: string,
  overrides: Partial<ConjugationForm> = {},
): ConjugationForm {
  return {
    id, lemmaId: "beber", form, normalizedForm: normalizeSearchTerm(form),
    isDefective: false,
    mood: "indicative", tense: "present", person: "first", number: "singular",
    usageRegion: null, description: null, createdAt: new Date(0), ...overrides,
  };
}

const lemma: Lemma = {
  id: "beber", sourceKey: null, text: "beber", normalizedText: "beber",
  language: "PT", partOfSpeech: "VERB", slug: "beber-verb", gender: null,
  isIrregular: false, contractionParts: [], usageLabels: [], notes: null,
  createdAt: new Date(0), updatedAt: new Date(0),
};

function render(conjugations: ConjugationForm[], searchedForm?: string) {
  return renderToStaticMarkup(createElement(ConjugationTable, {
    lemma: { ...lemma, conjugations }, searchedForm,
  }));
}

function highlightedForms(html: string) {
  return [...html.matchAll(/<span data-searched-form="true"[^>]*>(.*?)<span class="sr-only">/g)]
    .map((match) => match[1].replace(/<[^>]*>/g, ""));
}

function selectedMood(html: string) {
  return [...html.matchAll(/<button\b[^>]*role="tab"[^>]*>.*?<\/button>/g)]
    .find(([button]) => button.includes('aria-selected="true"'))?.[0];
}

describe("ConjugationTable searched forms", () => {
  it("highlights all matching persons and preserves stem and ending colors", () => {
    const html = render([
      conjugation("first", "bebia"),
      conjugation("third", "bebia", { person: "third" }),
      conjugation("other", "bebias", { person: "second" }),
    ], " BEBIA ");
    assert.deepEqual(highlightedForms(html), ["bebia", "bebia"]);
    assert.match(html, /bg-primary\/10/);
    assert.match(html, /<span>beb<\/span><span class="text-primary">ia<\/span>/);
    assert.match(html, /\(searched form\)/);
  });

  it("prefers exact accents and highlights only the matching regional variant", () => {
    const forms = [
      conjugation("brazil", "acadeiramos", { usageRegion: "BRAZIL" }),
      conjugation("portugal", "acadeirámos", { usageRegion: "PORTUGAL" }),
    ];
    const html = render(forms, "ACADEIRA\u0301MOS");
    assert.deepEqual(highlightedForms(html), ["acadeirámos"]);
    assert.ok(html.includes("(Brazil)"));
    assert.ok(html.includes("(Portugal)"));
    assert.deepEqual(highlightedForms(render(forms, "acadeiramos")), ["acadeiramos"]);
  });

  it("falls back to normalized matching when no exact spelling exists", () => {
    const html = render([conjugation("accented", "bebêssemos", { mood: "subjunctive" })], "bebessemos");
    assert.deepEqual(highlightedForms(html), ["bebêssemos"]);
  });

  it("opens the first matching mood in display order rather than data order", () => {
    const html = render([
      conjugation("imperative", "beba", { mood: "imperative", tense: "affirmative" }),
      conjugation("subjunctive", "beba", { mood: "subjunctive" }),
      conjugation("indicative", "bebo"),
    ], "beba");
    assert.match(selectedMood(html) ?? "", /Subjuntivo/);
    assert.deepEqual(highlightedForms(html), ["beba"]);
  });

  it("matches the full negative form without matching its positive substring", () => {
    const forms = [
      conjugation("positive", "beba", { mood: "imperative", tense: "affirmative", person: "third" }),
      conjugation("negative", "não beba", { mood: "imperative", tense: "negative", person: "third" }),
    ];
    assert.deepEqual(highlightedForms(render(forms, "beba")), ["beba"]);
    assert.deepEqual(highlightedForms(render(forms, "nao beba")), ["não beba"]);
  });

  it("keeps the default mood without highlights for absent, unmatched or lemma queries", () => {
    const forms = [
      conjugation("subjunctive", "beber", { mood: "subjunctive", tense: "future" }),
      conjugation("indicative", "bebo"),
    ];
    for (const query of [undefined, "", "  ", "house", "beb", " BEBER "]) {
      const html = render(forms, query);
      assert.deepEqual(highlightedForms(html), []);
      assert.match(selectedMood(html) ?? "", /Indicativo/);
    }
  });

  it("does not expose hidden moods when a nominal form is searched", () => {
    const html = render([
      conjugation("indicative", "bebo"),
      conjugation("gerund", "bebendo", { mood: "gerund", person: null, number: null }),
    ], "bebendo");
    assert.deepEqual(highlightedForms(html), []);
    assert.match(selectedMood(html) ?? "", /Indicativo/);
    assert.doesNotMatch(html, /Gerúndio/);
  });
});
