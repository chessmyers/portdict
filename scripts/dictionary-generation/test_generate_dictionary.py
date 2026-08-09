from __future__ import annotations

import importlib.util
import json
import sys
import tempfile
import unittest
from pathlib import Path


MODULE_PATH = Path(__file__).with_name("generate_dictionary.py")
MODULE_SPEC = importlib.util.spec_from_file_location("generate_dictionary", MODULE_PATH)
if MODULE_SPEC is None or MODULE_SPEC.loader is None:
    raise RuntimeError(f"Unable to load {MODULE_PATH}")
dictionary = importlib.util.module_from_spec(MODULE_SPEC)
sys.modules[MODULE_SPEC.name] = dictionary
MODULE_SPEC.loader.exec_module(dictionary)


def empty_morphology() -> dict[str, None]:
    return {"mood": None, "tense": None, "person": None, "number": None}


def sense(definition: str, translation: str) -> dict[str, object]:
    return {
        "definition": definition,
        "translations": [
            {
                "text": translation,
                "context": None,
                "examples": [
                    {
                        "portuguese": "Este exemplo e simples.",
                        "english": "This example is simple.",
                    }
                ],
            }
        ],
    }


def complete_conjugations(lemma: str) -> list[dict[str, object]]:
    conjugations = []
    for index, (mood, tense, person, number) in enumerate(
        dictionary.EXPECTED_VERB_SLOTS, start=1
    ):
        form = f"{lemma}-{index}"
        if (mood, tense, person, number) == (
            "indicative",
            "present",
            "first",
            "singular",
        ):
            form = "como" if lemma == "comer" else form
        conjugations.append(
            {
                "form": form,
                "mood": mood,
                "tense": tense,
                "person": person,
                "number": number,
                "description": form,
            }
        )
    return conjugations


def noun_headword(word: str) -> dict[str, object]:
    return {
        "inputWord": word,
        "analyses": [
            {
                "canonicalLemma": word,
                "partOfSpeech": "NOUN",
                "gender": "feminine",
                "formDescription": None,
                "morphology": empty_morphology(),
                "senses": [sense("A dwelling.", "house")],
                "conjugations": [],
            }
        ],
    }


def response_line(custom_id: str, payload: dict[str, object]) -> dict[str, object]:
    return {
        "custom_id": custom_id,
        "response": {
            "status_code": 200,
            "body": {
                "status": "completed",
                "output": [
                    {
                        "type": "message",
                        "content": [
                            {
                                "type": "output_text",
                                "text": json.dumps(payload),
                            }
                        ],
                    }
                ],
            },
        },
        "error": None,
    }


class NormalizationTests(unittest.TestCase):
    def test_normalization_matches_search_behavior(self) -> None:
        self.assertEqual(dictionary.normalize_search_term("  Coração!  "), "coracao")
        self.assertEqual(dictionary.normalize_search_term("água-de-coco"), "agua-de-coco")

    def test_word_reader_skips_case_duplicates_but_preserves_diacritics(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "words.txt"
            path.write_text("casa\n\nCASA\npor\npôr\ncomer\n", encoding="utf-8")
            words, blanks, duplicates = dictionary.read_word_file(path)

        self.assertEqual(words, ["casa", "por", "pôr", "comer"])
        self.assertEqual(blanks, 1)
        self.assertEqual(duplicates, 1)


class RequestTests(unittest.TestCase):
    def test_batch_line_uses_responses_and_strict_schema(self) -> None:
        spec = dictionary.WordRequestSpec(
            custom_id="word-00000001",
            surface_word="casa",
            normalized_word="casa",
            spacy_analysis=[],
        )
        line = dictionary.build_batch_request_line(spec, "gpt-5.6-luna")

        self.assertEqual(line["url"], "/v1/responses")
        self.assertEqual(line["body"]["model"], "gpt-5.6-luna")
        self.assertFalse(line["body"]["store"])
        self.assertTrue(line["body"]["text"]["format"]["strict"])
        self.assertFalse(
            line["body"]["text"]["format"]["schema"]["additionalProperties"]
        )

    def test_batch_chunking_honors_request_count(self) -> None:
        specs = [
            dictionary.WordRequestSpec(
                custom_id=f"word-{index:08d}",
                surface_word=f"palavra-{index}",
                normalized_word=f"palavra-{index}",
                spacy_analysis=[],
            )
            for index in range(1, 4)
        ]
        chunks = dictionary.chunk_request_specs_for_batch(
            specs, 2, "gpt-5.6-luna"
        )

        self.assertEqual([len(chunk) for chunk in chunks], [2, 1])

    def test_full_verb_table_has_every_supported_slot(self) -> None:
        spec = dictionary.WordRequestSpec(
            custom_id="word-00000001",
            surface_word="comer",
            normalized_word="comer",
            spacy_analysis=[],
        )
        payload = {
            "inputWord": "comer",
            "analyses": [
                {
                    "canonicalLemma": "comer",
                    "partOfSpeech": "VERB",
                    "gender": None,
                    "formDescription": None,
                    "morphology": empty_morphology(),
                    "senses": [sense("To consume food.", "eat")],
                    "conjugations": complete_conjugations("comer"),
                }
            ],
        }

        validated = dictionary.validate_word_analysis(payload, spec)
        self.assertEqual(
            len(validated["analyses"][0]["conjugations"]),
            len(dictionary.EXPECTED_VERB_SLOTS),
        )


class BatchParsingTests(unittest.TestCase):
    def test_results_are_mapped_by_custom_id_not_output_order(self) -> None:
        casa_spec = dictionary.WordRequestSpec(
            custom_id="word-00000001",
            surface_word="casa",
            normalized_word="casa",
            spacy_analysis=[],
        )
        casas_spec = dictionary.WordRequestSpec(
            custom_id="word-00000002",
            surface_word="casas",
            normalized_word="casas",
            spacy_analysis=[],
        )
        casas_payload = {
            "inputWord": "casas",
            "analyses": [
                {
                    "canonicalLemma": "casa",
                    "partOfSpeech": "NOUN",
                    "gender": "feminine",
                    "formDescription": "Plural of casa.",
                    "morphology": empty_morphology(),
                    "senses": [],
                    "conjugations": [],
                }
            ],
        }

        with tempfile.TemporaryDirectory() as directory:
            output = Path(directory) / "output.jsonl"
            output.write_text(
                "\n".join(
                    json.dumps(line)
                    for line in (
                        response_line(casas_spec.custom_id, casas_payload),
                        response_line(casa_spec.custom_id, noun_headword("casa")),
                    )
                ),
                encoding="utf-8",
            )
            successes, failures = dictionary.process_batch_result_files(
                output, None, [casa_spec, casas_spec]
            )

        self.assertEqual(set(successes), {casa_spec.custom_id, casas_spec.custom_id})
        self.assertEqual(failures, {})
        self.assertEqual(successes[casa_spec.custom_id]["inputWord"], "casa")


class AssemblyTests(unittest.TestCase):
    def test_missing_referenced_lemma_is_scheduled_for_repair(self) -> None:
        casas_spec = dictionary.WordRequestSpec(
            custom_id="word-00000001",
            surface_word="casas",
            normalized_word="casas",
            spacy_analysis=[],
        )
        payload = {
            "inputWord": "casas",
            "analyses": [
                {
                    "canonicalLemma": "casa",
                    "partOfSpeech": "NOUN",
                    "gender": "feminine",
                    "formDescription": "Plural of casa.",
                    "morphology": empty_morphology(),
                    "senses": [],
                    "conjugations": [],
                }
            ],
        }
        dictionary.validate_word_analysis(payload, casas_spec)

        missing = dictionary.find_missing_lemma_identities(
            {casas_spec.custom_id: payload}, [casas_spec], [casas_spec]
        )

        self.assertEqual(missing, [("casa", "NOUN")])

    def test_como_preserves_headwords_and_comer_conjugation_link(self) -> None:
        como_spec = dictionary.WordRequestSpec(
            custom_id="word-00000001",
            surface_word="como",
            normalized_word="como",
            spacy_analysis=[],
        )
        comer_spec = dictionary.WordRequestSpec(
            custom_id="word-00000002",
            surface_word="comer",
            normalized_word="comer",
            spacy_analysis=[],
        )
        como_payload = {
            "inputWord": "como",
            "analyses": [
                {
                    "canonicalLemma": "como",
                    "partOfSpeech": "ADVERB",
                    "gender": None,
                    "formDescription": None,
                    "morphology": empty_morphology(),
                    "senses": [sense("In what manner.", "how")],
                    "conjugations": [],
                },
                {
                    "canonicalLemma": "como",
                    "partOfSpeech": "CONJUNCTION",
                    "gender": None,
                    "formDescription": None,
                    "morphology": empty_morphology(),
                    "senses": [sense("In the role of.", "as")],
                    "conjugations": [],
                },
                {
                    "canonicalLemma": "comer",
                    "partOfSpeech": "VERB",
                    "gender": None,
                    "formDescription": "First-person singular present indicative of comer.",
                    "morphology": {
                        "mood": "indicative",
                        "tense": "present",
                        "person": "first",
                        "number": "singular",
                    },
                    "senses": [],
                    "conjugations": [],
                },
            ],
        }
        comer_payload = {
            "inputWord": "comer",
            "analyses": [
                {
                    "canonicalLemma": "comer",
                    "partOfSpeech": "VERB",
                    "gender": None,
                    "formDescription": None,
                    "morphology": empty_morphology(),
                    "senses": [sense("To consume food.", "eat")],
                    "conjugations": complete_conjugations("comer"),
                }
            ],
        }
        dictionary.validate_word_analysis(como_payload, como_spec)
        dictionary.validate_word_analysis(comer_payload, comer_spec)

        dataset = dictionary.assemble_dataset(
            {
                como_spec.custom_id: como_payload,
                comer_spec.custom_id: comer_payload,
            },
            [como_spec, comer_spec],
            [como_spec, comer_spec],
            "test-model",
        )
        lexemes = {
            (item["text"], item["partOfSpeech"]): item
            for item in dataset["lexemes"]
        }

        self.assertEqual(
            set(lexemes),
            {("como", "ADVERB"), ("como", "CONJUNCTION"), ("comer", "VERB")},
        )
        comer_forms = lexemes[("comer", "VERB")]["conjugations"]
        self.assertTrue(
            any(
                item["form"] == "como"
                and item["mood"] == "indicative"
                and item["tense"] == "present"
                and item["person"] == "first"
                and item["number"] == "singular"
                for item in comer_forms
            )
        )

    def test_final_validation_rejects_translation_without_examples(self) -> None:
        dataset = {
            "schemaVersion": 1,
            "source": {
                "sourceId": "test",
                "name": "Test",
                "attribution": "Test data.",
            },
            "lexemes": [
                {
                    "key": "pt-casa-noun",
                    "text": "casa",
                    "language": "PT",
                    "partOfSpeech": "NOUN",
                    "senses": [
                        {
                            "key": "sense-1",
                            "definition": "A dwelling.",
                            "translations": [
                                {"text": "house", "language": "EN", "examples": []}
                            ],
                        }
                    ],
                }
            ],
        }

        with self.assertRaises(dictionary.GenerationError):
            dictionary.validate_final_dataset(dataset)


if __name__ == "__main__":
    unittest.main()
