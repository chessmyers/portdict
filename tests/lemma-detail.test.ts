import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildFormNotice } from "@/lib/lemma-detail";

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
