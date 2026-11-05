"""Offline tests for missing-data enrichment, removals and durable publication."""

from __future__ import annotations

import copy
import itertools
import json
import os
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

import complete_missing_sense_data as complete


def entry(key="pt-casa-noun", pos="NOUN"):
    return {
        "key": key, "text": "casa", "language": "PT", "partOfSpeech": pos,
        "gender": "FEMININE", "forms": [{"form": "casas"}], "notes": "preserve",
        "source": "original", "attribution": {"license": "original"},
        "conjugations": [{"form": "bebo"}], "isIrregular": False,
        "senses": [{
            "key": key + "-sense-001", "order": 7, "definitionPt": "edifício para morar",
            "definitionEn": None, "translations": [], "examples": [],
            "usageLabels": ["RARE"], "source": "sense-source", "extra": {"retain": True},
        }],
    }


def generated(field):
    return copy.deepcopy({
        "definitionEn": "A building used as a home.",
        "translations": [{"text": "house", "language": "EN", "order": 1, "usageLabels": []}],
        "examples": [{"portuguese": "Esta casa é bonita.", "english": "This house is beautiful."}],
    }[field])


def decision(sense, action="KEEP", *, kind=None, duplicate=None):
    missing = complete.missing_fields(sense)
    return {
        "senseKey": sense["key"], "decision": action, "reason": "Concrete lexical decision",
        "deleteKind": kind, "duplicateOf": duplicate,
        **{f: generated(f) if action == "KEEP" and f in missing else None for f in complete.FIELDS},
    }


def response(value, action="KEEP"):
    return {"decisions": [decision(s, action) for s in value["senses"] if complete.missing_fields(s)]}


class FakeClient:
    def __init__(self, responder=None):
        self.responder = responder or (lambda params, value: response(value))
        self.calls = []
        self.responses = self
        self.closed = False

    def create(self, **params):
        self.calls.append(params)
        value = json.loads(params["input"][1]["content"])["entry"]
        result = self.responder(params, value)
        if isinstance(result, SimpleNamespace):
            return result
        return SimpleNamespace(
            id="resp_mock", output_text=json.dumps(result, ensure_ascii=False),
            usage=SimpleNamespace(model_dump=lambda **kw: {"input_tokens": 10}),
            output=[], status="completed",
        )

    def close(self):
        self.closed = True


class MergeTests(unittest.TestCase):
    def test_every_missing_combination_preserves_all_other_data(self):
        for flags in itertools.product((False, True), repeat=3):
            if not any(flags):
                continue
            for blank in ("absent", "null", "empty"):
                with self.subTest(flags=flags, blank=blank):
                    original = entry()
                    sense = original["senses"][0]
                    expected_fields = []
                    for field, missing in zip(complete.FIELDS, flags):
                        sense[field] = generated(field)
                        if missing:
                            expected_fields.append(field)
                            if blank == "absent":
                                del sense[field]
                            else:
                                sense[field] = None if blank == "null" else (" \t" if field == "definitionEn" else [])
                    before = copy.deepcopy(original)
                    result, counts = complete.merge(original, response(original))
                    expected = copy.deepcopy(original)
                    for field in expected_fields:
                        expected["senses"][0][field] = generated(field)
                    self.assertEqual(result, expected)
                    self.assertEqual(original, before)
                    self.assertEqual(counts["filled_fields"], sum(flags))

    def test_review_preserves_entire_sense(self):
        original = entry()
        result, counts = complete.merge(original, response(original, "REVIEW"))
        self.assertEqual(result, original)
        self.assertEqual(counts["unresolved_senses"], 1)

    def test_delete_last_sense_removes_entry(self):
        original = entry()
        result, counts = complete.merge(original, {"decisions": [decision(original["senses"][0], "DELETE", kind="INVALID")]})
        self.assertIsNone(result)
        self.assertEqual(counts["deleted_entries"], 1)

    def test_duplicate_requires_surviving_sibling(self):
        original = entry()
        sibling = copy.deepcopy(original["senses"][0])
        sibling["key"] += "-other"
        sibling["order"] = 11
        for field in complete.FIELDS:
            sibling[field] = generated(field)
        original["senses"].append(sibling)
        removed = decision(original["senses"][0], "DELETE", kind="DUPLICATE", duplicate=sibling["key"])
        result, counts = complete.merge(original, {"decisions": [removed]})
        self.assertEqual(result["senses"], [sibling])
        self.assertEqual(counts["deleted_senses"], 1)
        for target in ("missing", original["senses"][0]["key"]):
            with self.subTest(target=target), self.assertRaises(complete.audit.AuditError):
                complete.merge(original, {"decisions": [{**removed, "duplicateOf": target}]})
        sibling["examples"] = []
        original["senses"][1] = sibling
        other = decision(sibling, "DELETE", kind="INVALID")
        with self.assertRaises(complete.audit.AuditError):
            complete.merge(original, {"decisions": [removed, other]})

    def test_mixed_actions_preserve_sense_order_and_keys(self):
        original = entry()
        for suffix in ("2", "3"):
            sense = copy.deepcopy(original["senses"][0])
            sense["key"] += suffix
            original["senses"].append(sense)
        senses = original["senses"]
        result, counts = complete.merge(original, {"decisions": [
            decision(senses[2], "REVIEW"), decision(senses[1], "DELETE", kind="HEADING"), decision(senses[0]),
        ]})
        self.assertEqual([s["key"] for s in result["senses"]], [senses[0]["key"], senses[2]["key"]])
        self.assertEqual(result["senses"][1], senses[2])
        self.assertEqual(counts["filled_senses"], 1)

    def test_invalid_model_outputs_rejected_atomically(self):
        original = entry()
        original["senses"][0]["examples"] = generated("examples")
        valid = response(original)
        bad = []
        bad.append({"decisions": []})
        bad.append({"decisions": valid["decisions"] * 2})
        for field, value in (
            ("senseKey", "unknown"), ("definitionEn", " \t"), ("translations", None),
            ("examples", generated("examples")), ("extra", "unexpected"),
            ("deleteKind", "INVALID"), ("duplicateOf", "other"),
        ):
            variant = copy.deepcopy(valid)
            variant["decisions"][0][field] = value
            bad.append(variant)
        for translations in (
            [{**generated("translations")[0], "order": 2}],
            [{**generated("translations")[0], "language": "PT"}],
            [{**generated("translations")[0], "usageLabels": ["UNKNOWN"]}],
            [{**generated("translations")[0], "usageLabels": ["RARE", "RARE"]}],
            [generated("translations")[0], {**generated("translations")[0], "order": 2}],
        ):
            variant = copy.deepcopy(valid)
            variant["decisions"][0]["translations"] = translations
            bad.append(variant)
        for action in ("REVIEW", "DELETE"):
            variant = copy.deepcopy(valid)
            variant["decisions"][0]["decision"] = action
            bad.append(variant)
        before = copy.deepcopy(original)
        for variant in bad:
            with self.subTest(variant=variant), self.assertRaises(complete.audit.AuditError):
                complete.merge(original, variant)
        self.assertEqual(original, before)

    def test_delete_without_kind_rejected(self):
        original = entry()
        with self.assertRaises(complete.audit.AuditError):
            complete.merge(original, {"decisions": [decision(original["senses"][0], "DELETE")]})

    def test_malformed_existing_types_are_not_missing(self):
        for field in complete.FIELDS:
            value = entry()
            value["senses"][0][field] = {} if field != "definitionEn" else []
            with self.subTest(field=field), self.assertRaises(complete.audit.AuditError):
                complete.targets(value)


class WorkflowTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name)
        self.logs = []
        self.fake = FakeClient()
        self.env = patch.dict(os.environ, {"OPENAI_API_KEY": "sk-test-secret"})
        self.env.start()
        self.addCleanup(self.env.stop)
        self.write(1, [entry()])

    def write(self, number, values):
        (self.root / f"{number}.json").write_bytes(complete.encoded(values))

    def read(self, number=1):
        return json.loads((self.root / f"{number}.json").read_bytes())

    def journal(self, number=1):
        return complete.Journal(self.root / f"{number}-missing-data.jsonl")

    def run_script(self, *args):
        return complete.main(list(args), root=self.root, write=self.logs.append,
                             client_factory=lambda key, settings: self.fake)

    def test_normal_run_keeps_flags_and_original_journals_unchanged(self):
        reports = {"1-flagged.json": b'[{"entryKey":"pt-casa-noun"}]',
                   "1-calls.jsonl": b"original journal\n", "1-removed.json": b"[]"}
        for name, raw in reports.items():
            (self.root / name).write_bytes(raw)
        self.assertEqual(self.run_script("1"), 0)
        self.assertEqual(len(self.fake.calls), 1)
        self.assertTrue(self.fake.closed)
        self.assertEqual(self.read()[0]["senses"][0]["definitionEn"], generated("definitionEn"))
        for name, raw in reports.items():
            self.assertEqual((self.root / name).read_bytes(), raw)
        params = self.fake.calls[0]
        self.assertEqual(params["model"], "gpt-6-luna")
        self.assertFalse(params["store"])
        self.assertTrue(params["text"]["format"]["strict"])
        self.assertEqual(self.run_script("1"), 0)
        self.assertEqual(len(self.fake.calls), 1)

    def test_dry_run_has_no_calls_locks_writes_or_key_requirement(self):
        with patch.dict(os.environ, {"OPENAI_API_KEY": ""}):
            before = {p.name: p.read_bytes() for p in self.root.iterdir()}
            self.assertEqual(self.run_script("1", "--dry-run"), 0)
        self.assertEqual({p.name: p.read_bytes() for p in self.root.iterdir()}, before)
        self.assertEqual(self.fake.calls, [])
        self.assertIn('"planned_calls":1', self.logs[-1])

    def test_missing_key_does_not_create_journal_or_change_data(self):
        before = (self.root / "1.json").read_bytes()
        with patch.dict(os.environ, {"OPENAI_API_KEY": ""}):
            self.assertEqual(self.run_script("1"), 1)
        self.assertEqual((self.root / "1.json").read_bytes(), before)
        self.assertFalse(self.journal().path.exists())

    def test_invalid_range_and_missing_file_fail_before_calls_or_writes(self):
        for selector in ("0", "2-1", "1,2", "1-2", "-1"):
            with self.subTest(selector=selector):
                before = {p.name: p.read_bytes() for p in self.root.iterdir()}
                # Leading '-' is argparse syntax, so pass it after '--'.
                self.assertEqual(self.run_script("--", selector), 1)
                self.assertEqual({p.name: p.read_bytes() for p in self.root.iterdir()}, before)
        self.assertEqual(self.fake.calls, [])

    def test_number_order_and_limit(self):
        self.write(2, [entry("second")])
        self.write(3, [entry("third")])
        self.assertEqual(self.run_script("1-3", "--limit", "2"), 0)
        keys = [json.loads(c["input"][1]["content"])["entry"]["key"] for c in self.fake.calls]
        self.assertEqual(keys, ["pt-casa-noun", "second"])
        self.assertFalse((self.root / "3-missing-data.jsonl").exists())

    def test_reclassified_pos_accepted(self):
        self.write(1, [entry(pos="PRONOUN")])
        self.assertEqual(self.run_script("1"), 0)
        self.assertEqual(self.read()[0]["partOfSpeech"], "PRONOUN")

    def test_duplicate_keys_fail_preflight(self):
        self.write(2, [entry()])
        self.assertEqual(self.run_script("1-2"), 1)
        self.assertFalse(self.journal().path.exists())
        self.assertEqual(self.fake.calls, [])

    def test_malformed_fields_reported_while_other_entries_complete(self):
        bad = entry()
        bad["senses"][0]["translations"] = {}
        self.write(1, [bad, entry("second")])
        self.assertEqual(self.run_script("1"), 1)
        self.assertEqual(self.read()[0], bad)
        self.assertEqual(len(self.fake.calls), 1)

    def test_last_entry_removal_archives_complete_original(self):
        original = self.read()[0]
        self.fake.responder = lambda params, value: {"decisions": [decision(value["senses"][0], "DELETE", kind="INVALID")]}
        self.assertEqual(self.run_script("1"), 0)
        self.assertEqual(self.read(), [])
        prepared = next(r for r in self.journal().records if r["type"] == "prepared")
        self.assertEqual(prepared["beforeEntry"], original)
        self.assertIsNone(prepared["afterEntry"])
        self.assertEqual(prepared["removals"][0]["sense"], original["senses"][0])
        self.assertEqual(self.run_script("1"), 0)
        self.assertEqual(len(self.fake.calls), 1)

    def test_deletion_does_not_skip_following_entry(self):
        self.write(1, [entry(), entry("second")])
        self.fake.responder = lambda params, value: {"decisions": [decision(value["senses"][0], "DELETE", kind="HEADING")]}
        self.assertEqual(self.run_script("1"), 0)
        self.assertEqual(self.read(), [])
        self.assertEqual(len(self.fake.calls), 2)

    def test_review_preserves_bytes_and_requires_explicit_revisit(self):
        original = json.dumps([entry()], ensure_ascii=False).encode("utf-8")
        (self.root / "1.json").write_bytes(original)
        self.fake.responder = lambda params, value: response(value, "REVIEW")
        self.assertEqual(self.run_script("1"), 0)
        self.assertEqual((self.root / "1.json").read_bytes(), original)
        self.assertEqual(self.run_script("1"), 0)
        self.assertEqual(len(self.fake.calls), 1)
        self.fake.responder = lambda params, value: response(value)
        self.assertEqual(self.run_script("1", "--revisit-unresolved"), 0)
        self.assertEqual(len(self.fake.calls), 2)

    def test_mixed_review_does_not_repeat_after_other_senses_filled(self):
        value = entry()
        sibling = copy.deepcopy(value["senses"][0])
        sibling["key"] += "2"
        value["senses"].append(sibling)
        self.write(1, [value])
        self.fake.responder = lambda params, current: {"decisions": [
            decision(current["senses"][0]), decision(current["senses"][1], "REVIEW"),
        ]}
        self.assertEqual(self.run_script("1"), 0)
        self.assertEqual(self.run_script("1"), 0)
        self.assertEqual(len(self.fake.calls), 1)
        self.fake.responder = lambda params, current: response(current)
        self.assertEqual(self.run_script("1", "--revisit-unresolved"), 0)
        self.assertEqual(len(self.fake.calls), 2)

    def test_api_failure_redacted_and_only_retried_explicitly(self):
        def fail(params, value):
            raise TimeoutError("request failed sk-test-secret")
        self.fake.responder = fail
        self.assertEqual(self.run_script("1"), 1)
        self.assertEqual(self.run_script("1"), 1)
        self.assertEqual(len(self.fake.calls), 1)
        self.assertNotIn("sk-test-secret", self.journal().path.read_text())
        self.assertNotIn("sk-test-secret", "\n".join(self.logs))
        self.fake.responder = lambda params, value: response(value)
        self.assertEqual(self.run_script("1", "--retry-errors"), 0)
        self.assertEqual(len(self.fake.calls), 2)

    def test_invalid_model_output_is_saved_and_not_applied(self):
        before = (self.root / "1.json").read_bytes()
        self.fake.responder = lambda params, value: {"decisions": []}
        self.assertEqual(self.run_script("1"), 1)
        self.assertEqual((self.root / "1.json").read_bytes(), before)
        self.assertEqual(self.run_script("1"), 1)
        self.assertEqual(len(self.fake.calls), 1)
        self.fake.responder = lambda params, value: response(value)
        self.assertEqual(self.run_script("1", "--retry-errors"), 0)

    def test_refusal_and_incomplete_responses_leave_data_unchanged(self):
        for status in ("refusal", "incomplete"):
            with self.subTest(status=status):
                self.write(1, [entry(status)])
                self.fake.responder = lambda params, value: SimpleNamespace(
                    id="mock", output_text="", usage=None,
                    output=[SimpleNamespace(content=[SimpleNamespace(type="refusal", refusal="cannot comply")])] if status == "refusal" else [],
                    status="incomplete", incomplete_details="max_output_tokens", error=None,
                )
                before = (self.root / "1.json").read_bytes()
                self.assertEqual(self.run_script("1"), 1)
                self.assertEqual((self.root / "1.json").read_bytes(), before)

    def test_saved_outcome_recovers_without_call_or_api_key(self):
        real_apply = complete.apply_result
        with patch.object(complete, "apply_result", side_effect=OSError("interrupted")):
            self.assertEqual(self.run_script("1"), 1)
        with patch.dict(os.environ, {"OPENAI_API_KEY": ""}), patch.object(complete, "apply_result", wraps=real_apply):
            self.assertEqual(self.run_script("1"), 0)
        self.assertEqual(len(self.fake.calls), 1)
        self.assertEqual(self.read()[0]["senses"][0]["definitionEn"], generated("definitionEn"))

    def test_crash_before_and_after_atomic_replace_recovers_once(self):
        for after_replace in (False, True):
            with self.subTest(after_replace=after_replace):
                number = 2 if after_replace else 1
                self.write(number, [entry(str(number))])
                real_atomic = complete.audit.atomic_json
                def interrupt(path, value):
                    if after_replace:
                        real_atomic(path, value)
                    raise OSError("interrupted publication")
                with patch.object(complete.audit, "atomic_json", side_effect=interrupt):
                    self.assertEqual(self.run_script(str(number)), 1)
                before = {p.name: p.read_bytes() for p in self.root.iterdir()}
                self.assertEqual(self.run_script(str(number), "--dry-run"), 0)
                self.assertEqual({p.name: p.read_bytes() for p in self.root.iterdir()}, before)
                calls = len(self.fake.calls)
                self.assertEqual(self.run_script(str(number)), 0)
                self.assertEqual(len(self.fake.calls), calls)
                applied = [r for r in self.journal(number).records if r["type"] == "applied"]
                self.assertEqual(len(applied), 1)

    def test_pending_transaction_rejects_manual_edits(self):
        with patch.object(complete.audit, "atomic_json", side_effect=OSError("interrupted")):
            self.assertEqual(self.run_script("1"), 1)
        current = self.read()
        current[0]["notes"] = "manual correction"
        self.write(1, current)
        before = (self.root / "1.json").read_bytes()
        self.assertEqual(self.run_script("1", "--retry-errors"), 1)
        self.assertEqual((self.root / "1.json").read_bytes(), before)
        self.assertEqual(len(self.fake.calls), 1)

    def test_edit_during_request_is_not_overwritten(self):
        def edit(params, value):
            current = self.read()
            current[0]["notes"] = "manual correction"
            self.write(1, current)
            return response(value)
        self.fake.responder = edit
        self.assertEqual(self.run_script("1"), 1)
        self.assertEqual(self.read()[0]["notes"], "manual correction")
        self.assertIsNone(self.read()[0]["senses"][0]["definitionEn"])

    def test_interrupted_request_requires_explicit_retry(self):
        with patch.object(complete.audit, "call_model", side_effect=KeyboardInterrupt):
            self.assertEqual(self.run_script("1"), 130)
        self.assertEqual(self.run_script("1"), 1)
        self.assertEqual(self.fake.calls, [])
        self.assertEqual(self.run_script("1", "--retry-errors"), 0)
        self.assertEqual(len(self.fake.calls), 1)

    def test_torn_journal_tail_is_read_only_in_preview_and_repaired_on_append(self):
        self.fake.responder = lambda params, value: response(value, "REVIEW")
        self.assertEqual(self.run_script("1"), 0)
        path = self.journal().path
        with path.open("ab") as handle:
            handle.write(b'{"type":"broken')
        raw = path.read_bytes()
        self.assertEqual(self.run_script("1", "--dry-run"), 0)
        self.assertEqual(path.read_bytes(), raw)
        self.assertEqual(self.run_script("1", "--revisit-unresolved"), 0)
        self.assertNotIn(b'"broken', path.read_bytes())
        self.journal()

    def test_corrupt_complete_journal_line_rejected(self):
        self.journal().path.write_bytes(b"broken\n")
        self.assertEqual(self.run_script("1"), 1)
        self.assertEqual(self.fake.calls, [])


if __name__ == "__main__":
    unittest.main()
