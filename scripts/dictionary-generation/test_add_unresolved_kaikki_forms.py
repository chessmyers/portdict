from __future__ import annotations

import importlib.util
import sys
import unittest
from pathlib import Path


MODULE_PATH = Path(__file__).with_name("add_unresolved_kaikki_forms.py")
MODULE_SPEC = importlib.util.spec_from_file_location(
    "add_unresolved_kaikki_forms", MODULE_PATH
)
if MODULE_SPEC is None or MODULE_SPEC.loader is None:
    raise RuntimeError(f"Unable to load {MODULE_PATH}")
unresolved_forms = importlib.util.module_from_spec(MODULE_SPEC)
sys.modules[MODULE_SPEC.name] = unresolved_forms
MODULE_SPEC.loader.exec_module(unresolved_forms)


class AddUnresolvedKaikkiFormsTests(unittest.TestCase):
    def test_adds_targets_from_forms_and_conjugations_with_matching_pos(self) -> None:
        dataset = {
            "lexemes": [
                {
                    "key": "pt-abafado-adjective",
                    "text": "abafado",
                    "partOfSpeech": "ADJECTIVE",
                    "forms": [{"form": "abafada"}, {"form": "abafados"}],
                },
                {
                    "key": "pt-acordar-verb",
                    "text": "acordar",
                    "partOfSpeech": "VERB",
                    "conjugations": [
                        {
                            "form": "acordado",
                            "mood": "participle",
                            "tense": "past",
                        }
                    ],
                },
                {
                    "key": "pt-outro-noun",
                    "text": "outro",
                    "partOfSpeech": "NOUN",
                    "forms": [{"form": "abafada"}],
                },
            ]
        }
        source_report = {
            "unresolvedFormOfReferences": [
                {
                    "target": "abafadas",
                    "parent": "abafada",
                    "partOfSpeech": "ADJECTIVE",
                },
                {
                    "target": "acordada",
                    "parent": "acordado",
                    "partOfSpeech": "VERB",
                },
                {
                    "target": "inexistentes",
                    "parent": "inexistente",
                    "partOfSpeech": "ADJECTIVE",
                },
            ]
        }

        report = unresolved_forms.add_unresolved_forms(dataset, source_report)

        self.assertEqual(
            [form["form"] for form in dataset["lexemes"][0]["forms"]],
            ["abafada", "abafadas", "abafados"],
        )
        self.assertEqual(
            dataset["lexemes"][1]["forms"], [{"form": "acordada"}]
        )
        self.assertNotIn("abafadas", dataset["lexemes"][2]["forms"])
        self.assertEqual(
            [entry["target"] for entry in report["addedForms"]],
            ["abafadas", "acordada"],
        )
        self.assertEqual(
            report["addedForms"][1]["matchedLexemes"][0]["parentFoundIn"],
            ["conjugations"],
        )
        self.assertEqual(
            [entry["target"] for entry in report["notAddedForms"]],
            ["inexistentes"],
        )

    def test_retries_entries_until_newly_added_parent_can_be_found(self) -> None:
        dataset = {
            "lexemes": [
                {
                    "key": "pt-profundo-adjective",
                    "text": "profundo",
                    "partOfSpeech": "ADJECTIVE",
                    "forms": [{"form": "profunda"}],
                }
            ]
        }
        source_report = {
            "unresolvedFormOfReferences": [
                {
                    "target": "profundíssimas",
                    "parent": "profundíssima",
                    "partOfSpeech": "ADJECTIVE",
                },
                {
                    "target": "profundíssima",
                    "parent": "profunda",
                    "partOfSpeech": "ADJECTIVE",
                },
            ]
        }

        report = unresolved_forms.add_unresolved_forms(dataset, source_report)

        self.assertEqual(
            [entry["target"] for entry in report["addedForms"]],
            ["profundíssimas", "profundíssima"],
        )
        self.assertEqual(report["notAddedForms"], [])
        self.assertEqual(
            {form["form"] for form in dataset["lexemes"][0]["forms"]},
            {"profunda", "profundíssima", "profundíssimas"},
        )

    def test_is_idempotent_and_reports_an_existing_target_as_resolved(self) -> None:
        dataset = {
            "lexemes": [
                {
                    "key": "pt-abafado-adjective",
                    "text": "abafado",
                    "partOfSpeech": "ADJECTIVE",
                    "forms": [{"form": "abafada"}],
                }
            ]
        }
        source_report = {
            "unresolvedFormOfReferences": [
                {
                    "target": "abafadas",
                    "parent": "abafada",
                    "partOfSpeech": "ADJECTIVE",
                }
            ]
        }

        unresolved_forms.add_unresolved_forms(dataset, source_report)
        second_report = unresolved_forms.add_unresolved_forms(dataset, source_report)

        self.assertEqual(
            [form["form"] for form in dataset["lexemes"][0]["forms"]],
            ["abafada", "abafadas"],
        )
        self.assertEqual(
            second_report["addedForms"][0]["matchedLexemes"][0]["targetAction"],
            "already-present",
        )


if __name__ == "__main__":
    unittest.main()
