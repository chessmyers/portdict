from __future__ import annotations

import importlib.util
import sys
import unittest
from pathlib import Path


MODULE_PATH = Path(__file__).with_name("convert_kaikki_dictionary.py")
MODULE_SPEC = importlib.util.spec_from_file_location(
    "convert_kaikki_dictionary", MODULE_PATH
)
if MODULE_SPEC is None or MODULE_SPEC.loader is None:
    raise RuntimeError(f"Unable to load {MODULE_PATH}")
converter = importlib.util.module_from_spec(MODULE_SPEC)
sys.modules[MODULE_SPEC.name] = converter
MODULE_SPEC.loader.exec_module(converter)


class ConvertKaikkiDictionaryTests(unittest.TestCase):
    def test_converts_headword_and_nests_verb_forms(self) -> None:
        entries = [
            {
                "word": "beber",
                "lang_code": "pt",
                "pos": "verb",
                "senses": [{"glosses": ["ato de ingerir líquido"]}],
                "forms": [
                    {
                        "form": "bebeste",
                        "tags": [
                            "singular",
                            "second-person",
                            "indicative",
                            "past",
                        ],
                    }
                ],
            },
            {
                "word": "bebeste",
                "lang_code": "pt",
                "pos": "verb",
                "tags": ["form-of"],
                "senses": [
                    {
                        "glosses": ["segunda pessoa do singular de beber"],
                        "tags": ["form-of"],
                        "form_of": [{"word": "beber"}],
                    }
                ],
            },
        ]

        dataset, report = converter.build_dataset(entries)

        self.assertEqual(len(dataset["lexemes"]), 1)
        beber = dataset["lexemes"][0]
        self.assertEqual(beber["text"], "beber")
        self.assertIsNone(beber["senses"][0]["definitionEn"])
        self.assertEqual(beber["senses"][0]["translations"], [])
        self.assertEqual(beber["senses"][0]["examples"], [])
        self.assertEqual(
            beber["senses"][0]["definitionPt"], "ato de ingerir líquido"
        )
        self.assertEqual(
            beber["conjugations"],
            [
                {
                    "form": "bebeste",
                    "mood": "indicative",
                    "tense": "preterite",
                    "person": "second",
                    "number": "singular",
                }
            ],
        )
        self.assertNotIn("forms", beber)
        self.assertEqual(report["counts"]["formOfRecords"], 1)

    def test_maps_nonverb_forms_to_search_aliases(self) -> None:
        entries = [
            {
                "word": "casa",
                "lang_code": "pt",
                "pos": "noun",
                "tags": ["feminine"],
                "senses": [{"glosses": ["edifício usado como moradia"]}],
                "forms": [{"form": "casas", "tags": ["plural"]}],
            }
        ]

        dataset, _ = converter.build_dataset(entries)

        self.assertEqual(
            dataset["lexemes"][0]["forms"],
            [{"form": "casas"}],
        )
        self.assertEqual(dataset["lexemes"][0]["gender"], "FEMININE")

    def test_maps_common_gender_only_for_nouns(self) -> None:
        entries = [
            {
                "word": "estudante",
                "lang_code": "pt",
                "pos": "noun",
                "tags": ["common"],
                "senses": [{"glosses": ["pessoa que estuda"]}],
            },
            {
                "word": "paulista",
                "lang_code": "pt",
                "pos": "adj",
                "tags": ["common", "dual"],
                "senses": [{"glosses": ["relativo a São Paulo"]}],
            },
        ]

        dataset, _ = converter.build_dataset(entries)
        lexemes = {lexeme["text"]: lexeme for lexeme in dataset["lexemes"]}

        self.assertEqual(lexemes["estudante"]["gender"], "COMMON")
        self.assertNotIn("gender", lexemes["paulista"])

    def test_skips_non_portuguese_and_unsupported_entries(self) -> None:
        entries = [
            {
                "word": "peluche",
                "lang_code": "es",
                "pos": "noun",
                "senses": [{"glosses": ["peluche"]}],
            },
            {
                "word": "Lisboa",
                "lang_code": "pt",
                "pos": "name",
                "senses": [{"glosses": ["capital de Portugal"]}],
            },
        ]

        dataset, report = converter.build_dataset(entries)

        self.assertEqual(dataset["lexemes"], [])
        self.assertEqual(report["counts"]["skippedPos:name"], 1)

    def test_maps_articles_into_the_existing_part_of_speech_schema(self) -> None:
        entries = [
            {
                "word": "a",
                "lang_code": "pt",
                "pos": "article",
                "senses": [{"glosses": ["artigo definido feminino singular"]}],
            }
        ]

        dataset, _ = converter.build_dataset(entries)

        self.assertEqual(dataset["lexemes"][0]["partOfSpeech"], "ADJECTIVE")

    def test_reports_content_that_still_needs_english_enrichment(self) -> None:
        entries = [
            {
                "word": "excerto",
                "lang_code": "pt",
                "pos": "noun",
                "senses": [
                    {
                        "glosses": ["fragmento de um texto"],
                        "examples": [{"text": "Li um excerto do livro."}],
                    }
                ],
                "translations": [
                    {
                        "lang_code": "en",
                        "word": "excerpt",
                        "sense_index": 1,
                    }
                ],
            }
        ]

        dataset, report = converter.build_dataset(entries)

        sense = dataset["lexemes"][0]["senses"][0]
        self.assertEqual(
            sense["translations"],
            [{"text": "excerpt", "language": "EN", "order": 1}],
        )
        self.assertEqual(sense["examples"], [])
        self.assertEqual(
            report["counts"]["portugueseExamplesNeedingEnglish"], 1
        )

    def test_normalizes_available_model_fields_without_inventing_content(self) -> None:
        entries = [
            {
                "word": "ônibus",
                "lang_code": "pt",
                "pos": "noun",
                "tags": ["masculine", "Brazilian Portuguese"],
                "senses": [
                    {
                        "glosses": ["veículo de transporte coletivo"],
                        "definition_en": "A road vehicle for public transport.",
                        "tags": ["Brazil"],
                        "examples": [
                            {
                                "text": "Peguei o ônibus cedo.",
                                "translation": "I took the bus early.",
                            }
                        ],
                    }
                ],
                "translations": [
                    {"lang_code": "en", "word": "bus", "sense_index": 1},
                    {"lang_code": "en", "word": "bus", "sense_index": 1},
                ],
            }
        ]

        dataset, report = converter.build_dataset(entries)

        lexeme = dataset["lexemes"][0]
        self.assertEqual(lexeme["usageRegion"], "BRAZIL")
        self.assertEqual(
            lexeme["senses"][0],
            {
                "key": "pt-onibus-noun-sense-001",
                "definitionEn": "A road vehicle for public transport.",
                "definitionPt": "veículo de transporte coletivo",
                "order": 1,
                "translations": [
                    {"text": "bus", "language": "EN", "order": 1}
                ],
                "examples": [
                    {
                        "portuguese": "Peguei o ônibus cedo.",
                        "english": "I took the bus early.",
                    }
                ],
                "usageRegion": "BRAZIL",
            },
        )
        self.assertEqual(report["counts"]["translations"], 1)
        self.assertEqual(report["counts"]["bilingualExamples"], 1)

    def test_emits_irregularity_only_when_kaikki_supplies_it(self) -> None:
        entries = [
            {
                "word": "ser",
                "lang_code": "pt",
                "pos": "verb",
                "tags": ["irregular"],
                "senses": [{"glosses": ["existir"]}],
            },
            {
                "word": "comer",
                "lang_code": "pt",
                "pos": "verb",
                "senses": [{"glosses": ["ingerir alimento"]}],
            },
        ]

        dataset, _ = converter.build_dataset(entries)
        lexemes = {lexeme["text"]: lexeme for lexeme in dataset["lexemes"]}

        self.assertIs(lexemes["ser"]["isIrregular"], True)
        self.assertNotIn("isIrregular", lexemes["comer"])


if __name__ == "__main__":
    unittest.main()
