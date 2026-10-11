# Dictionary Import Pipeline

The importer is split into source adapters and one normalized loading contract.
Raw external formats should never write directly to Prisma. Each source module
maps its upstream data into `NormalizedLexicalDataset`, then the local JSON
loader writes that normalized shape into the current dictionary models.

## Pipeline

1. Download or curate a source-specific dataset outside this app.
2. Convert that source into the normalized JSON shape in `scripts/import/types.ts`.
3. Review license, attribution, language pair, and quality filters.
4. Load the normalized JSON with:

```powershell
npm.cmd run import:json -- scripts/import/samples/basic-import.sample.json --replace-source
```

`--replace-source` deletes rows previously loaded with the same `source.sourceId`
before importing the file. Use it for repeatable local imports and fixtures.

## Normalized Shape

The root object is:

- `schemaVersion`: currently `2`.
- `source`: dataset-level source, license, and attribution metadata.
- `lexemes`: normalized lemma records independent of any one external source.

Each lexeme can contain:

- `gender`: `MASCULINE`, `FEMININE`, or `COMMON` for nouns; omit it for unknown gender and all non-nouns.
- `isIrregular`: `true` or `false` for verbs; omit it for non-verbs or when the source cannot determine regularity.
- `usageRegion`: `BRAZIL` or `PORTUGAL` when a Portuguese headword is markedly more typical of that region; omit it for neutral usage.
- `forms`: search aliases such as inflected forms, spelling variants, or abbreviations.
- `senses`: English and Portuguese definitions, examples, and translations.
- `conjugations`: verb forms with mood, tense, person, and number.

Each form can include an optional `formKind`: `INFLECTION`, `DIMINUTIVE`,
`AUGMENTATIVE`, `SUPERLATIVE`, `SPELLING_VARIANT`, or `ABBREVIATION`.
`ABBREVIATION` identifies a conventional shortened written representation of
the lemma, such as `{ "form": "Sr.", "formKind": "ABBREVIATION" }` under
`senhor`. Keep this kind for abbreviated plurals too; in the curated dictionary,
include `gender` and `number` only when established. Independent shortened-word
entries should remain separate lemmas, and symbols and acronyms should not be
automatically classified as abbreviations.

The loader validates `formKind` when provided. It currently stores forms as
`SearchAlias` records with `description`; structured form metadata is not
persisted to the database.

Each sense must contain a non-empty `examples` array, and every example must
provide both `portuguese` and `english`; the loader rejects the dataset before
writing if either side is missing. Every sense likewise requires non-empty
`definitionEn` and `definitionPt` values. Examples belong to the containing
sense, not to individual translations. A translation may provide a
positive integer `order`; when omitted, the loader preserves its position in
the containing `translations` array using one-based ordering.

`usageRegion` is also optional on senses of Portuguese lemmas and on
Portuguese translations. This supports a neutral English entry such as `bus`
with a `BRAZIL` translation (`ônibus`) and a `PORTUGAL` translation
(`autocarro`). The importer rejects unknown regions and regional labels placed
on English lemmas, English translations, or senses of English lemmas.

The loader maps these into the existing Prisma models:

- `NormalizedLexeme` -> `Lemma`
- `NormalizedForm` -> `SearchAlias`
- `NormalizedSense` -> `Definition`
- `NormalizedTranslation` -> `Translation`
- `NormalizedExample` -> `ExampleSentence`
- `NormalizedConjugation` -> `ConjugationForm`

All rows support `source` and `attribution`. If a nested row omits those fields,
the loader inherits them from the dataset-level `source` object.

All source and row levels also accept optional `confidence`, `sourceQuality`,
and `isManualOverride` fields. Scores are clamped from 0 to 100. Manual override
datasets default to top priority, and the loader keeps higher-priority curated
rows when later imports contain duplicate lexemes, forms, translations, examples,
or conjugations.

## Planned Sources

- Wiktionary/Wiktextract: lexical entries, definitions, forms, and some
  translations. Start from Wiktextract JSONL, filter to English and Portuguese,
  and map entries into lexemes and senses.
- Tatoeba: Portuguese-English example sentence pairs. Use only vetted linked
  sentence pairs and attach them to senses or translations after review.
- PanLex: broad translation pairs. Use as candidate translation edges, not as
  final product copy without ranking and review.
- Manual overrides: curated normalized JSON for corrections, preferred
  definitions, disambiguation fixes, and product examples.

Source modules live in `scripts/import/sources`. The external source modules are
intentionally thin until real downloaded files and quality filters are selected.

## Licensing Notes

Verify licenses against the upstream sites before importing production data:

- Wikimedia/Wiktionary content is under Wikimedia project terms, including
  CC BY-SA/GFDL handling for contributed text and attribution/share-alike
  obligations for reuse. Check
  `https://foundation.wikimedia.org/wiki/Policy:Terms_of_Use`.
- Wiktextract is MIT-licensed tooling for extracting Wiktionary data; extracted
  content keeps the Wiktionary content license. Check
  `https://github.com/tatuylonen/wiktextract`.
- Tatoeba downloads are published under CC BY 2.0 FR, with a CC0 subset and
  separate audio licensing. Check `https://tatoeba.org/en/downloads`.
- PanLex database content is published under CC BY-NC-SA 4.0 and requires
  written permission for commercial use. Check `https://panlex.org/license/`.

Do not mix incompatible sources in a production dataset without preserving
source-specific attribution and confirming the app can satisfy redistribution
requirements.
