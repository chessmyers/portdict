import type { ComponentType } from "react";

type GuideContentModule = {
  default: ComponentType;
};

const GUIDE_CONTENT_LOADERS: Record<
  string,
  () => Promise<GuideContentModule>
> = {
  "/grammar": () => import("@/content/grammar/index.mdx"),
  "/grammar/lemmas-and-forms": () =>
    import("@/content/grammar/lemmas-and-forms.mdx"),
  "/grammar/parts-of-speech": () =>
    import("@/content/grammar/parts-of-speech.mdx"),
  "/grammar/gender-and-number": () =>
    import("@/content/grammar/gender-and-number.mdx"),
  "/grammar/ambiguity-and-context": () =>
    import("@/content/grammar/ambiguity-and-context.mdx"),
  "/grammar/brazilian-vs-european-portuguese": () =>
    import("@/content/grammar/brazilian-vs-european-portuguese.mdx"),
  "/grammar/verb-conjugations": () =>
    import("@/content/grammar/verb-conjugations/index.mdx"),
  "/grammar/verb-conjugations/indicative": () =>
    import("@/content/grammar/verb-conjugations/indicative/index.mdx"),
  "/grammar/verb-conjugations/indicative/present": () =>
    import("@/content/grammar/verb-conjugations/indicative/present.mdx"),
  "/grammar/verb-conjugations/indicative/preterite-perfect": () =>
    import(
      "@/content/grammar/verb-conjugations/indicative/preterite-perfect.mdx"
    ),
  "/grammar/verb-conjugations/indicative/imperfect": () =>
    import("@/content/grammar/verb-conjugations/indicative/imperfect.mdx"),
  "/grammar/verb-conjugations/indicative/pluperfect": () =>
    import("@/content/grammar/verb-conjugations/indicative/pluperfect.mdx"),
  "/grammar/verb-conjugations/indicative/future": () =>
    import("@/content/grammar/verb-conjugations/indicative/future.mdx"),
  "/grammar/verb-conjugations/subjunctive": () =>
    import("@/content/grammar/verb-conjugations/subjunctive/index.mdx"),
  "/grammar/verb-conjugations/subjunctive/present": () =>
    import("@/content/grammar/verb-conjugations/subjunctive/present.mdx"),
  "/grammar/verb-conjugations/subjunctive/imperfect": () =>
    import("@/content/grammar/verb-conjugations/subjunctive/imperfect.mdx"),
  "/grammar/verb-conjugations/subjunctive/future": () =>
    import("@/content/grammar/verb-conjugations/subjunctive/future.mdx"),
  "/grammar/verb-conjugations/imperative": () =>
    import("@/content/grammar/verb-conjugations/imperative.mdx"),
  "/grammar/verb-conjugations/conditional": () =>
    import("@/content/grammar/verb-conjugations/conditional.mdx"),
  "/grammar/verb-conjugations/non-finite-forms": () =>
    import("@/content/grammar/verb-conjugations/non-finite-forms/index.mdx"),
  "/grammar/verb-conjugations/non-finite-forms/infinitive": () =>
    import(
      "@/content/grammar/verb-conjugations/non-finite-forms/infinitive.mdx"
    ),
  "/grammar/verb-conjugations/non-finite-forms/gerund": () =>
    import("@/content/grammar/verb-conjugations/non-finite-forms/gerund.mdx"),
  "/grammar/verb-conjugations/non-finite-forms/past-participle": () =>
    import(
      "@/content/grammar/verb-conjugations/non-finite-forms/past-participle.mdx"
    ),
  "/guides/how-to-use-the-dictionary": () =>
    import("@/content/guides/how-to-use-the-dictionary.mdx"),
};

export const GUIDE_CONTENT_PATHS = Object.freeze(
  Object.keys(GUIDE_CONTENT_LOADERS),
);

export async function loadGuideContent(path: string) {
  const loader = GUIDE_CONTENT_LOADERS[path];

  if (!loader) {
    throw new Error(`Guide content is not configured: ${path}`);
  }

  return (await loader()).default;
}
