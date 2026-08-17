import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildFormNotice,
  getEnglishPrincipalParts,
  getPrimaryTranslation,
} from "@/lib/lemma-detail";

describe("getPrimaryTranslation", () => {
  it("returns the first ordered translation from the first ordered definition", () => {
    const translation = getPrimaryTranslation([
      {
        order: 2,
        translations: [{ order: 1, text: "consume" }],
      },
      {
        order: 1,
        translations: [
          { order: 2, text: "have a drink" },
          { order: 1, text: "drink" },
        ],
      },
    ]);

    assert.equal(translation, "drink");
  });

  it("returns null when no definition has a translation", () => {
    assert.equal(
      getPrimaryTranslation([{ order: 1, translations: [] }]),
      null,
    );
  });
});

describe("buildFormNotice", () => {
  it("describes a searched conjugated verb form", () => {
    const notice = buildFormNotice({
      lemmaText: "beber",
      searchedForm: "bebo",
      aliases: [
        {
          term: "bebo",
          normalizedTerm: "bebo",
          description: "First-person singular present indicative of beber.",
        },
      ],
      conjugations: [
        {
          form: "bebo",
          normalizedForm: "bebo",
          mood: "indicative",
          tense: "present",
          person: "first",
          number: "singular",
        },
      ],
    });

    assert.deepEqual(notice, {
      form: "bebo",
      description: "first-person singular present indicative",
      lemmaText: "beber",
    });
  });

  it("describes a searched alias form", () => {
    const notice = buildFormNotice({
      lemmaText: "casa",
      searchedForm: "casas",
      aliases: [
        {
          term: "casas",
          normalizedTerm: "casas",
          description: "Plural form of casa.",
        },
      ],
      conjugations: [],
    });

    assert.deepEqual(notice, {
      form: "casas",
      description: "plural form",
      lemmaText: "casa",
    });
  });

  it("does not show a notice without a form", () => {
    assert.equal(
      buildFormNotice({
        lemmaText: "casa",
        searchedForm: " ",
        aliases: [],
        conjugations: [],
      }),
      null,
    );
  });

  it("does not describe an unrelated query-string value as an inflection", () => {
    assert.equal(
      buildFormNotice({
        lemmaText: "beber",
        searchedForm: "house",
        aliases: [],
        conjugations: [],
      }),
      null,
    );
  });
});

describe("getEnglishPrincipalParts", () => {
  it("maps English conjugation records to their five principal parts", () => {
    const principalParts = getEnglishPrincipalParts([
      {
        form: "drink",
        mood: "infinitive",
        tense: "impersonal",
      },
      {
        form: "drinks",
        mood: "indicative",
        tense: "present",
        person: "third",
        number: "singular",
      },
      {
        form: "drank",
        mood: "indicative",
        tense: "past",
      },
      {
        form: "drunk",
        mood: "participle",
        tense: "past",
      },
      {
        form: "drinking",
        mood: "gerund",
        tense: "present",
      },
    ]);

    assert.deepEqual(principalParts, {
      base: "drink",
      thirdPersonSingular: "drinks",
      simplePast: "drank",
      pastParticiple: "drunk",
      presentParticiple: "drinking",
    });
  });
});
