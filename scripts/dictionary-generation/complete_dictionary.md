# Complete dictionary data

`complete_dictionary/complete_dictionary_1.json` through
`complete_dictionary_100.json` contain top-level arrays of lemma entries.
The exact `(text, language, partOfSpeech)` tuple identifies one lemma.

For nouns, entry-level `gender` is the default for all senses. A sense may
specify `genderOverride` as `MASCULINE`, `FEMININE`, or `COMMON`. An omitted or
null override inherits the entry's gender. `COMMON` means the sense supports
both masculine and feminine use; it does not mean that separate senses have
different genders. Gender overrides apply only to noun senses.

```json
{
  "key": "pt-editorial-noun",
  "text": "editorial",
  "language": "PT",
  "partOfSpeech": "NOUN",
  "gender": "FEMININE",
  "senses": [
    {
      "key": "pt-editorial-noun-sense-002",
      "genderOverride": "MASCULINE",
      "definitionEn": "An article expressing the official opinion of a publication.",
      "definitionPt": "Artigo que expressa a opinião da direção de uma publicação.",
      "order": 2
    }
  ]
}
```

This abbreviated example omits translations, examples, and the other sense.
Sense overrides map to `Definition.genderOverride` in Prisma. Lemma pages
show the default gender in the header and explicit overrides beside their
senses. Existing records with no override keep their previous behavior.

When combining entries, retain all senses and form objects (including their
gender), give senses unique keys and consecutive orders, and move labels
that applied only to a source entry onto its senses. Keep definitions,
translations, examples, and notes intact.
