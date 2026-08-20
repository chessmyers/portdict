from __future__ import annotations

import importlib.util
import json
import sys
import tempfile
import unittest
from pathlib import Path
from typing import Any, Sequence


SCRIPT_DIR = Path(__file__).resolve().parent
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

MODULE_PATH = SCRIPT_DIR / "convert_filtered_kaikki_dictionary.py"
MODULE_SPEC = importlib.util.spec_from_file_location(
    "convert_filtered_kaikki_dictionary", MODULE_PATH
)
if MODULE_SPEC is None or MODULE_SPEC.loader is None:
    raise RuntimeError(f"Unable to load {MODULE_PATH}")
converter = importlib.util.module_from_spec(MODULE_SPEC)
sys.modules[MODULE_SPEC.name] = converter
MODULE_SPEC.loader.exec_module(converter)


class ConvertFilteredKaikkiDictionaryTests(unittest.TestCase):
    def convert(
        self, target_words: Sequence[str], entries: Sequence[dict[str, Any]]
    ) -> tuple[dict[str, Any], dict[str, Any]]:
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            targets_path = root / "targets.txt"
            kaikki_path = root / "extract.jsonl"
            targets_path.write_text(
                "\n".join(target_words) + "\n", encoding="utf-8"
            )
            kaikki_path.write_text(
                "\n".join(
                    json.dumps(entry, ensure_ascii=False) for entry in entries
                )
                + "\n",
                encoding="utf-8",
            )
            return converter.convert_filtered_dictionary(
                targets_path, kaikki_path
            )

    def test_emits_exact_headword_and_excludes_unrelated_headword(self) -> None:
        dataset, report = self.convert(
            ["casa"],
            [
                {
                    "word": "alheio",
                    "lang_code": "pt",
                    "pos": "adj",
                    "senses": [{"glosses": ["que pertence a outro"]}],
                },
                {
                    "word": "casa",
                    "lang_code": "pt",
                    "pos": "noun",
                    "senses": [
                        {
                            "glosses": ["edifício usado como moradia"],
                            "examples": [{"text": "A casa é azul."}],
                        }
                    ],
                },
            ],
        )

        self.assertEqual(
            [lexeme["text"] for lexeme in dataset["lexemes"]], ["casa"]
        )
        sense = dataset["lexemes"][0]["senses"][0]
        self.assertEqual(sense["definitionPt"], "edifício usado como moradia")
        self.assertIsNone(sense["definitionEn"])
        self.assertEqual(sense["translations"], [])
        self.assertEqual(sense["examples"], [])
        self.assertEqual(report["counts"]["englishDefinitionGaps"], 1)
        self.assertEqual(report["counts"]["senseExampleGaps"], 1)
        self.assertEqual(
            report["modelCompatibility"],
            {
                "schemaVersion": 2,
                "fieldLayout": "NormalizedLexicalDataset",
                "importReady": False,
            },
        )
        self.assertEqual(
            report["counts"]["portugueseExamplesNeedingEnglish"], 1
        )

    def test_matching_is_nfc_casefolded_and_preserves_accents(self) -> None:
        dataset, report = self.convert(
            ["PELÚCIA", "pelucia"],
            [
                {
                    "word": "pelu\u0301cia",
                    "lang_code": "pt",
                    "pos": "noun",
                    "senses": [{"glosses": ["tecido aveludado"]}],
                }
            ],
        )

        self.assertEqual(dataset["lexemes"][0]["text"], "pelu\u0301cia")
        self.assertEqual(report["unresolvedTargets"], ["pelucia"])
        self.assertEqual(report["counts"]["uniqueNormalizedTargets"], 2)
        self.assertEqual(report["counts"]["reconciledUniqueTargets"], 2)

    def test_complete_source_content_uses_the_normalized_sense_model(self) -> None:
        dataset, report = self.convert(
            ["autocarro"],
            [
                {
                    "word": "autocarro",
                    "lang_code": "pt",
                    "pos": "noun",
                    "tags": ["masculine", "European Portuguese"],
                    "senses": [
                        {
                            "glosses": ["veículo de transporte coletivo"],
                            "definition_en": "A road vehicle for public transport.",
                            "examples": [
                                {
                                    "text": "Apanhei o autocarro cedo.",
                                    "translation": "I caught the bus early.",
                                }
                            ],
                        }
                    ],
                    "translations": [
                        {"lang_code": "en", "word": "bus", "sense_index": 1}
                    ],
                }
            ],
        )

        self.assertEqual(dataset["schemaVersion"], 2)
        self.assertEqual(dataset["lexemes"][0]["usageRegion"], "PORTUGAL")
        self.assertEqual(
            dataset["lexemes"][0]["senses"][0]["translations"],
            [{"text": "bus", "language": "EN", "order": 1}],
        )
        self.assertEqual(
            dataset["lexemes"][0]["senses"][0]["examples"],
            [
                {
                    "portuguese": "Apanhei o autocarro cedo.",
                    "english": "I caught the bus early.",
                }
            ],
        )
        self.assertIs(report["modelCompatibility"]["importReady"], True)

    def test_conjugated_target_adds_parent_dependency_in_either_jsonl_order(
        self,
    ) -> None:
        parent = {
            "word": "beber",
            "lang_code": "pt",
            "pos": "verb",
            "senses": [{"glosses": ["ingerir um líquido"]}],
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
        }
        form = {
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
        }

        for entries in ([form, parent], [parent, form]):
            with self.subTest(first_entry=entries[0]["word"]):
                dataset, report = self.convert(["bebeste"], entries)
                self.assertEqual(
                    [lexeme["text"] for lexeme in dataset["lexemes"]],
                    ["beber"],
                )
                self.assertEqual(
                    dataset["lexemes"][0]["conjugations"],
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
                self.assertEqual(
                    report["counts"]["parentLemmasAddedAsDependencies"], 1
                )
                self.assertEqual(
                    report["counts"]["targetsResolvedAsFormsOrConjugations"],
                    1,
                )

    def test_target_with_headword_and_form_analyses_retains_both(self) -> None:
        dataset, report = self.convert(
            ["como"],
            [
                {
                    "word": "comer",
                    "lang_code": "pt",
                    "pos": "verb",
                    "senses": [{"glosses": ["ingerir alimento"]}],
                    "forms": [
                        {
                            "form": "como",
                            "tags": [
                                "first-person",
                                "singular",
                                "indicative",
                                "present",
                            ],
                        }
                    ],
                },
                {
                    "word": "como",
                    "lang_code": "pt",
                    "pos": "adv",
                    "senses": [{"glosses": ["da maneira que"]}],
                },
            ],
        )

        analyses = {
            (lexeme["text"], lexeme["partOfSpeech"])
            for lexeme in dataset["lexemes"]
        }
        self.assertEqual(analyses, {("comer", "VERB"), ("como", "ADVERB")})
        comer = next(
            lexeme for lexeme in dataset["lexemes"] if lexeme["text"] == "comer"
        )
        self.assertEqual(comer["conjugations"][0]["form"], "como")
        self.assertEqual(
            report["counts"]["targetsWithBothHeadwordAndFormAnalyses"], 1
        )

    def test_homographs_with_different_parts_of_speech_remain_separate(self) -> None:
        dataset, _ = self.convert(
            ["banco"],
            [
                {
                    "word": "banco",
                    "lang_code": "pt",
                    "pos": "verb",
                    "senses": [{"glosses": ["primeira pessoa de bancar"]}],
                },
                {
                    "word": "banco",
                    "lang_code": "pt",
                    "pos": "noun",
                    "senses": [{"glosses": ["instituição financeira"]}],
                },
            ],
        )

        self.assertEqual(len(dataset["lexemes"]), 2)
        self.assertEqual(
            {lexeme["partOfSpeech"] for lexeme in dataset["lexemes"]},
            {"NOUN", "VERB"},
        )
        self.assertEqual(
            len({lexeme["key"] for lexeme in dataset["lexemes"]}), 2
        )

    def test_reports_unsupported_unresolved_and_missing_form_parent(self) -> None:
        dataset, report = self.convert(
            ["Lisboa", "fantasma", "falhei"],
            [
                {
                    "word": "Lisboa",
                    "lang_code": "pt",
                    "pos": "name",
                    "senses": [{"glosses": ["capital de Portugal"]}],
                },
                {
                    "word": "falhei",
                    "lang_code": "pt",
                    "pos": "verb",
                    "tags": ["form-of"],
                    "senses": [
                        {
                            "glosses": ["forma de um verbo ausente"],
                            "tags": ["form-of"],
                            "form_of": [{"word": "falhar"}],
                        }
                    ],
                },
            ],
        )

        self.assertEqual(dataset["lexemes"], [])
        self.assertEqual(report["unsupportedTargets"], ["Lisboa"])
        self.assertEqual(report["unresolvedTargets"], ["fantasma", "falhei"])
        self.assertEqual(report["skippedPartsOfSpeech"], {"name": 1})
        self.assertEqual(
            report["unresolvedFormOfReferences"],
            [
                {
                    "target": "falhei",
                    "parent": "falhar",
                    "partOfSpeech": "VERB",
                }
            ],
        )

    def test_output_follows_target_order_and_is_deterministic(self) -> None:
        entries = [
            {
                "word": "alfa",
                "lang_code": "pt",
                "pos": "noun",
                "senses": [{"glosses": ["primeira letra"]}],
            },
            {
                "word": "zeta",
                "lang_code": "pt",
                "pos": "noun",
                "senses": [{"glosses": ["letra grega"]}],
            },
        ]

        first = self.convert(["zeta", "alfa"], entries)
        second = self.convert(["zeta", "alfa"], entries)

        self.assertEqual(first, second)
        self.assertEqual(
            [lexeme["text"] for lexeme in first[0]["lexemes"]],
            ["zeta", "alfa"],
        )

    def test_invalid_jsonl_reports_the_line_number(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            targets_path = root / "targets.txt"
            kaikki_path = root / "extract.jsonl"
            targets_path.write_text("casa\n", encoding="utf-8")
            kaikki_path.write_text(
                '{"word":"casa","lang_code":"pt","pos":"noun","senses":[]}\n'
                "not-json\n",
                encoding="utf-8",
            )

            with self.assertRaisesRegex(ValueError, r"line 2"):
                converter.convert_filtered_dictionary(targets_path, kaikki_path)


if __name__ == "__main__":
    unittest.main()
