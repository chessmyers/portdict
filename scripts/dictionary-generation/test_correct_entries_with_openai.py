"""Mocked regression tests; never call the live OpenAI API."""

from __future__ import annotations

import contextlib
import copy
import io
import json
import os
import subprocess
import sys
import tempfile
import threading
import time
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

import correct_entries_with_openai as audit


def entry(key="pt-casa-noun", pos="NOUN", senses=True):
    value = {
        "key": key, "text": "casa", "language": "PT", "partOfSpeech": pos,
        "source": "original", "notes": "retain", "attribution": {"license": "original"},
        "senses": [{
            "key": f"{key}-sense-001", "order": 7, "source": "sense-source",
            "definitionPt": "edifício para morar", "definitionEn": "old English",
            "usageLabels": ["RARE"], "translations": [], "examples": [],
        }] if senses else [],
    }
    if pos == "VERB":
        value.update(conjugations=[{"form": "bebo", "mood": "INDICATIVE"}], isIrregular=False)
    return value


def form(text, kind="INFLECTION", gender=None, number=None):
    return {"form": text, "formKind": kind, "gender": gender, "number": number}


def sense_patch(key):
    return {
        "senseKey": key, "definitionPt": "Edifício destinado à moradia.",
        "definitionEn": "A building intended as a dwelling.", "usageLabels": [],
        "translations": [{"text": "house", "language": "EN", "order": 1, "usageLabels": []}],
        "examples": [{"portuguese": "Esta casa é bonita.", "english": "This house is beautiful."}],
    }


def patch_for(value):
    result = {"senses": [sense_patch(s["key"]) for s in value.get("senses") or []] or [sense_patch(None)], "flags": []}
    if value["partOfSpeech"] == "NOUN" and not value.get("gender"):
        result["gender"] = "FEMININE"
    if value["partOfSpeech"] in {"NOUN", "ADJECTIVE"}:
        result.update(forms=[form("casas", gender="FEMININE", number="PLURAL")], preserveFormIndices=[])
    return result


def flag(field, key=None, reason="uncertain"):
    return {"senseKey": key, "field": field, "reason": reason}


def incomplete_flags(value, fields):
    details = "; ".join(field + (f" ({key})" if key else "") for field, key in fields)
    return [{"entryKey": value["key"], "field": "request",
             "reason": "Incomplete patch; retained valid fields. Missing: " + details}]


class FakeClient:
    def __init__(self, responder):
        self.responder = responder
        self.responses = self
        self.calls = []
        self.closed = False

    def create(self, **kwargs):
        self.calls.append(kwargs)
        result = self.responder(kwargs)
        if isinstance(result, Exception):
            raise result
        if isinstance(result, SimpleNamespace):
            return result
        return SimpleNamespace(
            id="resp_mock", output_text=json.dumps(result, ensure_ascii=False), usage=None,
            output=[], status="completed", incomplete_details=None, error=None,
        )

    def close(self):
        self.closed = True


class PatchTests(unittest.TestCase):
    def test_preserve_entry_and_sense_identity_metadata_and_order(self):
        original = entry()
        original["gender"] = "FEMININE"
        original["forms"] = [{"form": "casas", "source": "form-source", "description": "old"}]
        before = copy.deepcopy(original)
        merged, flags = audit.merge_patch(original, patch_for(original))
        self.assertEqual(original, before)
        self.assertEqual(flags, [])
        for field in ("key", "text", "language", "partOfSpeech", "source", "notes", "attribution", "gender"):
            self.assertEqual(merged[field], original[field])
        self.assertEqual(merged["senses"][0]["key"], original["senses"][0]["key"])
        self.assertEqual(merged["senses"][0]["order"], 7)
        self.assertEqual(merged["senses"][0]["source"], "sense-source")
        self.assertEqual(merged["forms"][0]["source"], "form-source")
        self.assertEqual(merged["forms"][0]["description"], "old")

    def test_regeneration_preserves_existing_sense_array_order(self):
        original = entry()
        original["senses"].append({**original["senses"][0], "key": original["key"] + "-sense-002", "order": 2})
        generated = patch_for(original)
        generated["senses"].reverse()
        merged, _ = audit.merge_patch(original, generated)
        self.assertEqual([s["key"] for s in merged["senses"]], [s["key"] for s in original["senses"]])
        self.assertEqual([s["order"] for s in merged["senses"]], [7, 2])

    def test_verb_conjugations_irregularity_and_forms_are_protected(self):
        original = entry(pos="VERB")
        original["forms"] = [{"form": "historical-alias"}]
        merged, _ = audit.merge_patch(original, patch_for(original))
        for field in ("conjugations", "isIrregular", "forms"):
            self.assertEqual(merged[field], original[field])
        self.assertNotIn("conjugations", json.loads(audit.user_prompt(original)))
        self.assertNotIn("isIrregular", json.loads(audit.user_prompt(original)))
        self.assertEqual(set(audit.response_schema(original)["properties"]), {"senses", "flags"})

    def test_missing_gender_and_empty_senses_generated_locally(self):
        original = entry(senses=False)
        generated = patch_for(original)
        generated["senses"].append(sense_patch(None))
        merged, _ = audit.merge_patch(original, generated)
        self.assertEqual(merged["gender"], "FEMININE")
        self.assertEqual([s["key"] for s in merged["senses"]], [original["key"] + "-sense-001", original["key"] + "-sense-002"])
        self.assertEqual([s["order"] for s in merged["senses"]], [1, 2])
        self.assertNotIn("senseKey", merged["senses"][0])

    def test_uncertain_gender_preserves_null_or_absent(self):
        for existing in (False, True):
            original = entry()
            if existing:
                original["gender"] = None
            generated = patch_for(original)
            generated["gender"] = None
            generated["flags"] = [flag("gender")]
            merged, flags = audit.merge_patch(original, generated)
            self.assertEqual(merged.get("gender"), original.get("gender"))
            self.assertEqual("gender" in merged, "gender" in original)
            self.assertEqual(flags, [{"entryKey": original["key"], "field": "gender", "reason": "uncertain"}])

    def test_flag_existing_gender_does_not_generate_or_change_it(self):
        original = entry()
        original["gender"] = "COMMON"
        generated = patch_for(original)
        generated["flags"] = [flag("gender")]
        self.assertNotIn("gender", generated)
        merged, _ = audit.merge_patch(original, generated)
        self.assertEqual(merged["gender"], "COMMON")

    def test_partial_forms_confident_add_remove_update_and_uncertain_keep(self):
        original = entry()
        original["forms"] = [
            {"form": "casinhas", "source": "old", "number": "PLURAL"},
            {"form": "casas", "number": "SINGULAR", "source": "matched"},
            {"form": "unrelated"},
        ]
        generated = patch_for(original)
        generated["forms"] = [form("casão", "AUGMENTATIVE"), form("casas", number="PLURAL"), form("casinhas", number="SINGULAR")]
        generated["preserveFormIndices"] = [0]
        generated["flags"] = [flag("forms[0]"), flag("forms", reason="Uncertain novel candidate omitted.")]
        merged, _ = audit.merge_patch(original, generated)
        self.assertEqual([f["form"] for f in merged["forms"]], ["casinhas", "casas", "casão"])
        self.assertEqual(merged["forms"][0], original["forms"][0])
        self.assertEqual(merged["forms"][1]["number"], "PLURAL")
        self.assertEqual(merged["forms"][1]["source"], "matched")
        self.assertNotIn("gender", merged["forms"][1])
        self.assertNotIn("number", merged["forms"][2])

    def test_wholly_uncertain_forms_preserve_original_array(self):
        original = entry()
        original["forms"] = [{"form": "mystery", "description": "unresolved"}]
        generated = patch_for(original)
        generated.update(forms=None, flags=[flag("forms")])
        merged, _ = audit.merge_patch(original, generated)
        self.assertEqual(merged["forms"], original["forms"])

    def test_confident_empty_forms_removes_old_forms(self):
        original = entry()
        original["forms"] = [{"form": "unrelated"}]
        generated = patch_for(original)
        generated["forms"] = []
        merged, _ = audit.merge_patch(original, generated)
        self.assertEqual(merged["forms"], [])

    def test_uncertain_definition_preserves_entire_sense(self):
        original = entry()
        generated = patch_for(original)
        generated["senses"][0]["definitionPt"] = None
        generated["flags"] = [flag("definitionPt", original["senses"][0]["key"])]
        merged, flags = audit.merge_patch(original, generated)
        self.assertEqual(merged["senses"], original["senses"])
        self.assertEqual(flags[0]["senseKey"], original["senses"][0]["key"])
        self.assertEqual(merged["gender"], "FEMININE")

    def test_uncertain_translation_preserves_only_that_field(self):
        original = entry()
        generated = patch_for(original)
        generated["senses"][0]["translations"] = None
        generated["flags"] = [flag("translations", original["senses"][0]["key"])]
        merged, _ = audit.merge_patch(original, generated)
        self.assertEqual(merged["senses"][0]["translations"], original["senses"][0]["translations"])
        self.assertEqual(merged["senses"][0]["definitionPt"], generated["senses"][0]["definitionPt"])

    def test_entry_wide_pos_blocks_all_patches(self):
        original = entry()
        generated = patch_for(original)
        generated["flags"] = [flag("partOfSpeech")]
        merged, _ = audit.merge_patch(original, generated)
        self.assertEqual(merged, original)

    def test_sense_specific_pos_blocks_only_affected_sense(self):
        original = entry()
        original["senses"].append({**original["senses"][0], "key": original["key"] + "-sense-002"})
        generated = patch_for(original)
        generated["flags"] = [flag("partOfSpeech", original["senses"][0]["key"])]
        merged, _ = audit.merge_patch(original, generated)
        self.assertEqual(merged["senses"][0], original["senses"][0])
        self.assertEqual(merged["senses"][1]["definitionPt"], generated["senses"][1]["definitionPt"])

    def test_missing_senses_stays_missing_if_generation_uncertain(self):
        original = entry(senses=False)
        del original["senses"]
        generated = patch_for(original)
        generated.update(senses=[], flags=[flag("senses")])
        merged, _ = audit.merge_patch(original, generated)
        self.assertNotIn("senses", merged)

    def test_new_definition_uncertainty_preserves_empty_senses(self):
        original = entry(senses=False)
        generated = patch_for(original)
        generated["flags"] = [flag("definitionPt")]
        merged, flags = audit.merge_patch(original, generated)
        self.assertEqual(merged["senses"], [])
        self.assertEqual(flags[0]["field"], "definitionPt")

    def test_confident_new_senses_survive_flag_for_omitted_uncertain_additions(self):
        original = entry(senses=False)
        generated = patch_for(original)
        generated["flags"] = [flag("senses", reason="An uncertain historical meaning was omitted.")]
        merged, flags = audit.merge_patch(original, generated)
        self.assertEqual(len(merged["senses"]), 1)
        self.assertEqual(flags[0]["field"], "senses")

    def test_children_keep_surviving_order_and_metadata(self):
        original = entry()
        original["senses"][0]["translations"] = [
            {"text": "home", "language": "EN", "order": 1, "source": "first"},
            {"text": "house", "language": "EN", "order": 2, "source": "second"},
        ]
        generated = patch_for(original)
        generated["senses"][0]["translations"].append({"text": "home", "language": "EN", "order": 2, "usageLabels": []})
        generated["senses"][0]["translations"].append({"text": "dwelling", "language": "EN", "order": 3, "usageLabels": []})
        original["senses"][0]["examples"] = [{**generated["senses"][0]["examples"][0], "source": "example-source"}]
        merged, _ = audit.merge_patch(original, generated)
        self.assertEqual([t["text"] for t in merged["senses"][0]["translations"]], ["home", "house", "dwelling"])
        self.assertEqual([t["order"] for t in merged["senses"][0]["translations"]], [1, 2, 3])
        self.assertEqual(merged["senses"][0]["translations"][0]["source"], "first")
        self.assertEqual(merged["senses"][0]["examples"][0]["source"], "example-source")

    def test_nfc_matching_preserves_accents_and_case_distinctions(self):
        original = entry()
        original["forms"] = [{"form": "casa\u0303o", "source": "NFC match"}, {"form": "Casa"}]
        generated = patch_for(original)
        generated["forms"] = [form("casão", "AUGMENTATIVE"), form("casao", "SPELLING_VARIANT"), form("Casa", "SPELLING_VARIANT")]
        merged, _ = audit.merge_patch(original, generated)
        self.assertEqual([f["form"] for f in merged["forms"]], ["casão", "Casa", "casao"])
        self.assertEqual(merged["forms"][0]["source"], "NFC match")

    def test_legacy_translation_without_language_retains_metadata(self):
        original = entry()
        original["senses"][0]["translations"] = [{"text": "house", "order": 1, "context": "dwelling", "source": "original"}]
        audit.validate_inputs([original], Path("1.json"), set())
        merged, _ = audit.merge_patch(original, patch_for(original))
        translation = merged["senses"][0]["translations"][0]
        self.assertEqual(translation["language"], "EN")
        self.assertEqual(translation["context"], "dwelling")
        self.assertEqual(translation["source"], "original")

    def test_invalid_patches_rejected_without_mutating_input(self):
        original = entry()
        cases = []
        generated = patch_for(original)
        for field, value in (("unexpected", 1), ("gender", "NEUTER"), ("preserveFormIndices", [0])):
            bad = copy.deepcopy(generated)
            bad[field] = value
            cases.append(bad)
        bad = copy.deepcopy(generated)
        bad["senses"] = []
        cases.append(bad)
        bad = copy.deepcopy(generated)
        bad["senses"][0]["senseKey"] = "wrong"
        cases.append(bad)
        for field, value in (("order", True), ("order", 2), ("language", "PT"), ("usageLabels", ["SLANG", "SLANG"])):
            bad = copy.deepcopy(generated)
            bad["senses"][0]["translations"][0][field] = value
            cases.append(bad)
        for field, value in (("definitionPt", " "), ("definitionEn", None), ("examples", []), ("usageLabels", ["FIGURATIVE"])):
            bad = copy.deepcopy(generated)
            bad["senses"][0][field] = value
            cases.append(bad)
        for forms in ([form("casas"), form("casas")], [form("casa")]):
            bad = copy.deepcopy(generated)
            bad["forms"] = forms
            cases.append(bad)
        bad = copy.deepcopy(generated)
        bad["flags"] = [flag("unknown-field")]
        cases.append(bad)
        before = copy.deepcopy(original)
        for bad in cases:
            with self.subTest(bad=bad):
                with self.assertRaises(audit.AuditError):
                    audit.merge_patch(original, bad)
                self.assertEqual(original, before)

    def test_new_sense_cannot_have_model_assigned_key_or_uncertain_fields(self):
        original = entry(senses=False)
        for field, value in (("senseKey", "invented-key"), ("definitionPt", None)):
            bad = patch_for(original)
            bad["senses"][0][field] = value
            bad["flags"] = [flag("senses")]
            with self.assertRaises(audit.AuditError):
                audit.merge_patch(original, bad)

    def test_extended_form_metadata_survives_merge_without_expanding_lemma_gender(self):
        original = entry()
        generated = patch_for(original)
        generated["forms"] = [
            form("alunes", gender="NEUTRAL", number="PLURAL"),
            form("braile", kind="SPELLING_VARIANT", gender="COMMON", number="BOTH"),
            form("Benta", kind="NAME_VARIANT", gender="FEMININE", number="SINGULAR"),
            form("variant", kind="SPELLING_VARIANT", gender="NOT_APPLICABLE", number="NOT_APPLICABLE"),
        ]
        merged, flags = audit.merge_patch(original, generated)
        self.assertEqual(flags, [])
        self.assertEqual(merged["forms"], generated["forms"])
        for value in ("NEUTRAL", "NOT_APPLICABLE"):
            with self.subTest(lemma_gender=value):
                generated["gender"] = value
                with self.assertRaises(audit.AuditError):
                    audit.merge_patch(original, generated)

    def test_schema_requires_one_example_and_existing_sense_count(self):
        original = entry()
        schema = audit.response_schema(original)
        self.assertEqual(schema["properties"]["senses"]["minItems"], 1)
        self.assertEqual(schema["properties"]["senses"]["maxItems"], 1)
        complete = schema["properties"]["senses"]["items"]["anyOf"][0]
        example_schema = complete["properties"]["examples"]
        self.assertEqual((example_schema["minItems"], example_schema["maxItems"]), (1, 1))
        self.assertEqual(complete["properties"]["senseKey"]["enum"], [original["senses"][0]["key"]])

    def test_api_schema_rejects_populated_definition_with_null_examples(self):
        original = entry()
        generated = patch_for(original)
        generated["senses"][0]["examples"] = None
        with self.assertRaises(audit.AuditError):
            audit.validate_schema(generated, audit.response_schema(original))
        generated["senses"][0].update(dict.fromkeys(audit.SENSE_FIELDS))
        generated["flags"] = [flag("senses", original["senses"][0]["key"])]
        audit.validate_schema(generated, audit.response_schema(original))

    def test_schema_fingerprint_stable_across_python_hash_seeds(self):
        script = ("import correct_entries_with_openai as a; "
                  "entry={'partOfSpeech':'VERB','senses':[{'key':'pt-test-sense-001'}]}; "
                  "print(a.digest(a.compact(a.response_schema(entry)).encode('utf-8')))")
        hashes = [subprocess.check_output([sys.executable, "-c", script], cwd=Path(audit.__file__).parent,
                                         env=dict(os.environ, PYTHONHASHSEED=str(seed))) for seed in (1, 2)]
        self.assertEqual(hashes[0], hashes[1])

    def test_available_patch_keeps_definitions_when_examples_missing(self):
        original = entry()
        generated = patch_for(original)
        generated["senses"][0]["examples"] = []
        merged, flags = audit.merge_available_patch(original, generated)
        self.assertEqual(merged["senses"][0]["definitionEn"], generated["senses"][0]["definitionEn"])
        self.assertEqual(merged["senses"][0]["examples"], [])
        self.assertTrue(any(f["field"] == "request" for f in flags))
        self.assertEqual(generated["senses"][0]["examples"], [])

    def test_available_patch_preserves_omitted_sense_and_original_pos_flag(self):
        original = entry()
        generated = patch_for(original)
        generated.update(senses=[], forms=None, flags=[flag("partOfSpeech")])
        merged, flags = audit.merge_available_patch(original, generated)
        self.assertEqual(merged, original)
        self.assertEqual([f["field"] for f in flags], ["partOfSpeech"])
        generated = patch_for(original)
        generated["senses"] = []
        merged, flags = audit.merge_available_patch(original, generated)
        self.assertEqual(merged["senses"], original["senses"])
        self.assertTrue(any(f["field"] == "request" for f in flags))

    def test_available_patch_removes_redundant_lemma_form(self):
        original = entry()
        generated = patch_for(original)
        generated["forms"].insert(0, form(original["text"]))
        merged, flags = audit.merge_available_patch(original, generated)
        self.assertEqual([f["form"] for f in merged["forms"]], ["casas"])
        self.assertEqual(flags, [])

    def test_available_patch_normalizes_scoped_entry_flags_and_preserves_values(self):
        for field in ("gender", "forms"):
            with self.subTest(field=field):
                original = entry()
                original.update(gender="COMMON", forms=[{"form": "casinha", "source": "old"}])
                generated = patch_for(original)
                key = original["senses"][0]["key"]
                generated["flags"] = [flag(field, key)]
                before = copy.deepcopy(generated)
                merged, flags = audit.merge_available_patch(original, generated)
                self.assertEqual(merged[field], original[field])
                self.assertEqual(merged["senses"][0]["definitionEn"], generated["senses"][0]["definitionEn"])
                self.assertEqual(flags, [{
                    "entryKey": original["key"], "field": field,
                    "reason": f"Regarding sense {key}: uncertain",
                }])
                self.assertEqual(generated, before)

    def test_scoped_gender_flag_preserves_missing_gender(self):
        original = entry()
        generated = patch_for(original)
        generated["gender"] = None
        generated["flags"] = [flag("gender", original["senses"][0]["key"])]
        merged, flags = audit.merge_available_patch(original, generated)
        self.assertNotIn("gender", merged)
        self.assertEqual([f["field"] for f in flags], ["gender"])

    def test_scoped_entry_flags_with_unknown_sense_still_fail(self):
        for field in ("gender", "forms"):
            with self.subTest(field=field):
                original = entry()
                generated = patch_for(original)
                generated["flags"] = [flag(field, "unknown-sense")]
                with self.assertRaisesRegex(audit.AuditError, "unknown sense"):
                    audit.merge_available_patch(original, generated)


class FieldRepairTests(unittest.TestCase):
    def setUp(self):
        self.original = entry()
        self.key = self.original["senses"][0]["key"]

    def record(self, fields, review=None):
        flags = incomplete_flags(self.original, fields) + (review or [])
        return audit.repair_request_record(
            SimpleNamespace(number=1, entries=[self.original]), 0, audit.Settings(), flags
        )

    def test_translation_only_repair_accepts_unchanged_proper_name(self):
        self.original["text"] = "Ariana"
        record = self.record([("translations", self.key)])
        self.assertEqual(record["repair_kind"], "fields")
        self.assertEqual(record["repair_targets"], [{"field": "translations", "senseKey": self.key}])
        self.assertIn("original spelling", record["system"])
        value = [{"text": "Ariana", "language": "EN", "order": 1, "usageLabels": []}]
        result, flags = audit.merge_field_patch(self.original, {"repairs": [
            {"field": "translations", "senseKey": self.key, "value": value}
        ]}, record)
        expected = copy.deepcopy(self.original)
        expected["senses"][0]["translations"] = value
        self.assertEqual(result, expected)
        self.assertEqual(flags, [])
        self.assertEqual(self.original["senses"][0]["translations"], [])

    def test_multiple_missing_fields_accept_empty_forms_and_labels(self):
        self.original["senses"][0]["usageLabels"] = None
        record = self.record([("gender", None), ("forms", None), ("usageLabels", self.key)])
        result, flags = audit.merge_field_patch(self.original, {"repairs": [
            {"field": "gender", "senseKey": None, "value": "FEMININE"},
            {"field": "forms", "senseKey": None, "value": []},
            {"field": "usageLabels", "senseKey": self.key, "value": []},
        ]}, record)
        expected = copy.deepcopy(self.original)
        expected.update(gender="FEMININE", forms=[])
        expected["senses"][0]["usageLabels"] = []
        self.assertEqual(result, expected)
        self.assertEqual(flags, [])

    def test_explicit_uncertainty_preserves_values(self):
        record = self.record([("translations", self.key)])
        result, flags = audit.merge_field_patch(self.original, {"repairs": [
            {"field": "translations", "senseKey": self.key, "reason": "Meaning is unresolved."}
        ]}, record)
        self.assertEqual(result, self.original)
        self.assertEqual(flags, [{"entryKey": self.original["key"], "senseKey": self.key,
                                  "field": "translations", "reason": "Meaning is unresolved."}])

    def test_meaning_and_pos_concerns_prevent_grammar_guesses(self):
        for field in ("forms", "gender"):
            with self.subTest(field=field):
                concern = {"entryKey": self.original["key"], "senseKey": self.key,
                           "field": "partOfSpeech", "reason": "POS is unresolved."}
                record = self.record([(field, None)], [concern])
                value = [] if field == "forms" else "FEMININE"
                with self.assertRaises(audit.AuditError):
                    audit.merge_field_patch(self.original, {"repairs": [
                        {"field": field, "senseKey": None, "value": value}
                    ]}, record)
                result, flags = audit.merge_field_patch(self.original, {"repairs": [
                    {"field": field, "senseKey": None, "reason": "Resolve the POS first."}
                ]}, record)
                self.assertEqual(result, self.original)
                self.assertEqual(flags[0]["field"], field)

    def test_field_repair_rejects_missing_null_duplicate_and_unrequested_rows(self):
        record = self.record([("translations", self.key), ("gender", None)])
        row = {"field": "translations", "senseKey": self.key, "reason": "Uncertain."}
        for rows in ([], [row, row], [row, {"field": "gender", "senseKey": None, "value": None}],
                     [row, {"field": "gender", "senseKey": "unknown", "reason": "Unknown."}],
                     [row, {"field": "forms", "senseKey": None, "value": []}]):
            with self.subTest(rows=rows), self.assertRaises(audit.AuditError):
                audit.merge_field_patch(self.original, {"repairs": rows}, record)

    def test_field_repair_validates_translation_order_and_uniqueness(self):
        record = self.record([("translations", self.key)])
        good = {"text": "house", "language": "EN", "order": 1, "usageLabels": []}
        for value in ([], [{**good, "order": 2}], [good, {**good, "order": 2}],
                      [{**good, "usageLabels": ["RARE", "RARE"]}]):
            with self.subTest(value=value), self.assertRaises(audit.AuditError):
                audit.merge_field_patch(self.original, {"repairs": [
                    {"field": "translations", "senseKey": self.key, "value": value}
                ]}, record)

    def test_field_repair_rejects_duplicate_forms_lemma_and_labels(self):
        for value in ([form("casas"), form("casas")], [form("casa")]):
            with self.subTest(value=value), self.assertRaises(audit.AuditError):
                audit.merge_field_patch(self.original, {"repairs": [
                    {"field": "forms", "senseKey": None, "value": value}
                ]}, self.record([("forms", None)]))
        self.original["senses"][0]["usageLabels"] = None
        with self.assertRaises(audit.AuditError):
            audit.merge_field_patch(self.original, {"repairs": [
                {"field": "usageLabels", "senseKey": self.key, "value": ["RARE", "RARE"]}
            ]}, self.record([("usageLabels", self.key)]))

    def test_existing_values_cannot_be_overwritten(self):
        record = self.record([("gender", None)])
        self.original["gender"] = "COMMON"
        with self.assertRaisesRegex(audit.AuditError, "existing value"):
            audit.merge_field_patch(self.original, {"repairs": [
                {"field": "gender", "senseKey": None, "value": "FEMININE"}
            ]}, record)

    def test_definitions_and_examples_can_be_repaired_together(self):
        self.original["senses"][0].update(definitionPt=None, definitionEn=None)
        fields = [(field, self.key) for field in ("definitionPt", "definitionEn", "examples")]
        record = self.record(fields)
        values = {"definitionPt": "Uma moradia.", "definitionEn": "A dwelling.",
                  "examples": [{"portuguese": "Esta casa é grande.", "english": "This house is large."}]}
        result, flags = audit.merge_field_patch(self.original, {"repairs": [
            {"field": field, "senseKey": self.key, "value": value}
            for field, value in values.items()
        ]}, record)
        expected = copy.deepcopy(self.original)
        expected["senses"][0].update(values)
        self.assertEqual(result, expected)
        self.assertEqual(flags, [])

    def test_uncertain_example_target_does_not_fall_back_to_full_audit(self):
        concern = {"entryKey": self.original["key"], "senseKey": self.key,
                   "field": "definitionPt", "reason": "Meaning is unresolved."}
        record = self.record([("examples", self.key)], [concern])
        self.assertEqual(record["repair_kind"], "fields")
        result, flags = audit.merge_field_patch(self.original, {"repairs": [
            {"field": "examples", "senseKey": self.key, "reason": "Resolve the meaning first."}
        ]}, record)
        self.assertEqual(result, self.original)
        self.assertEqual(flags[0]["field"], "examples")


class RuntimeTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.input_dir = Path(self.temp.name) / "PRE"
        self.output_dir = Path(self.temp.name) / "POST"
        self.input_dir.mkdir()
        self.settings = audit.Settings()
        self.console = io.StringIO()
        self.output_capture = contextlib.redirect_stdout(self.console)
        self.output_capture.__enter__()
        self.addCleanup(self.output_capture.__exit__, None, None, None)

    def write_input(self, number=1, values=None):
        values = values if values is not None else [entry()]
        path = self.input_dir / f"{number}.json"
        path.write_text(json.dumps(values, ensure_ascii=False), encoding="utf-8")
        return path

    def jobs(self, numbers=None, settings=None):
        return audit.prepare_jobs(numbers or [1], self.input_dir, self.output_dir, settings or self.settings)

    def run_mock(self, jobs, responder=None, settings=None):
        clients = []
        def default_response(request):
            value = json.loads(request["input"][1]["content"])
            if set(request["text"]["format"]["schema"]["properties"]) == {"examples"}:
                return {"examples": [{"senseKey": s["key"], **sense_patch(s["key"])["examples"][0]} for s in value["senses"]]}
            return patch_for(value)
        def factory(key, config):
            client = FakeClient(responder or default_response)
            clients.append(client)
            return client
        results = audit.run_jobs(jobs, settings or self.settings, "fake-key", factory)
        return results, clients

    def read_output(self, number=1, suffix=""):
        return json.loads((self.output_dir / f"{number}{suffix}.json").read_bytes())

    def test_selectors(self):
        self.assertEqual(audit.parse_selector("4"), [4])
        self.assertEqual(audit.parse_selector("10-12"), [10, 11, 12])
        for value in ("0", "01", "-1", "2-1", "1-0", "1.json", "1,2", "a", "1-2-3"):
            with self.subTest(value=value), self.assertRaises(audit.AuditError):
                audit.parse_selector(value)

    def test_input_validation_preflights_all_files_without_outputs(self):
        self.write_input()
        self.write_input(2, [entry()])
        with self.assertRaises(audit.AuditError):
            self.jobs([1, 2])
        self.assertFalse(self.output_dir.exists())
        self.write_input(2, [entry(key="pt-other-noun")])
        with self.assertRaises(audit.AuditError):
            self.jobs([1, 2, 3])
        self.assertFalse(self.output_dir.exists())
        invalid_values = ({"lexemes": []}, [42], [{**entry(), "language": "EN"}], [{**entry(), "forms": ["casas"]}])
        for values in invalid_values:
            self.write_input(values=values)
            with self.assertRaises(audit.AuditError):
                self.jobs()

    def test_one_call_per_entry_outputs_journal_request_shape_and_utf8(self):
        source = self.write_input(values=[entry(), entry(key="pt-beber-verb", pos="VERB")])
        original_bytes = source.read_bytes()
        results, clients = self.run_mock(self.jobs())
        self.assertEqual(len(clients[0].calls), 2)
        self.assertTrue(clients[0].closed)
        self.assertEqual(results[0]["new_calls"], 2)
        self.assertEqual(results[0]["operational_failures"], 0)
        self.assertEqual(self.read_output(suffix="-flagged"), [])
        for request in clients[0].calls:
            self.assertEqual(request["model"], "gpt-6-luna")
            self.assertTrue(request["text"]["format"]["strict"])
            self.assertFalse(request["store"])
            self.assertEqual([i["role"] for i in request["input"]], ["system", "user"])
        for suffix in ("", "-flagged"):
            data = (self.output_dir / f"1{suffix}.json").read_bytes()
            self.assertFalse(data.startswith(b"\xef\xbb\xbf"))
            self.assertTrue(data.endswith(b"\n"))
            self.assertNotIn(b"\r\n", data)
        self.assertEqual(source.read_bytes(), original_bytes)
        records = [json.loads(line) for line in (self.output_dir / "1-calls.jsonl").read_bytes().splitlines()]
        self.assertEqual([r["type"] for r in records], ["header", "request", "result", "request", "result"])
        events = [json.loads(line) for line in self.console.getvalue().splitlines()]
        self.assertIn("system", events[0])
        self.assertIn("user", events[0])
        self.assertIn("patch", events[1])

    def test_sdk_retries_disabled(self):
        with patch("openai.OpenAI") as constructor:
            audit.openai_client("fake", self.settings)
        constructor.assert_called_once_with(api_key="fake", max_retries=0, timeout=180)

    def test_real_sdk_request_and_rate_limit_use_mock_transport_without_retries(self):
        import httpx
        from openai import OpenAI
        values = [entry(), entry(key="pt-other-noun")]
        self.write_input(values=values)
        requests = []
        def respond(request):
            body = json.loads(request.content)
            requests.append(body)
            self.assertEqual(str(request.url), "https://api.openai.com/v1/responses")
            self.assertTrue(body["text"]["format"]["strict"])
            if len(requests) == 1:
                return httpx.Response(429, json={"error": {"message": "rate limited", "type": "rate_limit_error"}})
            value = json.loads(body["input"][1]["content"])
            return httpx.Response(200, json={
                "id": "resp_mock", "object": "response", "created_at": 0,
                "model": audit.MODEL, "status": "completed", "error": None,
                "incomplete_details": None,
                "output": [{"id": "msg_mock", "type": "message", "role": "assistant", "status": "completed",
                            "content": [{"type": "output_text", "text": json.dumps(patch_for(value)), "annotations": []}]}],
                "usage": {"input_tokens": 10, "output_tokens": 10, "total_tokens": 20,
                          "input_tokens_details": {"cached_tokens": 0}, "output_tokens_details": {"reasoning_tokens": 0}},
            })
        def factory(key, settings):
            return OpenAI(api_key=key, max_retries=0, timeout=settings.timeout,
                          http_client=httpx.Client(transport=httpx.MockTransport(respond)))
        results = audit.run_jobs(self.jobs(), self.settings, "fake", factory)
        self.assertEqual(len(requests), 2)
        self.assertEqual(results[0]["operational_failures"], 1)
        self.assertEqual(self.read_output()[0], values[0])
        self.assertEqual(self.read_output()[1]["gender"], "FEMININE")
        records = [json.loads(line) for line in (self.output_dir / "1-calls.jsonl").read_bytes().splitlines()]
        self.assertEqual(records[-1]["usage"]["total_tokens"], 20)

    def test_failures_preserve_entries_and_continue_without_retries(self):
        values = [entry(key=f"pt-word{i}-noun") for i in range(4)]
        self.write_input(values=values)
        responses = iter([
            RuntimeError("429 fake-key"),
            SimpleNamespace(id="bad", output_text="{", usage=None, output=[], status="completed", incomplete_details=None, error=None),
            {"bad": "patch"}, patch_for(values[-1]),
        ])
        results, clients = self.run_mock(self.jobs(), lambda req: next(responses))
        self.assertEqual(len(clients[0].calls), 4)
        self.assertEqual(results[0]["operational_failures"], 3)
        merged = self.read_output()
        self.assertEqual(merged[:3], values[:3])
        self.assertEqual(merged[3]["gender"], "FEMININE")
        self.assertEqual(len(self.read_output(suffix="-flagged")), 3)
        self.assertNotIn("fake-key", self.console.getvalue())
        self.assertNotIn("fake-key", (self.output_dir / "1-calls.jsonl").read_text(encoding="utf-8"))

    def test_refusal_and_truncation_are_flagged(self):
        values = [entry(key=f"pt-word{i}-noun") for i in range(2)]
        self.write_input(values=values)
        responses = iter([
            SimpleNamespace(id="refusal", output_text="", usage=None, status="completed", incomplete_details=None, error=None,
                            output=[SimpleNamespace(content=[SimpleNamespace(type="refusal", refusal="cannot complete")])]),
            SimpleNamespace(id="truncated", output_text="{", usage=None, output=[], status="incomplete", incomplete_details="max_output_tokens", error=None),
        ])
        results, clients = self.run_mock(self.jobs(), lambda req: next(responses))
        self.assertEqual(results[0]["operational_failures"], 2)
        self.assertEqual(len(clients[0].calls), 2)
        self.assertEqual(self.read_output(), values)
        self.assertIn("refusal", self.read_output(suffix="-flagged")[0]["reason"])
        self.assertIn("incomplete", self.read_output(suffix="-flagged")[1]["reason"])

    def test_resume_replays_results_without_calls_and_restores_outputs(self):
        self.write_input()
        self.run_mock(self.jobs())
        expected = self.read_output()
        (self.output_dir / "1.json").write_text("[]", encoding="utf-8")
        results, clients = self.run_mock(self.jobs())
        self.assertEqual(clients, [])
        self.assertEqual(results[0]["new_calls"], 0)
        self.assertEqual(results[0]["replayed"], 1)
        self.assertEqual(self.read_output(), expected)

    def test_interrupted_request_is_never_repeated_and_remaining_entries_run(self):
        values = [entry(), entry(key="pt-other-noun")]
        self.write_input(values=values)
        job = self.jobs()[0]
        self.output_dir.mkdir()
        with job.journal_path.open("wb") as journal:
            audit.append_record(journal, job.header)
            audit.append_record(journal, audit.request_record(job, 0, self.settings))
        results, clients = self.run_mock(self.jobs())
        self.assertEqual(len(clients[0].calls), 1)
        self.assertEqual(self.read_output()[0], values[0])
        self.assertEqual(self.read_output()[1]["gender"], "FEMININE")
        self.assertEqual(results[0]["operational_failures"], 1)
        self.assertIn("Interrupted attempt", self.read_output(suffix="-flagged")[0]["reason"])
        self.assertEqual(self.run_mock(self.jobs())[1], [])

    def test_torn_result_tail_recovers_as_interrupted_attempt(self):
        self.write_input()
        job = self.jobs()[0]
        self.output_dir.mkdir()
        with job.journal_path.open("wb") as journal:
            audit.append_record(journal, job.header)
            audit.append_record(journal, audit.request_record(job, 0, self.settings))
            journal.write(b'{"type":"result"')
        jobs = self.jobs()
        self.assertIsNotNone(jobs[0].torn_offset)
        results, clients = self.run_mock(jobs)
        self.assertEqual(clients, [])
        self.assertEqual(results[0]["operational_failures"], 1)
        self.assertEqual(self.run_mock(self.jobs())[1], [])

    def test_torn_unsent_request_tail_allows_one_fresh_attempt(self):
        self.write_input()
        job = self.jobs()[0]
        self.output_dir.mkdir()
        with job.journal_path.open("wb") as journal:
            audit.append_record(journal, job.header)
            journal.write(b'{"type":"request"')
        results, clients = self.run_mock(self.jobs())
        self.assertEqual(len(clients[0].calls), 1)
        self.assertEqual(results[0]["operational_failures"], 0)

    def test_journal_mismatches_reject_without_mutation(self):
        source = self.write_input()
        self.run_mock(self.jobs())
        journal_before = (self.output_dir / "1-calls.jsonl").read_bytes()
        source.write_bytes(source.read_bytes() + b"\n")
        with self.assertRaises(audit.AuditError):
            self.jobs()
        self.assertEqual((self.output_dir / "1-calls.jsonl").read_bytes(), journal_before)

    def test_os_lock_prevents_overlapping_writers_and_releases(self):
        self.output_dir.mkdir()
        path = self.output_dir / ".1-calls.lock"
        with audit.file_lock(path):
            with self.assertRaises(audit.AuditError):
                with audit.file_lock(path):
                    self.fail("overlapping writer acquired lock")
        with audit.file_lock(path):
            self.assertTrue(path.exists())

    def test_incompatible_model_prompt_schema_and_corrupt_middle_journals_reject(self):
        self.write_input()
        self.run_mock(self.jobs())
        path = self.output_dir / "1-calls.jsonl"
        original = path.read_bytes()
        for field in ("model", "prompt_hash", "schema_hash", "version"):
            lines = original.splitlines()
            header = json.loads(lines[0])
            header[field] = "incompatible"
            lines[0] = audit.compact(header).encode("utf-8")
            path.write_bytes(b"\n".join(lines) + b"\n")
            with self.subTest(field=field), self.assertRaises(audit.AuditError):
                self.jobs()
        path.write_bytes(original.splitlines()[0] + b"\nnot json\n")
        with self.assertRaises(audit.AuditError):
            self.jobs()

    def test_output_without_journal_requires_overwrite(self):
        self.write_input()
        self.output_dir.mkdir()
        (self.output_dir / "1.json").write_text("[]", encoding="utf-8")
        with self.assertRaises(audit.AuditError):
            self.jobs()
        settings = audit.Settings(overwrite=True)
        results, clients = self.run_mock(self.jobs(settings=settings), settings=settings)
        self.assertEqual(len(clients[0].calls), 1)
        self.assertEqual(results[0]["replayed"], 0)

    def test_explicit_overwrite_makes_fresh_calls_and_replaces_journal(self):
        self.write_input()
        self.run_mock(self.jobs())
        settings = audit.Settings(overwrite=True)
        results, clients = self.run_mock(self.jobs(settings=settings), settings=settings)
        self.assertEqual(len(clients[0].calls), 1)
        self.assertEqual(results[0]["replayed"], 0)
        self.assertEqual(len((self.output_dir / "1-calls.jsonl").read_bytes().splitlines()), 3)

    def test_concurrency_is_bounded_files_parallel_and_entries_sequential(self):
        for number in range(1, 5):
            self.write_input(number, [entry(key=f"pt-file{number}-word{i}-noun") for i in range(3)])
        lock = threading.Lock()
        active = 0
        maximum = 0
        orders = {}
        def respond(request):
            nonlocal active, maximum
            value = json.loads(request["input"][1]["content"])
            file_name = value["key"].split("-")[1]
            with lock:
                active += 1
                maximum = max(maximum, active)
                orders.setdefault(file_name, []).append(value["key"])
            time.sleep(0.025)
            with lock:
                active -= 1
            return patch_for(value)
        settings = audit.Settings(workers=2)
        results, clients = self.run_mock(self.jobs([1, 2, 3, 4], settings), respond, settings)
        self.assertEqual(maximum, 2)
        self.assertEqual(len(clients), 4)
        self.assertEqual(sum(r["new_calls"] for r in results), 12)
        for number in range(1, 5):
            self.assertEqual(orders[f"file{number}"], [f"pt-file{number}-word{i}-noun" for i in range(3)])

    def test_disk_publication_failure_does_not_trigger_repeat_call_on_resume(self):
        self.write_input()
        real_atomic = audit.atomic_json
        count = 0
        def fail_after_result(path, value):
            nonlocal count
            count += 1
            if count == 3:
                raise OSError("simulated interrupted publication")
            real_atomic(path, value)
        with patch.object(audit, "atomic_json", side_effect=fail_after_result):
            results, clients = self.run_mock(self.jobs())
        self.assertEqual(len(clients[0].calls), 1)
        self.assertEqual(results[0]["type"], "file_error")
        self.assertEqual(results[0]["new_calls"], 1)
        results, clients = self.run_mock(self.jobs())
        self.assertEqual(clients, [])
        self.assertEqual(results[0]["operational_failures"], 0)
        self.assertEqual(self.read_output()[0]["gender"], "FEMININE")

    def test_input_changed_mid_run_stops_file_and_preserves_source_changes(self):
        source = self.write_input()
        changed = source.read_bytes() + b"\n"
        def respond(request):
            source.write_bytes(changed)
            return patch_for(json.loads(request["input"][1]["content"]))
        results, clients = self.run_mock(self.jobs(), respond)
        self.assertEqual(len(clients[0].calls), 1)
        self.assertEqual(results[0]["type"], "file_error")
        self.assertEqual(source.read_bytes(), changed)

    def test_cli_dry_run_requires_no_key_client_or_outputs(self):
        self.write_input()
        with patch.object(audit, "INPUT_DIR", self.input_dir), patch.object(audit, "OUTPUT_DIR", self.output_dir), \
                patch.dict("os.environ", {"OPENAI_API_KEY": ""}), patch.object(audit, "openai_client") as factory:
            self.assertEqual(audit.main(["1", "--dry-run"]), 0)
        factory.assert_not_called()
        self.assertFalse(self.output_dir.exists())
        self.assertEqual(json.loads(self.console.getvalue())["type"], "dry_run")

    def test_cli_placeholder_fails_before_output_creation(self):
        self.write_input()
        with patch.object(audit, "INPUT_DIR", self.input_dir), patch.object(audit, "OUTPUT_DIR", self.output_dir), \
                patch.dict("os.environ", {"OPENAI_API_KEY": audit.API_KEY_PLACEHOLDER}), contextlib.redirect_stderr(io.StringIO()):
            self.assertEqual(audit.main(["1"]), 1)
        self.assertFalse(self.output_dir.exists())

    def test_cli_completed_resume_needs_no_api_key_and_reports_failure_status(self):
        self.write_input()
        self.run_mock(self.jobs(), lambda request: RuntimeError("network failed"))
        with patch.object(audit, "INPUT_DIR", self.input_dir), patch.object(audit, "OUTPUT_DIR", self.output_dir), \
                patch.dict("os.environ", {"OPENAI_API_KEY": ""}):
            self.assertEqual(audit.main(["1"]), 1)

    def test_repair_only_retries_request_errors_and_keeps_manual_edits(self):
        values = [entry(), entry(key="pt-failed-noun"), entry(key="pt-review-noun")]
        self.write_input(values=values)
        outputs = copy.deepcopy(values)
        outputs[0]["notes"] = "successful untouched entry"
        outputs[1]["senses"][0]["definitionPt"] = "Manual definition."
        self.output_dir.mkdir()
        audit.atomic_json(self.output_dir / "1.json", outputs)
        review_flag = {"entryKey": values[2]["key"], "field": "gender", "reason": "review"}
        audit.atomic_json(self.output_dir / "1-flagged.json", [
            {"entryKey": values[1]["key"], "field": "request", "reason": "failed"}, review_flag,
        ])
        settings = audit.Settings(repair=True)
        results, clients = self.run_mock(self.jobs(settings=settings), settings=settings)
        self.assertEqual(len(clients[0].calls), 1)
        merged = self.read_output()
        self.assertEqual(merged[0], outputs[0])
        self.assertEqual(merged[2], outputs[2])
        self.assertEqual(merged[1]["senses"][0]["definitionPt"], "Manual definition.")
        self.assertTrue(merged[1]["senses"][0]["examples"])
        self.assertEqual(self.read_output(suffix="-flagged"), [review_flag])
        self.assertEqual(results[0]["operational_failures"], 0)
        self.assertTrue((self.output_dir / "1-repair-calls.jsonl").exists())

    def test_repair_recovers_saved_valid_json_without_api_calls(self):
        original = entry()
        self.write_input(values=[original])
        job = self.jobs()[0]
        generated = patch_for(original)
        generated["forms"].insert(0, form(original["text"]))
        self.output_dir.mkdir()
        audit.atomic_json(job.output_path, [original])
        audit.atomic_json(job.flagged_path, [{"entryKey": original["key"], "field": "request", "reason": "lemma form"}])
        with job.journal_path.open("wb") as journal:
            audit.append_record(journal, {**job.header, "version": 1})
            audit.append_record(journal, audit.request_record(job, 0, self.settings))
            audit.append_record(journal, audit.failure_outcome(job, 0, "lemma form", patch=generated))
        settings = audit.Settings(repair=True)
        results, clients = self.run_mock(self.jobs(settings=settings), settings=settings)
        self.assertEqual(clients, [])
        self.assertEqual(results[0]["operational_failures"], 0)
        self.assertTrue(self.read_output()[0]["senses"][0]["examples"])
        self.assertEqual(self.read_output(suffix="-flagged"), [])

    def test_repair_recovers_scoped_entry_flag_without_api_calls(self):
        original = entry()
        original["gender"] = "COMMON"
        self.write_input(values=[original])
        job = self.jobs()[0]
        generated = patch_for(original)
        key = original["senses"][0]["key"]
        generated["flags"] = [flag("gender", key)]
        error = "invalid patch: entry-level flag has a senseKey"
        self.output_dir.mkdir()
        audit.atomic_json(job.output_path, [original])
        audit.atomic_json(job.flagged_path, [{"entryKey": original["key"], "field": "request", "reason": error}])
        with job.journal_path.open("wb") as journal:
            audit.append_record(journal, {**job.header, "version": 3})
            audit.append_record(journal, audit.request_record(job, 0, self.settings))
            audit.append_record(journal, audit.failure_outcome(job, 0, error, patch=generated))
        journal_bytes = job.journal_path.read_bytes()
        settings = audit.Settings(repair=True)
        results, clients = self.run_mock(self.jobs(settings=settings), settings=settings)
        self.assertEqual(clients, [])
        self.assertEqual(results[0]["operational_failures"], 0)
        self.assertEqual(self.read_output()[0]["gender"], "COMMON")
        self.assertTrue(self.read_output()[0]["senses"][0]["examples"])
        self.assertEqual(self.read_output(suffix="-flagged"), [{
            "entryKey": original["key"], "field": "gender",
            "reason": f"Regarding sense {key}: uncertain",
        }])
        output_bytes = job.output_path.read_bytes()
        _, clients = self.run_mock(self.jobs(settings=settings), settings=settings)
        self.assertEqual(clients, [])
        self.assertEqual(job.output_path.read_bytes(), output_bytes)
        self.assertEqual(job.journal_path.read_bytes(), journal_bytes)
        self.assertFalse((self.output_dir / "1-repair-calls.jsonl").exists())

    def test_repair_uses_saved_definitions_as_context_for_missing_examples(self):
        original = entry()
        self.write_input(values=[original])
        job = self.jobs()[0]
        generated = patch_for(original)
        generated["senses"][0]["examples"] = []
        self.output_dir.mkdir()
        audit.atomic_json(job.output_path, [original])
        audit.atomic_json(job.flagged_path, [{"entryKey": original["key"], "field": "request", "reason": "missing example"}])
        with job.journal_path.open("wb") as journal:
            audit.append_record(journal, job.header)
            audit.append_record(journal, audit.request_record(job, 0, self.settings))
            audit.append_record(journal, audit.failure_outcome(job, 0, "missing example", patch=generated))
        settings = audit.Settings(repair=True)
        results, clients = self.run_mock(self.jobs(settings=settings), settings=settings)
        context = json.loads(clients[0].calls[0]["input"][1]["content"])
        self.assertEqual(context["senses"][0]["definitionEn"], generated["senses"][0]["definitionEn"])
        self.assertEqual(results[0]["operational_failures"], 0)
        self.assertTrue(self.read_output()[0]["senses"][0]["examples"])

    def test_repair_dry_run_has_no_writes_or_calls(self):
        self.write_input()
        self.run_mock(self.jobs(), lambda request: RuntimeError("failed"))
        before = {p.name: p.read_bytes() for p in self.output_dir.iterdir()}
        with patch.object(audit, "INPUT_DIR", self.input_dir), patch.object(audit, "OUTPUT_DIR", self.output_dir), \
                patch.dict("os.environ", {"OPENAI_API_KEY": ""}):
            self.assertEqual(audit.main(["1", "--repair", "--dry-run"]), 0)
        self.assertEqual(before, {p.name: p.read_bytes() for p in self.output_dir.iterdir()})

    def test_normal_partial_outcome_reports_failure_and_resumes_without_call(self):
        self.write_input()
        def respond(request):
            generated = patch_for(json.loads(request["input"][1]["content"]))
            generated["senses"][0]["examples"] = []
            return generated
        results, clients = self.run_mock(self.jobs(), respond)
        self.assertEqual(results[0]["operational_failures"], 1)
        self.assertNotEqual(self.read_output()[0]["senses"][0]["definitionEn"], "old English")
        results, clients = self.run_mock(self.jobs())
        self.assertEqual(clients, [])
        self.assertEqual(results[0]["operational_failures"], 1)

    def test_repair_recovers_result_after_publication_failure(self):
        self.write_input()
        self.run_mock(self.jobs(), lambda request: RuntimeError("failed"))
        real_atomic = audit.atomic_json
        count = 0
        def fail_after_result(path, value):
            nonlocal count
            count += 1
            if count == 3:
                raise OSError("simulated publication failure")
            real_atomic(path, value)
        settings = audit.Settings(repair=True)
        with patch.object(audit, "atomic_json", side_effect=fail_after_result):
            results, clients = self.run_mock(self.jobs(settings=settings), settings=settings)
        self.assertEqual(len(clients[0].calls), 1)
        self.assertEqual(results[0]["type"], "file_error")
        results, clients = self.run_mock(self.jobs(settings=settings), settings=settings)
        self.assertEqual(clients, [])
        self.assertEqual(results[0]["operational_failures"], 0)
        self.assertTrue(self.read_output()[0]["senses"][0]["examples"])

    def test_example_only_repair_requires_sentence_or_explicit_reason(self):
        original = entry()
        original["gender"] = "FEMININE"
        original["forms"] = []
        original["senses"][0]["translations"] = [{"text": "house", "language": "EN", "order": 1}]
        self.write_input(values=[original])
        self.output_dir.mkdir()
        audit.atomic_json(self.output_dir / "1.json", [original])
        unrelated = {"entryKey": original["key"], "field": "forms", "reason": "Uncertain new candidate omitted."}
        audit.atomic_json(self.output_dir / "1-flagged.json", [unrelated,
            {"entryKey": original["key"], "field": "request", "reason": "missing examples"}])
        settings = audit.Settings(repair=True)
        job = self.jobs(settings=settings)[0]
        record = audit.repair_request_record(job, 0, settings, [])
        self.assertEqual(record["repair_kind"], "examples")
        for bad in ({"examples": None}, {"examples": []},
                    {"examples": [{"senseKey": original["senses"][0]["key"], "portuguese": None, "english": None}]}):
            with self.assertRaises(audit.AuditError):
                audit.validate_schema(bad, record["schema"])
        results, clients = self.run_mock([job], settings=settings)
        self.assertEqual(len(clients[0].calls), 1)
        result = self.read_output()[0]
        expected = copy.deepcopy(original)
        expected["senses"][0]["examples"] = result["senses"][0]["examples"]
        self.assertEqual(result, expected)
        self.assertEqual(self.read_output(suffix="-flagged"), [unrelated])

    def test_example_only_uncertainty_preserves_empty_examples_and_flags_reason(self):
        original = entry()
        original["gender"] = "FEMININE"
        original["forms"] = []
        original["senses"][0]["translations"] = [{"text": "house", "language": "EN", "order": 1}]
        self.write_input(values=[original])
        self.output_dir.mkdir()
        audit.atomic_json(self.output_dir / "1.json", [original])
        audit.atomic_json(self.output_dir / "1-flagged.json", [{"entryKey": original["key"], "field": "request", "reason": "missing examples"}])
        settings = audit.Settings(repair=True)
        results, clients = self.run_mock(self.jobs(settings=settings), lambda request: {
            "examples": [{"senseKey": original["senses"][0]["key"], "reason": "The supplied meaning is unclear."}]
        }, settings)
        self.assertEqual(self.read_output(), [original])
        self.assertEqual(results[0]["operational_failures"], 0)
        self.assertEqual(self.read_output(suffix="-flagged")[0]["reason"], "The supplied meaning is unclear.")

    def test_example_only_cached_result_recovers_without_repeating_call(self):
        original = entry()
        original["gender"] = "FEMININE"
        original["forms"] = []
        original["senses"][0]["translations"] = [{"text": "house", "language": "EN", "order": 1}]
        self.write_input(values=[original])
        self.output_dir.mkdir()
        audit.atomic_json(self.output_dir / "1.json", [original])
        audit.atomic_json(self.output_dir / "1-flagged.json", [{"entryKey": original["key"], "field": "request", "reason": "missing examples"}])
        settings = audit.Settings(repair=True)
        job = self.jobs(settings=settings)[0]
        record = audit.repair_request_record(job, 0, settings, [])
        with (self.output_dir / "1-repair-calls.jsonl").open("wb") as journal:
            audit.append_record(journal, record)
            audit.append_record(journal, {"type": "result", "entryKey": original["key"], "status": "ok", "patch": {
                "examples": [{"senseKey": original["senses"][0]["key"], **sense_patch(None)["examples"][0]}]
            }})
        results, clients = self.run_mock(self.jobs(settings=settings), settings=settings)
        self.assertEqual(clients, [])
        self.assertEqual(self.read_output(suffix="-flagged"), [])
        self.assertTrue(self.read_output()[0]["senses"][0]["examples"])

    def test_example_only_published_result_recovers_flags_without_repeating_call(self):
        original = entry()
        original["gender"] = "FEMININE"
        original["forms"] = []
        original["senses"][0]["translations"] = [{"text": "house", "language": "EN", "order": 1}]
        self.write_input(values=[original])
        self.output_dir.mkdir()
        audit.atomic_json(self.output_dir / "1.json", [original])
        audit.atomic_json(self.output_dir / "1-flagged.json", [{"entryKey": original["key"], "field": "request", "reason": "missing examples"}])
        settings = audit.Settings(repair=True)
        real_atomic = audit.atomic_json
        count = 0
        def fail_flags(path, value):
            nonlocal count
            count += 1
            if count == 4:
                raise OSError("simulated flags publication failure")
            real_atomic(path, value)
        with patch.object(audit, "atomic_json", side_effect=fail_flags):
            results, clients = self.run_mock(self.jobs(settings=settings), settings=settings)
        self.assertEqual(len(clients[0].calls), 1)
        self.assertEqual(results[0]["type"], "file_error")
        self.assertTrue(self.read_output()[0]["senses"][0]["examples"])
        results, clients = self.run_mock(self.jobs(settings=settings), settings=settings)
        self.assertEqual(clients, [])
        self.assertEqual(self.read_output(suffix="-flagged"), [])

    def prepare_missing_translation(self):
        original = entry()
        original["gender"] = "FEMININE"
        original["forms"] = []
        self.write_input(values=[original])
        self.output_dir.mkdir()
        key = original["senses"][0]["key"]
        flags = incomplete_flags(original, [("translations", key)]) + [
            {"entryKey": original["key"], "senseKey": key, "field": "translations",
             "reason": "No replacement returned; existing value retained."},
            {"entryKey": original["key"], "field": "forms", "reason": "Uncertain candidate omitted."},
        ]
        audit.atomic_json(self.output_dir / "1.json", [original])
        audit.atomic_json(self.output_dir / "1-flagged.json", flags)
        return original, key, flags

    def test_missing_field_repair_changes_only_target_and_does_not_repeat(self):
        original, key, flags = self.prepare_missing_translation()
        value = [{"text": "house", "language": "EN", "order": 1, "usageLabels": []}]
        settings = audit.Settings(repair=True)
        def respond(request):
            context = json.loads(request["input"][1]["content"])
            self.assertEqual(context["targets"], [{"field": "translations", "senseKey": key}])
            return {"repairs": [{"field": "translations", "senseKey": key, "value": value}]}
        results, clients = self.run_mock(self.jobs(settings=settings), respond, settings)
        self.assertEqual(len(clients[0].calls), 1)
        self.assertEqual(results[0]["operational_failures"], 0)
        expected = copy.deepcopy(original)
        expected["senses"][0]["translations"] = value
        self.assertEqual(self.read_output(), [expected])
        self.assertEqual(self.read_output(suffix="-flagged"), [flags[-1]])
        _, clients = self.run_mock(self.jobs(settings=settings), settings=settings)
        self.assertEqual(clients, [])

    def test_missing_field_uncertainty_becomes_review_only(self):
        original, key, flags = self.prepare_missing_translation()
        settings = audit.Settings(repair=True)
        results, _ = self.run_mock(self.jobs(settings=settings), lambda request: {"repairs": [
            {"field": "translations", "senseKey": key, "reason": "Meaning remains uncertain."}
        ]}, settings)
        self.assertEqual(results[0]["operational_failures"], 0)
        self.assertEqual(self.read_output(), [original])
        remaining = self.read_output(suffix="-flagged")
        self.assertIn(flags[-1], remaining)
        self.assertEqual([f["field"] for f in remaining], ["forms", "translations"])
        self.assertEqual(remaining[-1]["reason"], "Meaning remains uncertain.")
        _, clients = self.run_mock(self.jobs(settings=settings), settings=settings)
        self.assertEqual(clients, [])

    def test_failed_field_repair_preserves_flags_and_retries_only_target(self):
        original, key, flags = self.prepare_missing_translation()
        settings = audit.Settings(repair=True)
        results, _ = self.run_mock(self.jobs(settings=settings), lambda request: RuntimeError("timed out"), settings)
        self.assertEqual(results[0]["operational_failures"], 1)
        self.assertEqual(self.read_output(), [original])
        remaining = self.read_output(suffix="-flagged")
        self.assertIn(flags[1], remaining)
        self.assertIn(flags[2], remaining)
        job = self.jobs(settings=settings)[0]
        request = audit.repair_request_record(job, 0, settings, remaining)
        self.assertEqual(request["repair_kind"], "fields")
        self.assertEqual(request["repair_targets"], [{"field": "translations", "senseKey": key}])
        self.assertTrue(any("timed out" in f["reason"] for f in remaining))

    def test_cached_field_repair_recovers_without_calls(self):
        original, key, flags = self.prepare_missing_translation()
        settings = audit.Settings(repair=True)
        job = self.jobs(settings=settings)[0]
        request = audit.repair_request_record(job, 0, settings, flags)
        with (self.output_dir / "1-repair-calls.jsonl").open("wb") as journal:
            audit.append_record(journal, request)
            audit.append_record(journal, {"type": "result", "entryKey": original["key"],
                "status": "ok", "patch": {"repairs": [
                    {"field": "translations", "senseKey": key,
                     "value": [{"text": "house", "language": "EN", "order": 1, "usageLabels": []}]}
                ]}})
        results, clients = self.run_mock(self.jobs(settings=settings), settings=settings)
        self.assertEqual(clients, [])
        self.assertEqual(results[0]["operational_failures"], 0)
        self.assertTrue(self.read_output()[0]["senses"][0]["translations"])
        self.assertEqual(self.read_output(suffix="-flagged"), [flags[-1]])

    def test_field_result_recovers_after_flags_publication_failure(self):
        original, key, flags = self.prepare_missing_translation()
        settings = audit.Settings(repair=True)
        real_atomic = audit.atomic_json
        count = 0
        def fail_flags(path, value):
            nonlocal count
            count += 1
            if count == 4:
                raise OSError("simulated flags publication failure")
            real_atomic(path, value)
        def respond(request):
            return {"repairs": [{"field": "translations", "senseKey": key,
                "value": [{"text": "house", "language": "EN", "order": 1, "usageLabels": []}]}]}
        with patch.object(audit, "atomic_json", side_effect=fail_flags):
            results, clients = self.run_mock(self.jobs(settings=settings), respond, settings)
        self.assertEqual(results[0]["type"], "file_error")
        self.assertEqual(len(clients[0].calls), 1)
        results, clients = self.run_mock(self.jobs(settings=settings), settings=settings)
        self.assertEqual(clients, [])
        self.assertEqual(results[0]["operational_failures"], 0)
        self.assertEqual(self.read_output(suffix="-flagged"), [flags[-1]])

    def test_already_filled_fields_clear_stale_request_without_overwriting_manual_edits(self):
        original, key, flags = self.prepare_missing_translation()
        manual = [{"text": "home", "language": "EN", "order": 1}]
        original["senses"][0]["translations"] = manual
        original["notes"] = "Manual changes."
        audit.atomic_json(self.output_dir / "1.json", [original])
        settings = audit.Settings(repair=True)
        results, clients = self.run_mock(self.jobs(settings=settings), settings=settings)
        self.assertEqual(clients, [])
        self.assertEqual(results[0]["operational_failures"], 0)
        self.assertEqual(self.read_output(), [original])
        self.assertEqual(self.read_output(suffix="-flagged"), [flags[-1]])

    def test_field_repair_dry_run_does_not_write_or_call(self):
        self.prepare_missing_translation()
        before = {p.name: p.read_bytes() for p in self.output_dir.iterdir()}
        with patch.object(audit, "INPUT_DIR", self.input_dir), patch.object(audit, "OUTPUT_DIR", self.output_dir), \
                patch.dict("os.environ", {"OPENAI_API_KEY": ""}):
            self.assertEqual(audit.main(["1", "--repair", "--dry-run"]), 0)
        self.assertEqual(before, {p.name: p.read_bytes() for p in self.output_dir.iterdir()})
        self.assertIn('"repair_kind":"fields"', self.console.getvalue())

    def test_empty_forms_labels_and_manual_values_leave_only_missing_targets(self):
        original, key, flags = self.prepare_missing_translation()
        original["senses"][0]["usageLabels"] = []
        audit.atomic_json(self.output_dir / "1.json", [original])
        audit.atomic_json(self.output_dir / "1-flagged.json", incomplete_flags(original, [
            ("forms", None), ("usageLabels", key), ("gender", None), ("translations", key)
        ]) + flags[1:])
        settings = audit.Settings(repair=True)
        job = self.jobs(settings=settings)[0]
        entries, review, pending = audit.repair_candidates(job)
        self.assertEqual(pending, [0])
        job.entries = entries
        record = audit.repair_request_record(job, 0, settings, review)
        self.assertEqual(record["repair_targets"], [{"field": "translations", "senseKey": key}])
        self.assertIn(flags[-1], review)
        self.assertEqual(entries, [original])


if __name__ == "__main__":
    unittest.main()
