"""Interactive reviewer tests: temporary dictionaries and mocked research, never live calls."""

from __future__ import annotations

import copy
import json
import os
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

import correct_entries_with_openai as audit
import review_flagged_entries as review

URL = "https://dicionario.priberam.org/casa"


def entry(key="pt-casa-noun", pos="NOUN"):
    return {"key": key, "text": "casa", "language": "PT", "partOfSpeech": pos,
            "source": "original-source", "notes": "protected notes", "attribution": {"license": "original"},
            "gender": "MASCULINE", "forms": [{"form": "casas", "source": "form-source"}],
            "senses": [{"key": key + "-sense-001", "order": 5, "source": "sense-source",
                        "definitionPt": "Uma moradia.", "definitionEn": "A dwelling.", "usageLabels": [],
                        "translations": [{"text": "house", "language": "EN", "order": 1, "source": "translation-source"}],
                        "examples": [{"portuguese": "Esta casa é grande.", "english": "This house is large."}]}]}


def flag(value, field="gender", sense_key=None):
    return {"entryKey": value["key"], **({"senseKey": sense_key} if sense_key else {}),
            "field": field, "reason": "Needs verification."}


def action(original, kind="set_entry", **changes):
    return {"kind": kind, "entryKey": original["key"], "reason": "The retrieved evidence supports this correction.",
            "sourceIds": [0], **changes}


def proposal(actions=None, verdicts=None):
    actions = actions or []
    verdicts = verdicts or ["FIX" if actions else "KEEP"]
    return {"summary": "Research-backed recommendation.",
            "sources": [{"id": 0, "url": URL, "title": "Dictionary evidence", "evidence": "A paraphrased supporting explanation."}],
            "actions": actions,
            "flagDecisions": [{"flagIndex": i, "verdict": verdict, "reason": "Explanation of this individual decision.",
                               "sourceIds": [] if verdict == "UNRESOLVED" else [0],
                               "actionIndices": list(range(len(actions))) if verdict == "FIX" else []}
                              for i, verdict in enumerate(verdicts)]}


class FakeClient:
    def __init__(self, responder):
        self.responder = responder
        self.responses = self
        self.calls = []
        self.closed = False

    def create(self, **params):
        self.calls.append(copy.deepcopy(params))
        value = self.responder(params) if callable(self.responder) else self.responder
        if isinstance(value, Exception):
            raise value
        text = json.dumps(value, ensure_ascii=False)
        raw = {"output": [{"type": "web_search_call", "status": "completed", "action": {
            "type": "search", "sources": [{"url": URL}]} }],
            "usage": {"input_tokens": 2000, "input_tokens_details": {"cached_tokens": 1024, "cache_write_tokens": 0}}}
        return SimpleNamespace(id="resp_mock", output_text=text, status="completed", model_dump=lambda **kwargs: raw)

    def close(self):
        self.closed = True


class ReviewTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.original = entry()
        self.write(1, [self.original], [flag(self.original)])
        self.output = []

    def write(self, number, entries, flags):
        audit.atomic_json(self.root / f"{number}.json", entries)
        audit.atomic_json(self.root / f"{number}-flagged.json", flags)

    def read(self, number=1, suffix=""):
        return json.loads((self.root / f"{number}{suffix}.json").read_bytes())

    def fixed_gender(self):
        return proposal([action(self.original, field="gender", value="FEMININE")])

    def run_review(self, choices, response=None, args=None, input_fn=None):
        client = FakeClient(response if response is not None else self.fixed_gender())
        answers = iter(choices)
        factory_calls = []
        def factory(key, settings):
            factory_calls.append((key, settings))
            return client
        with patch.dict(os.environ, {"OPENAI_API_KEY": "fake-key"}):
            code = review.main(args or ["1", "--limit", "1"], root=self.root,
                               input_fn=input_fn or (lambda prompt: next(answers)),
                               write=self.output.append, client_factory=factory)
        return code, client, factory_calls

    def plan(self, value):
        return review.build_plan(review.Corpus(self.root), self.original["key"], value, [URL], set())

    def test_extended_form_metadata_is_accepted_and_lemma_gender_stays_restricted(self):
        self.write(1, [self.original], [flag(self.original, "forms")])
        forms = [
            {"form": "alunes", "formKind": "INFLECTION", "gender": "NEUTRAL", "number": "PLURAL"},
            {"form": "braile", "formKind": "SPELLING_VARIANT", "gender": "COMMON", "number": "BOTH"},
            {"form": "Benta", "formKind": "NAME_VARIANT", "gender": "FEMININE", "number": "SINGULAR"},
            {"form": "variant", "formKind": "SPELLING_VARIANT", "gender": "NOT_APPLICABLE", "number": "NOT_APPLICABLE"},
        ]
        response = proposal([action(self.original, field="forms", value=forms)])
        code, _, _ = self.run_review(["a"], response=response)
        self.assertEqual(code, 0)
        self.assertEqual(self.read()[0]["forms"], forms)
        for value in ("NEUTRAL", "NOT_APPLICABLE"):
            bad = proposal([action(self.original, field="gender", value=value)])
            with self.subTest(lemma_gender=value), self.assertRaises(audit.AuditError):
                audit.validate_schema(bad, review.proposal_schema())

    def test_accept_updates_only_approved_value_and_archives_original(self):
        code, client, _ = self.run_review(["a"])
        self.assertEqual(code, 0)
        self.assertEqual(len(client.calls), 1)
        self.assertTrue(client.closed)
        expected = copy.deepcopy(self.original)
        expected["gender"] = "FEMININE"
        self.assertEqual(self.read(), [expected])
        self.assertEqual(self.read(suffix="-flagged"), [])
        journal = review.Journal(self.root / review.JOURNAL_NAME)
        intent = next(r for r in journal.records if r["type"] == "approved")
        self.assertEqual(intent["files"][0]["updates"][0]["before"], self.original)
        self.assertTrue(any(r["type"] == "applied" and r["id"] == intent["id"] for r in journal.records))

    def test_skip_preserves_data_and_revisit_reuses_proposal(self):
        before = {p.name: p.read_bytes() for p in self.root.glob("*.json")}
        self.assertEqual(self.run_review(["s"])[0], 0)
        self.assertEqual(before, {p.name: p.read_bytes() for p in self.root.glob("*.json")})
        code, client, factories = self.run_review([])
        self.assertEqual((code, client.calls, factories), (0, [], []))
        code, client, factories = self.run_review(["a"], args=["1", "--revisit-skipped"])
        self.assertEqual((code, client.calls, factories), (0, [], []))
        self.assertEqual(self.read()[0]["gender"], "FEMININE")

    def test_quit_saves_proposal_and_resume_needs_no_key_or_call(self):
        before = (self.root / "1.json").read_bytes()
        self.assertEqual(self.run_review(["q"])[0], 0)
        self.assertEqual((self.root / "1.json").read_bytes(), before)
        with patch.dict(os.environ, {"OPENAI_API_KEY": ""}):
            code = review.main(["1"], root=self.root, input_fn=lambda _: "a", write=self.output.append,
                               client_factory=lambda *_: self.fail("Cached proposal must not call the API"))
        self.assertEqual(code, 0)

    def test_research_again_requires_an_explicit_choice(self):
        code, client, _ = self.run_review(["r", "a"])
        self.assertEqual(code, 0)
        self.assertEqual(len(client.calls), 2)

    def test_keep_clears_flag_without_rewriting_dictionary_bytes(self):
        path = self.root / "1.json"
        path.write_text(json.dumps([self.original], ensure_ascii=False), encoding="utf-8")
        before = path.read_bytes()
        code, _, _ = self.run_review(["a"], proposal())
        self.assertEqual(code, 0)
        self.assertEqual(path.read_bytes(), before)
        self.assertEqual(self.read(suffix="-flagged"), [])

    def test_unresolved_value_is_preserved_and_not_silently_accepted(self):
        before = (self.root / "1.json").read_bytes()
        code, _, _ = self.run_review(["a", "s"], proposal(verdicts=["UNRESOLVED"]))
        self.assertEqual(code, 0)
        self.assertEqual((self.root / "1.json").read_bytes(), before)
        self.assertEqual(self.read(suffix="-flagged"), [flag(self.original)])
        self.assertTrue(any("nothing was accepted" in s for s in self.output))

    def test_partial_approval_keeps_other_flags_and_defers_remaining_issue(self):
        records = [flag(self.original), flag(self.original, "forms")]
        self.write(1, [self.original], records)
        code, _, _ = self.run_review(["a"], proposal(self.fixed_gender()["actions"], ["FIX", "UNRESOLVED"]))
        self.assertEqual(code, 0)
        self.assertEqual(self.read(suffix="-flagged"), [records[1]])
        code, client, factories = self.run_review([])
        self.assertEqual((code, client.calls, factories), (0, [], []))

    def test_unresolved_field_cannot_be_modified_by_another_decision(self):
        self.write(1, [self.original], [flag(self.original), flag(self.original, "forms")])
        value = proposal(self.fixed_gender()["actions"], ["UNRESOLVED", "FIX"])
        with self.assertRaisesRegex(audit.AuditError, "unresolved flagged value"):
            self.plan(value)

    def test_rejects_fabricated_sources_duplicate_flags_and_unlinked_actions(self):
        for mutate in (
            lambda p: p["sources"][0].update(url="https://example.com/invented"),
            lambda p: p["flagDecisions"].append(copy.deepcopy(p["flagDecisions"][0])),
            lambda p: p["flagDecisions"][0].update(verdict="KEEP", actionIndices=[]),
            lambda p: p["actions"][0].update(sourceIds=[999]),
        ):
            value = self.fixed_gender()
            mutate(value)
            with self.subTest(value=value), self.assertRaises(audit.AuditError):
                self.plan(value)

    def test_unknown_entry_sense_and_protected_field_cannot_be_changed(self):
        for actions in (
            [action(self.original, entryKey="outside", field="gender", value="FEMININE")],
            [action(self.original, "set_sense", senseKey="unknown", field="definitionPt", value="Meaning")],
            [action(self.original, field="text", value="rename")],
            [action(self.original, field="gender", value="FEMININE"), action(self.original, field="gender", value="COMMON")],
        ):
            with self.subTest(actions=actions), self.assertRaises(audit.AuditError):
                self.plan(proposal(actions))

    def test_local_form_translation_and_label_checks(self):
        key = self.original["senses"][0]["key"]
        values = [
            action(self.original, field="forms", value=[{"form": "casa", "formKind": None, "gender": None, "number": None}]),
            action(self.original, "set_sense", senseKey=key, field="usageLabels", value=["RARE", "RARE"]),
            action(self.original, "set_sense", senseKey=key, field="translations", value=[
                {"text": "house", "language": "EN", "order": 2, "usageLabels": []}]),
        ]
        for value in values:
            with self.subTest(action=value), self.assertRaises(audit.AuditError):
                self.plan(proposal([value]))

    def test_translation_update_preserves_matching_child_metadata(self):
        key = self.original["senses"][0]["key"]
        value = proposal([action(self.original, "set_sense", senseKey=key, field="translations", value=[
            {"text": "house", "language": "EN", "order": 1, "usageLabels": []},
            {"text": "home", "language": "EN", "order": 2, "usageLabels": []},
        ])])
        self.write(1, [self.original], [flag(self.original, "translations", key)])
        plan = self.plan(value)
        result = plan["files"][0]["updates"][0]["after"]
        self.assertEqual(result["senses"][0]["translations"][0]["source"], "translation-source")
        self.assertEqual(result["senses"][0]["source"], "sense-source")

    def prepare_move(self):
        target = entry("pt-casa-adjective", "ADJECTIVE")
        target["senses"][0]["order"] = 9
        self.write(2, [target], [])
        self.write(1, [self.original], [flag(self.original, "partOfSpeech")])
        value = proposal([action(self.original, "move_sense", senseKey=self.original["senses"][0]["key"], targetPos="ADJECTIVE")])
        return target, value

    def test_cross_file_move_preserves_target_order_and_archives_empty_source(self):
        target, value = self.prepare_move()
        code, _, _ = self.run_review(["a"], value)
        self.assertEqual(code, 0)
        self.assertEqual(self.read(), [])
        self.assertEqual(self.read(suffix="-flagged"), [])
        moved_to = self.read(2)[0]
        self.assertEqual(moved_to["senses"][0], target["senses"][0])
        moved = moved_to["senses"][1]
        self.assertEqual(moved["order"], 10)
        self.assertEqual(moved["key"], target["key"] + "-sense-002")
        self.assertEqual(moved["source"], "sense-source")
        self.assertTrue(any("REMOVE ENTIRE ENTRY" in text for text in self.output))

    def test_move_migrates_unresolved_sense_flags(self):
        target, value = self.prepare_move()
        old_key = self.original["senses"][0]["key"]
        self.write(1, [self.original], [flag(self.original, "partOfSpeech"), flag(self.original, "definitionPt", old_key)])
        value["flagDecisions"] = proposal(value["actions"], ["FIX", "UNRESOLVED"])["flagDecisions"]
        code, _, _ = self.run_review(["a"], value)
        self.assertEqual(code, 0)
        migrated = self.read(2, "-flagged")
        self.assertEqual(migrated[0]["entryKey"], target["key"])
        self.assertEqual(migrated[0]["senseKey"], target["key"] + "-sense-002")
        self.assertEqual(migrated[0]["field"], "definitionPt")

    def test_move_creates_destination_and_never_reuses_retired_sense_ids(self):
        old = self.original["senses"][0]["key"]
        self.write(1, [self.original], [flag(self.original, "partOfSpeech")])
        value = proposal([action(self.original, "move_sense", senseKey=old, targetPos="ADJECTIVE")])
        plan = review.build_plan(review.Corpus(self.root), self.original["key"], value, [URL], {"pt-casa-adjective-sense-009"})
        self.assertEqual(plan["mapping"][0]["to"], ["pt-casa-adjective", "pt-casa-adjective-sense-010"])
        flags = plan["files"][0]["afterFlags"]
        self.assertTrue(any(f["entryKey"] == "pt-casa-adjective" and f["field"] == "forms" for f in flags))

    def test_duplicate_merge_keeps_target_record_and_does_not_append_sense(self):
        target, _ = self.prepare_move()
        value = proposal([action(self.original, "merge_sense", senseKey=self.original["senses"][0]["key"],
                                 targetEntryKey=target["key"], targetSenseKey=target["senses"][0]["key"])])
        code, _, _ = self.run_review(["a"], value)
        self.assertEqual(code, 0)
        self.assertEqual(self.read(2), [target])
        self.assertEqual(self.read(), [])

    def test_pos_change_supports_full_enum_but_rejects_collisions(self):
        self.write(1, [self.original], [flag(self.original, "partOfSpeech")])
        changed = proposal([action(self.original, field="partOfSpeech", value="PREPOSITION")])
        code, _, _ = self.run_review(["a"], changed)
        self.assertEqual(code, 0)
        result = self.read()[0]
        self.assertEqual(result["key"], self.original["key"])
        self.assertEqual(result["partOfSpeech"], "PREPOSITION")
        self.assertEqual(result["attribution"], self.original["attribution"])
        self.write(1, [self.original], [flag(self.original, "partOfSpeech")])
        self.write(2, [entry("pt-casa-adverb", "ADVERB")], [])
        with self.assertRaisesRegex(audit.AuditError, "collide"):
            self.plan(proposal([action(self.original, field="partOfSpeech", value="ADVERB")]))

    def test_remove_last_sense_requires_supported_decision_and_preserves_other_entries(self):
        other = entry("pt-other-noun")
        other["text"] = "other"
        self.write(1, [self.original, other], [flag(self.original, "senses", self.original["senses"][0]["key"])])
        value = proposal([action(self.original, "remove_sense", senseKey=self.original["senses"][0]["key"])])
        code, _, _ = self.run_review(["a"], value)
        self.assertEqual(code, 0)
        self.assertEqual(self.read(), [other])

    def test_invalid_proposal_cannot_be_accepted(self):
        value = self.fixed_gender()
        value["sources"][0]["url"] = "https://example.com/fabricated"
        code, _, _ = self.run_review(["a", "q"], value)
        self.assertEqual(code, 0)
        self.assertEqual(self.read(), [self.original])
        self.assertFalse(any(r["type"] == "approved" for r in review.Journal(self.root / review.JOURNAL_NAME).records))

    def test_external_edit_while_waiting_for_approval_aborts_without_overwriting(self):
        def edit_then_accept(prompt):
            manual = copy.deepcopy(self.original)
            manual["notes"] = "Manual edit while proposal was displayed."
            self.write(1, [manual], [flag(manual)])
            return "a"
        code, _, _ = self.run_review([], input_fn=edit_then_accept)
        self.assertEqual(code, 1)
        self.assertEqual(self.read()[0]["notes"], "Manual edit while proposal was displayed.")
        self.assertEqual(self.read()[0]["gender"], "MASCULINE")

    def test_partial_cross_file_publication_recovers_without_research_or_reapproval(self):
        target, value = self.prepare_move()
        real = audit.atomic_json
        def fail_target(path, contents):
            if path.name == "2.json":
                raise OSError("simulated target publication failure")
            real(path, contents)
        with patch.object(audit, "atomic_json", side_effect=fail_target):
            code, client, _ = self.run_review(["a"], value)
        self.assertEqual(code, 1)
        self.assertEqual(len(client.calls), 1)
        self.assertEqual(self.read(), [])
        code, client, factories = self.run_review([])
        self.assertEqual((code, client.calls, factories), (0, [], []))
        self.assertEqual(len(self.read(2)[0]["senses"]), 2)
        self.assertEqual(self.read(2)[0]["senses"][0], target["senses"][0])

    def test_conflicting_edit_blocks_recovery_before_any_further_write(self):
        _, value = self.prepare_move()
        real = audit.atomic_json
        with patch.object(audit, "atomic_json", side_effect=lambda path, data: (_ for _ in ()).throw(OSError("stop"))
                          if path.name == "1-flagged.json" else real(path, data)):
            self.assertEqual(self.run_review(["a"], value)[0], 1)
        manual = self.read(2)
        manual[0]["notes"] = "External edit after interruption."
        audit.atomic_json(self.root / "2.json", manual)
        before = {p.name: p.read_bytes() for p in self.root.glob("*.json")}
        self.assertEqual(self.run_review([])[0], 1)
        self.assertEqual(before, {p.name: p.read_bytes() for p in self.root.glob("*.json")})

    def test_dry_run_has_no_api_journal_or_lock_writes(self):
        before = {p.name: p.read_bytes() for p in self.root.iterdir()}
        code, client, factories = self.run_review([], args=["1", "--dry-run"])
        self.assertEqual((code, client.calls, factories), (0, [], []))
        self.assertEqual(before, {p.name: p.read_bytes() for p in self.root.iterdir()})

    def test_interrupted_research_does_not_repeat_automatically(self):
        corpus = review.Corpus(self.root)
        token = review.context_token(corpus.context(self.original["key"]), 32768)
        journal = review.Journal(self.root / review.JOURNAL_NAME)
        journal.append({"type": "request", "fingerprint": token})
        code, client, factories = self.run_review(["q"])
        self.assertEqual((code, client.calls, factories), (0, [], []))

    def test_request_cache_prefix_is_fixed_and_variable_entry_is_after_breakpoint(self):
        first = review.request_parameters(review.Corpus(self.root).context(self.original["key"]), 32768)
        second_context = review.Corpus(self.root).context(self.original["key"])
        second_context["entry"]["text"] = "another word"
        second = review.request_parameters(second_context, 32768)
        self.assertEqual(first["input"][0], second["input"][0])
        self.assertNotEqual(first["input"][1], second["input"][1])
        self.assertEqual(first["text"], second["text"])
        self.assertEqual(first["model"], review.MODEL)
        self.assertEqual(first["prompt_cache_options"], {"mode": "explicit", "ttl": "30m"})
        self.assertEqual(first["input"][0]["content"][0]["prompt_cache_breakpoint"], {"mode": "explicit"})
        self.assertEqual(first["tool_choice"], "required")
        self.assertEqual(first["max_tool_calls"], 8)

    def test_search_failure_is_preserved_without_automatic_retries(self):
        code, client, _ = self.run_review(["q"], RuntimeError("fake-key timeout"))
        self.assertEqual(code, 0)
        self.assertEqual(len(client.calls), 1)
        journal = (self.root / review.JOURNAL_NAME).read_text(encoding="utf-8")
        self.assertNotIn("fake-key", journal)
        self.assertEqual(self.read(), [self.original])

    def test_torn_journal_tail_is_ignored_by_dry_run_and_repaired_on_resume(self):
        path = self.root / review.JOURNAL_NAME
        path.write_bytes(b'{"type":"skip","fingerprint":"old"}\n{"torn":')
        raw = path.read_bytes()
        self.assertEqual(self.run_review([], args=["1", "--dry-run"])[0], 0)
        self.assertEqual(path.read_bytes(), raw)
        self.assertEqual(self.run_review(["q"])[0], 0)
        self.assertTrue(path.read_bytes().endswith(b"\n"))

    def test_mixed_pos_move_keeps_other_senses_and_redirects_explicit_field_fix(self):
        target, value = self.prepare_move()
        retained = copy.deepcopy(self.original["senses"][0])
        retained.update(key=self.original["key"] + "-sense-007", order=7, definitionPt="Outro sentido nominal.")
        self.original["senses"].append(retained)
        old_key = self.original["senses"][0]["key"]
        self.write(1, [self.original], [flag(self.original, "partOfSpeech", old_key)])
        value = proposal(value["actions"] + [action(self.original, "set_sense", senseKey=old_key,
                                                   field="definitionPt", value="Um sentido adjetival confirmado.")])
        code, _, _ = self.run_review(["a"], value)
        self.assertEqual(code, 0)
        self.assertEqual(self.read()[0]["senses"], [retained])
        self.assertEqual(self.read()[0]["gender"], self.original["gender"])
        moved = self.read(2)[0]["senses"][1]
        self.assertEqual(moved["definitionPt"], "Um sentido adjetival confirmado.")
        self.assertEqual(moved["source"], "sense-source")
        self.assertEqual(self.read(2)[0]["senses"][0], target["senses"][0])

    def test_new_destination_can_receive_confirmed_grammar_through_pos_reference(self):
        source_key = self.original["senses"][0]["key"]
        self.write(1, [self.original], [flag(self.original, "partOfSpeech")])
        value = proposal([
            action(self.original, "move_sense", senseKey=source_key, targetPos="ADJECTIVE"),
            action(self.original, entryKey="@ADJECTIVE", field="forms", value=[
                {"form": "casas", "formKind": "INFLECTION", "gender": None, "number": "PLURAL"}]),
        ])
        code, _, _ = self.run_review(["a"], value)
        self.assertEqual(code, 0)
        self.assertEqual(self.read()[0]["key"], "pt-casa-adjective")
        self.assertEqual(self.read()[0]["forms"], [{"form": "casas", "formKind": "INFLECTION", "number": "PLURAL"}])
        self.assertEqual(self.read(suffix="-flagged"), [])

    def test_fix_for_unrelated_field_is_rejected(self):
        with self.assertRaisesRegex(audit.AuditError, "do not address"):
            self.plan(proposal([action(self.original, field="forms", value=[])]))

    def test_removal_cannot_discard_unresolved_sense(self):
        key = self.original["senses"][0]["key"]
        self.write(1, [self.original], [flag(self.original, "gender"), flag(self.original, "definitionPt", key)])
        value = proposal([action(self.original, "remove_sense", senseKey=key)], ["FIX", "UNRESOLVED"])
        with self.assertRaisesRegex(audit.AuditError, "unresolved flagged sense"):
            self.plan(value)

    def test_changed_source_invalidates_saved_research(self):
        self.assertEqual(self.run_review(["q"])[0], 0)
        manual = copy.deepcopy(self.original)
        manual["notes"] = "New context since the old research."
        self.write(1, [manual], [flag(manual)])
        code, client, _ = self.run_review(["q"])
        self.assertEqual(code, 0)
        self.assertEqual(len(client.calls), 1)

    def test_destination_edits_during_confirmation_are_not_accepted(self):
        target, value = self.prepare_move()
        def edit_then_accept(prompt):
            target["notes"] = "Edited destination."
            self.write(2, [target], [])
            return "a"
        code, _, _ = self.run_review([], value, input_fn=edit_then_accept)
        self.assertEqual(code, 1)
        self.assertEqual(self.read(), [self.original])
        self.assertEqual(self.read(2)[0]["notes"], "Edited destination.")

    def test_failed_web_search_and_missing_annotations_do_not_become_evidence(self):
        params = review.request_parameters(review.Corpus(self.root).context(self.original["key"]), 32768)
        fake = SimpleNamespace(responses=SimpleNamespace(create=lambda **kwargs: SimpleNamespace(
            id="none", output_text=json.dumps(self.fixed_gender()), status="completed",
            model_dump=lambda **kwargs: {"output": [], "usage": None})))
        result = review.research(fake, params, "fake-key")
        self.assertEqual(result["status"], "error")
        self.assertIn("web search", result["error"])

    def test_eof_and_keyboard_interrupt_never_approve(self):
        before = (self.root / "1.json").read_bytes()
        for error in (EOFError(), KeyboardInterrupt()):
            def stop(prompt):
                raise error
            code, _, _ = self.run_review([], input_fn=stop)
            self.assertEqual(code, 130)
            self.assertEqual((self.root / "1.json").read_bytes(), before)

    def test_nfc_identity_collision_is_detected_without_accent_folding(self):
        self.original["text"] = "avó"
        self.write(1, [self.original], [flag(self.original, "partOfSpeech")])
        decomposed = entry("pt-avo-adjective", "ADJECTIVE")
        decomposed["text"] = "avo\u0301"
        self.write(2, [decomposed], [])
        with self.assertRaisesRegex(audit.AuditError, "collide"):
            self.plan(proposal([action(self.original, field="partOfSpeech", value="ADJECTIVE")]))
        decomposed["text"] = "avô"
        self.write(2, [decomposed], [])
        self.plan(proposal([action(self.original, field="partOfSpeech", value="ADJECTIVE")]))

    def test_partial_approval_recovery_defers_unresolved_flags_before_commit_marker(self):
        self.write(1, [self.original], [flag(self.original), flag(self.original, "forms")])
        value = proposal(self.fixed_gender()["actions"], ["FIX", "UNRESOLVED"])
        real = review.Journal.append
        def fail_commit(journal, record):
            if record["type"] == "applied":
                raise OSError("simulated commit marker failure")
            real(journal, record)
        with patch.object(review.Journal, "append", fail_commit):
            self.assertEqual(self.run_review(["a"], value)[0], 1)
        code, client, factories = self.run_review([])
        self.assertEqual((code, client.calls, factories), (0, [], []))
        self.assertEqual(self.read()[0]["gender"], "FEMININE")
        self.assertEqual(self.read(suffix="-flagged"), [flag(self.original, "forms")])

    def test_stale_flag_for_removed_entry_requires_acceptance_without_api(self):
        removed = entry("pt-deleted-noun")
        self.write(1, [self.original], [flag(removed, "senses", removed["senses"][0]["key"])])
        before = (self.root / "1.json").read_bytes()
        code, client, factories = self.run_review(["s"])
        self.assertEqual((code, client.calls, factories), (0, [], []))
        self.assertTrue(self.read(suffix="-flagged"))
        code, client, factories = self.run_review(["a"], args=["1", "--revisit-skipped"])
        self.assertEqual((code, client.calls, factories), (0, [], []))
        self.assertEqual(self.read(suffix="-flagged"), [])
        self.assertEqual((self.root / "1.json").read_bytes(), before)

    def test_stale_sense_flag_cleanup_retains_valid_flags_for_later_review(self):
        valid = flag(self.original)
        stale = flag(self.original, "senses", self.original["key"] + "-sense-999")
        self.write(1, [self.original], [valid, stale])
        code, client, factories = self.run_review(["a"])
        self.assertEqual((code, client.calls, factories), (0, [], []))
        self.assertEqual(self.read(suffix="-flagged"), [valid])
        code, client, _ = self.run_review(["a"])
        self.assertEqual(code, 0)
        self.assertEqual(len(client.calls), 1)

    def test_wrong_file_flag_is_not_offered_for_obsolete_removal(self):
        self.write(1, [], [flag(self.original)])
        self.write(2, [self.original], [])
        code, client, factories = self.run_review(["a", "q"])
        self.assertEqual((code, client.calls, factories), (0, [], []))
        self.assertEqual(self.read(suffix="-flagged"), [flag(self.original)])

    def test_stale_flag_dry_run_does_not_write_or_call(self):
        removed = entry("pt-removed-noun")
        self.write(1, [], [flag(removed)])
        before = {p.name: p.read_bytes() for p in self.root.iterdir()}
        code, client, factories = self.run_review([], args=["1", "--dry-run"])
        self.assertEqual((code, client.calls, factories), (0, [], []))
        self.assertEqual(before, {p.name: p.read_bytes() for p in self.root.iterdir()})
        self.assertIn('"type":"stale_flag_preview"', self.output[0])

    def test_duplicate_ids_skip_only_ambiguous_lemmas_without_research_or_changes(self):
        duplicate = entry("pt-casa-adjective", "ADJECTIVE")
        self.write(2, [duplicate], [flag(duplicate)])
        self.write(3, [duplicate], [])
        original_bytes = {p.name: p.read_bytes() for p in self.root.glob("*.json")}
        code, client, factories = self.run_review([], args=["1-3"])
        self.assertEqual((code, client.calls, factories), (0, [], []))
        self.assertEqual(original_bytes, {p.name: p.read_bytes() for p in self.root.glob("*.json")})
        self.assertTrue(any("data_conflicts" in line for line in self.output))
        other = entry("pt-outro-noun")
        other["text"] = "outro"
        self.write(4, [other], [flag(other)])
        code, client, _ = self.run_review(["a"], proposal([action(other, field="gender", value="FEMININE")]), args=["4"])
        self.assertEqual(code, 0)
        self.assertEqual(len(client.calls), 1)
        self.assertEqual(self.read(4)[0]["gender"], "FEMININE")

    def test_scoped_pos_flag_can_authorize_whole_entry_reclassification(self):
        self.write(1, [self.original], [flag(self.original, "partOfSpeech", self.original["senses"][0]["key"])])
        code, _, _ = self.run_review(["a"], proposal([action(self.original, field="partOfSpeech", value="PREPOSITION")]))
        self.assertEqual(code, 0)
        self.assertEqual(self.read()[0]["partOfSpeech"], "PREPOSITION")

    def test_scoped_unresolved_pos_prevents_whole_entry_reclassification(self):
        self.write(1, [self.original], [flag(self.original, "senses"),
                   flag(self.original, "partOfSpeech", self.original["senses"][0]["key"])])
        with self.assertRaisesRegex(audit.AuditError, "unresolved flagged value"):
            self.plan(proposal([action(self.original, field="partOfSpeech", value="PREPOSITION")], ["FIX", "UNRESOLVED"]))

    def test_final_structured_message_is_used_instead_of_research_preamble(self):
        value = self.fixed_gender()
        raw = {"output": [
            {"type": "message", "content": [{"type": "output_text", "text": "Researching the dictionary..."}]},
            {"type": "web_search_call", "status": "completed", "action": {"type": "search", "sources": [{"url": URL}]}},
            {"type": "message", "content": [{"type": "output_text", "text": json.dumps(value)}]},
        ]}
        client = SimpleNamespace(responses=SimpleNamespace(create=lambda **kwargs: SimpleNamespace(
            id="preamble", output_text="Researching the dictionary..." + json.dumps(value), status="completed",
            model_dump=lambda **kwargs: raw)))
        result = review.research(client, {}, "fake-key")
        self.assertEqual(result["status"], "ok")
        self.assertEqual(result["proposal"], value)

    def test_moved_sense_appends_after_existing_senses_without_explicit_orders(self):
        target, value = self.prepare_move()
        target["senses"][0].pop("order")
        second = copy.deepcopy(target["senses"][0])
        second["key"] = target["key"] + "-sense-002"
        target["senses"].append(second)
        self.write(2, [target], [])
        code, _, _ = self.run_review(["a"], value)
        self.assertEqual(code, 0)
        after = self.read(2)[0]["senses"]
        self.assertEqual(after[:2], target["senses"])
        self.assertEqual(after[2]["order"], 3)

    def no_keyboard(self, prompt):
        self.fail("Auto-accept must never read keyboard input: " + prompt)

    def test_auto_accept_applies_valid_proposal_and_marks_journal(self):
        code, client, _ = self.run_review([], args=["1", "--auto-accept"], input_fn=self.no_keyboard)
        self.assertEqual(code, 0)
        self.assertEqual(len(client.calls), 1)
        self.assertEqual(self.read()[0]["gender"], "FEMININE")
        self.assertEqual(self.read(suffix="-flagged"), [])
        intent = next(r for r in review.Journal(self.root / review.JOURNAL_NAME).records if r["type"] == "approved")
        self.assertEqual(intent["approval_mode"], "auto")

    def test_auto_accept_keep_clears_flag_without_changing_entry(self):
        before = (self.root / "1.json").read_bytes()
        code, _, _ = self.run_review([], proposal(), args=["1", "--auto-accept"], input_fn=self.no_keyboard)
        self.assertEqual(code, 0)
        self.assertEqual((self.root / "1.json").read_bytes(), before)
        self.assertEqual(self.read(suffix="-flagged"), [])

    def test_auto_accept_skips_all_unresolved_and_does_not_repeat(self):
        before = {p.name: p.read_bytes() for p in self.root.glob("*.json")}
        code, _, _ = self.run_review([], proposal(verdicts=["UNRESOLVED"]),
            args=["1", "--auto-accept"], input_fn=self.no_keyboard)
        self.assertEqual(code, 0)
        self.assertEqual(before, {p.name: p.read_bytes() for p in self.root.glob("*.json")})
        journal = review.Journal(self.root / review.JOURNAL_NAME)
        self.assertFalse(any(r["type"] == "approved" for r in journal.records))
        self.assertEqual(next(r for r in journal.records if r["type"] == "skip")["approval_mode"], "auto")
        code, client, factories = self.run_review([], args=["1", "--auto-accept"], input_fn=self.no_keyboard)
        self.assertEqual((code, client.calls, factories), (0, [], []))

    def test_auto_accept_skips_invalid_proposals_without_editing_or_retrying(self):
        value = self.fixed_gender()
        value["sources"][0]["url"] = "https://example.com/unverified"
        code, client, _ = self.run_review([], value, args=["1", "--auto-accept"], input_fn=self.no_keyboard)
        self.assertEqual(code, 0)
        self.assertEqual(len(client.calls), 1)
        self.assertEqual(self.read(), [self.original])
        self.assertEqual(self.read(suffix="-flagged"), [flag(self.original)])
        self.assertFalse(any(r["type"] == "approved" for r in review.Journal(self.root / review.JOURNAL_NAME).records))

    def test_auto_accept_skips_research_errors_without_retrying(self):
        code, client, _ = self.run_review([], RuntimeError("timed out"),
            args=["1", "--auto-accept"], input_fn=self.no_keyboard)
        self.assertEqual(code, 0)
        self.assertEqual(len(client.calls), 1)
        self.assertEqual(self.read(), [self.original])
        self.assertEqual(self.read(suffix="-flagged"), [flag(self.original)])

    def test_auto_accept_includes_cross_file_move_and_empty_entry_removal(self):
        target, value = self.prepare_move()
        code, _, _ = self.run_review([], value, args=["1", "--auto-accept"], input_fn=self.no_keyboard)
        self.assertEqual(code, 0)
        self.assertEqual(self.read(), [])
        self.assertEqual(self.read(2)[0]["senses"][0], target["senses"][0])
        self.assertEqual(len(self.read(2)[0]["senses"]), 2)
        intent = next(r for r in review.Journal(self.root / review.JOURNAL_NAME).records if r["type"] == "approved")
        self.assertEqual(intent["approval_mode"], "auto")
        self.assertEqual(intent["files"][0]["updates"][0]["before"], self.original)

    def test_auto_accept_reuses_saved_proposal_without_new_call(self):
        self.assertEqual(self.run_review(["q"])[0], 0)
        code, client, factories = self.run_review([], args=["1", "--auto-accept"], input_fn=self.no_keyboard)
        self.assertEqual((code, client.calls, factories), (0, [], []))
        self.assertEqual(self.read()[0]["gender"], "FEMININE")

    def test_auto_accept_obsolete_flag_cleanup_and_wrong_file_skip(self):
        removed = entry("pt-removed-noun")
        self.write(1, [self.original], [flag(removed)])
        code, client, factories = self.run_review([], args=["1", "--auto-accept"], input_fn=self.no_keyboard)
        self.assertEqual((code, client.calls, factories), (0, [], []))
        self.assertEqual(self.read(suffix="-flagged"), [])
        self.assertEqual(self.read(), [self.original])
        self.write(1, [], [flag(self.original)])
        self.write(2, [self.original], [])
        code, client, factories = self.run_review([], args=["1", "--auto-accept"], input_fn=self.no_keyboard)
        self.assertEqual((code, client.calls, factories), (0, [], []))
        self.assertEqual(self.read(suffix="-flagged"), [flag(self.original)])

    def test_auto_accept_dry_run_is_still_read_only(self):
        before = {p.name: p.read_bytes() for p in self.root.iterdir()}
        code, client, factories = self.run_review([], args=["1", "--auto-accept", "--dry-run"], input_fn=self.no_keyboard)
        self.assertEqual((code, client.calls, factories), (0, [], []))
        self.assertEqual(before, {p.name: p.read_bytes() for p in self.root.iterdir()})

    def test_auto_accept_advances_after_skip_and_respects_limit(self):
        other = entry("pt-outro-noun")
        other["text"] = "outro"
        self.write(1, [self.original, other], [flag(self.original), flag(other)])
        def respond(params):
            current = json.loads(params["input"][1]["content"])["entry"]
            if current["key"] == self.original["key"]:
                return proposal(verdicts=["UNRESOLVED"])
            return proposal([action(other, field="gender", value="FEMININE")])
        code, client, _ = self.run_review([], respond, args=["1", "--auto-accept", "--limit", "1"], input_fn=self.no_keyboard)
        self.assertEqual(code, 0)
        self.assertEqual(len(client.calls), 1)
        self.assertEqual(self.read()[1]["gender"], "MASCULINE")
        code, client, _ = self.run_review([], respond, args=["1", "--auto-accept"], input_fn=self.no_keyboard)
        self.assertEqual(code, 0)
        self.assertEqual(len(client.calls), 1)
        self.assertEqual(self.read()[1]["gender"], "FEMININE")
        self.assertEqual(self.read(suffix="-flagged"), [flag(self.original)])

    def test_auto_accept_partial_proposal_keeps_unresolved_fields_and_flags(self):
        records = [flag(self.original), flag(self.original, "forms")]
        self.write(1, [self.original], records)
        value = proposal(self.fixed_gender()["actions"], ["FIX", "UNRESOLVED"])
        code, _, _ = self.run_review([], value, args=["1", "--auto-accept"], input_fn=self.no_keyboard)
        self.assertEqual(code, 0)
        self.assertEqual(self.read()[0]["gender"], "FEMININE")
        self.assertEqual(self.read()[0]["forms"], self.original["forms"])
        self.assertEqual(self.read(suffix="-flagged"), [records[1]])


if __name__ == "__main__":
    unittest.main()
