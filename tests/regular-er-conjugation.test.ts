import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildRegularErSupplement } from "@/lib/regular-er-conjugation";

describe("regular -er conjugation supplement", () => {
  it("covers missing simple tenses, imperatives, and non-finite forms", () => {
    const conjugations = buildRegularErSupplement("beber");
    const forms = new Set(conjugations.map((item) => item.form));
    const sections = new Set(
      conjugations.map((item) => `${item.mood}:${item.tense}`),
    );

    assert.ok(forms.has("bebêramos"));
    assert.ok(forms.has("beberíamos"));
    assert.ok(forms.has("bebêssemos"));
    assert.ok(forms.has("beberdes"));
    assert.ok(forms.has("não bebas"));
    assert.ok(forms.has("bebendo"));
    assert.ok(forms.has("bebido"));
    assert.ok(sections.has("indicative:pluperfect"));
    assert.ok(sections.has("conditional:present"));
    assert.ok(sections.has("subjunctive:future"));
    assert.ok(sections.has("infinitive:personal"));
    assert.ok(sections.has("infinitive:impersonal"));
  });

  it("rejects non--er infinitives", () => {
    assert.throws(
      () => buildRegularErSupplement("falar"),
      /Expected a Portuguese -er infinitive/,
    );
  });
});
