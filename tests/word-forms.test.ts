import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { FormKind, Language, PartOfSpeech } from "@prisma/client";
import WordHeaderCard from "@/components/dictionary/word-header-card";
import WordForms from "@/components/dictionary/word-forms";
import { describeWordForm, findSearchedForms, groupWordForms, type WordForm } from "@/lib/dictionary/word-forms";
import { normalizeSearchTerm } from "@/lib/search/normalize";

function form(term: string, overrides: Partial<WordForm> = {}): WordForm {
  return {
    term,
    normalizedTerm: normalizeSearchTerm(term),
    formKind: "INFLECTION",
    gender: "FEMININE",
    number: "PLURAL",
    ...overrides,
  };
}

const casaForms = [
  form("casas"),
  form("casinha", { formKind: "DIMINUTIVE", number: "SINGULAR" }),
  form("casão", { formKind: "AUGMENTATIVE", gender: "MASCULINE", number: "SINGULAR" }),
  form("casinhas"),
  form("casões", { gender: "MASCULINE" }),
  form("casarão", { formKind: "AUGMENTATIVE", gender: "MASCULINE", number: "SINGULAR" }),
  form("casarões", { gender: "MASCULINE" }),
];

describe("dictionary word forms", () => {
  it("groups casa's seven forms by their stored types without reclassifying plurals", () => {
    const before = structuredClone(casaForms);
    assert.deepEqual(groupWordForms(casaForms).map(({ label, forms }) => ({
      label, terms: forms.map(({ term }) => term),
    })), [
      { label: "Inflections", terms: ["casas", "casinhas", "casões", "casarões"] },
      { label: "Diminutive", terms: ["casinha"] },
      { label: "Augmentatives", terms: ["casão", "casarão"] },
    ]);
    assert.deepEqual(casaForms, before);
  });

  it("excludes ordinary aliases, blank forms and duplicates while preserving different grammar", () => {
    assert.deepEqual(groupWordForms([
      form("home", { formKind: null }), form(" "), form("casas"), form("CASAS"),
      form("casas", { gender: "COMMON" }),
    ])[0].forms.map(({ term, gender }) => ({ term, gender })), [
      { term: "casas", gender: "FEMININE" }, { term: "casas", gender: "COMMON" },
    ]);
  });

  it("supports every form kind and missing grammatical metadata", () => {
    const destinations = {
      INFLECTION: "inflections",
      DIMINUTIVE: "diminutives",
      AUGMENTATIVE: "augmentatives",
      SUPERLATIVE: "superlatives",
      SPELLING_VARIANT: "spelling-variants",
      ABBREVIATION: "abbreviations",
    };
    for (const formKind of Object.values(FormKind)) {
      const entry = form("example", { formKind, gender: null, number: null });
      assert.equal(groupWordForms([entry]).length, 1);
      assert.ok(describeWordForm(entry));
      const html = renderToStaticMarkup(createElement(WordForms, {
        forms: [entry], language: Language.PT, searchedForm: "",
      }));
      assert.match(html, />example</);
      assert.ok(html.includes(`href="/grammar/word-forms#${destinations[formKind]}"`));
      assert.equal((html.match(/<a\s/g) ?? []).length, 1);
      assert.doesNotMatch(html, /undefined|null|<abbr/);
    }
  });

  it("links singular and plural group labels only when their forms are present", () => {
    for (const forms of [[form("casa")], [form("casa"), form("casas")]]) {
      const html = renderToStaticMarkup(createElement(WordForms, {
        forms, language: Language.PT, searchedForm: "",
      }));
      const label = forms.length === 1 ? "Inflection" : "Inflections";
      assert.match(html, new RegExp(`<a[^>]*href="/grammar/word-forms#inflections"[^>]*>${label}</a>`));
      assert.equal((html.match(/<a\s/g) ?? []).length, 1);
    }
  });

  it("prefers exact accents and supports case, Unicode and accent-insensitive searches", () => {
    const entries = [form("avós"), form("avôs", { gender: "MASCULINE" })];
    assert.deepEqual(findSearchedForms(entries, " AVÔS "), [entries[1]]);
    assert.deepEqual(findSearchedForms(entries, "avo\u0301s"), [entries[0]]);
    assert.deepEqual(findSearchedForms(entries, "avos"), entries);
    assert.deepEqual(findSearchedForms(entries, ""), []);
    assert.deepEqual(findSearchedForms(entries, "house"), []);
  });

  it("renders forms inside the entry header, including grammar and the searched form", () => {
    const html = renderToStaticMarkup(createElement(WordHeaderCard, {
      language: Language.PT, partOfSpeech: PartOfSpeech.NOUN, lemma: "casa",
      gender: "FEMININE", isIrregular: null, translations: ["house"], usageLabels: [],
      contractionParts: [], verbGerundForm: null, verbParticipleForms: [],
      forms: casaForms, searchedForm: "CASAS",
    }));
    assert.match(html, /<header[\s\S]*aria-label="Word forms"[\s\S]*<\/header>/);
    assert.match(html, /Word forms<span[^>]*>7<\/span>/);
    for (const { term } of casaForms) assert.ok(html.includes(`>${term}</button>`));
    assert.match(html, /title="feminine"[^>]*>f\.<\/abbr> · plural/);
    assert.match(html, /title="masculine"[^>]*>m\.<\/abbr> · singular/);
    assert.equal((html.match(/data-searched-form="true"/g) ?? []).length, 1);
    assert.match(html, /data-searched-form="true"[^]*?>casas<\/button>/);
  });

  it("omits the forms section for entries without typed forms", () => {
    for (const forms of [[], [form("house", { formKind: null })]]) {
      assert.equal(renderToStaticMarkup(createElement(WordForms, {
        forms, language: Language.PT, searchedForm: "",
      })), "");
    }
  });
});
