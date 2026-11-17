import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildFormNotice,
  getEnglishPrincipalParts,
  getSummaryTranslations,
  getVerbNominalForms,
} from "@/lib/lemma-detail";

describe("getVerbNominalForms", () => {
  it("keeps all past participles in input order and selects the present gerund", () => {
    const conjugations = [
      { form: "bem-querendo", mood: "gerund", tense: "present" },
      { form: "bem-querido", mood: "participle", tense: "past" },
      { form: "bem-quisto", mood: "participle", tense: "past" },
      { form: "unrelated tense", mood: "participle", tense: "present" },
      { form: "unrelated mood", mood: "indicative", tense: "past" },
    ];
    const before = structuredClone(conjugations);

    assert.deepEqual(getVerbNominalForms(conjugations), {
      gerund: "bem-querendo",
      participles: ["bem-querido", "bem-quisto"],
    });
    assert.deepEqual(conjugations, before);
  });

  it("returns an empty participle list and null gerund when unavailable", () => {
    assert.deepEqual(getVerbNominalForms([]), { gerund: null, participles: [] });
  });
});

describe("getSummaryTranslations", () => {
  it("returns only the first ordered translation from each ordered definition", () => {
    const definitions = [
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
    ];
    const before = structuredClone(definitions);

    assert.deepEqual(getSummaryTranslations(definitions), ["drink", "consume"]);
    assert.deepEqual(definitions, before);
  });

  it("returns an empty list when no definition has a translation", () => {
    assert.deepEqual(
      getSummaryTranslations([{ order: 1, translations: [] }]),
      [],
    );
    assert.deepEqual(getSummaryTranslations([]), []);
  });

  it("removes exact duplicates while preserving sense order and distinct case or accents", () => {
    assert.deepEqual(
      getSummaryTranslations([
        { order: 1, translations: [{ order: 1, text: "heart" }] },
        { order: 2, translations: [{ order: 1, text: "color" }] },
        { order: 3, translations: [{ order: 1, text: "heart" }] },
        { order: 4, translations: [{ order: 1, text: "character" }] },
        { order: 5, translations: [{ order: 1, text: "Heart" }] },
        { order: 6, translations: [{ order: 1, text: "avó" }] },
        { order: 7, translations: [{ order: 1, text: "avô" }] },
      ]),
      ["heart", "color", "character", "Heart", "avó", "avô"],
    );
  });

  it("skips senses with missing or blank first translations", () => {
    assert.deepEqual(
      getSummaryTranslations([
        { order: 1, translations: [] },
        { order: 2, translations: [{ order: 1, text: " " }] },
        { order: 3, translations: [{ order: 1, text: " heart " }] },
      ]),
      ["heart"],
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
