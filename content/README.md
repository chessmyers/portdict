# Grammar content authoring

The files in this folder contain the editable bodies for the grammar and
dictionary guides. Their folder structure mirrors the public URL structure.
Titles, summaries, navigation, canonical URLs, and publishing status live in
`lib/grammar/guides.ts`.

## Editing a lesson

- Do not add an `h1`; the shared page shell already renders the bilingual page
  title.
- Start lesson sections with `##` headings.
- Keep explanations in clear English for A1-B1 learners.
- Mark Portuguese examples through the `Example` component so the language and
  translation remain accessible.
- Prefer modern Brazilian Portuguese. Use `VariantNote` when European
  Portuguese commonly differs.
- Keep every guide as `status: "draft"` until its language and examples have
  been reviewed. Change only that guide to `status: "published"` when it is
  ready for indexing.

## Available components

```mdx
<Example
  portuguese="Eu bebo água."
  english="I drink water."
  note="Optional learner note."
  lang="pt-BR"
/>

<CommonMistake>
  Explain the likely error and give the corrected form.
</CommonMistake>

<VariantNote>
  Explain a concise Brazilian/European Portuguese difference.
</VariantNote>

<TryDictionary term="bebo" />
```

Use `GuideSection` only for a page that needs a stable deep-link target, such
as the affirmative and negative imperative sections.

`Example` defaults to `lang="pt-BR"`. Set `lang="pt-PT"` for European
Portuguese so assistive technology receives the correct language tag.

## Lesson order

1. When it is used
2. How it is formed
3. Bilingual examples
4. Comparison with related forms
5. Common mistakes
6. Try it in the dictionary

Related-guide cards are added automatically by the shared page shell.

Run `npm.cmd run build` after editing MDX. The build catches malformed JSX,
missing components, and invalid content imports.
