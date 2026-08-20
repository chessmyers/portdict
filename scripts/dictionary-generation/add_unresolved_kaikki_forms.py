#!/usr/bin/env python3
"""Attach unresolved Kaikki form-of entries to their parent lexemes."""

from __future__ import annotations

import argparse
import json
import os
import unicodedata
import uuid
from collections import defaultdict
from pathlib import Path
from typing import Any, Sequence


SCRIPT_DIR = Path(__file__).resolve().parent
OUTPUT_DIR = SCRIPT_DIR / "output"
FIRST_PASS_DIR = OUTPUT_DIR / "first_pass_converted_filtered_kaikki_defns"
SECOND_PASS_DIR = OUTPUT_DIR / "second_pass_adding_unresolved_kaikki_words"

SOURCE_REPORT_PATH = (
    FIRST_PASS_DIR / "kaikki-filtered-portuguese-dictionary.report.json"
)
DICTIONARY_PATH = (
    SECOND_PASS_DIR
    / "kaikki-filtered-portuguese-dictionary-with-unresolved-forms.json"
)
OUTPUT_REPORT_PATH = (
    SECOND_PASS_DIR
    / "kaikki-filtered-portuguese-dictionary-with-unresolved-forms.report.json"
)

FormIndex = dict[tuple[str, str], dict[int, set[str]]]


def normalize_identity(value: str) -> str:
    """Normalize casing and Unicode composition without removing accents."""

    return unicodedata.normalize("NFC", value.strip()).casefold()


def parse_args(argv: Sequence[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description=(
            "Add unresolved Kaikki targets to lexemes containing their parent "
            "as a form or conjugation."
        )
    )
    parser.add_argument("--source-report", type=Path, default=SOURCE_REPORT_PATH)
    parser.add_argument("--dictionary", type=Path, default=DICTIONARY_PATH)
    parser.add_argument("--report", type=Path, default=OUTPUT_REPORT_PATH)
    return parser.parse_args(argv)


def read_json_object(path: Path) -> dict[str, Any]:
    with path.open("r", encoding="utf-8-sig") as handle:
        value = json.load(handle)
    if not isinstance(value, dict):
        raise ValueError(f"Expected a JSON object in {path}")
    return value


def atomic_write_json(path: Path, value: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_name(f".{path.name}.{uuid.uuid4().hex}.tmp")
    try:
        with temporary.open("w", encoding="utf-8", newline="\n") as handle:
            json.dump(value, handle, ensure_ascii=False, indent=2)
            handle.write("\n")
            handle.flush()
            os.fsync(handle.fileno())
        os.replace(temporary, path)
    finally:
        if temporary.exists():
            temporary.unlink()


def _require_string(value: Any, path: str) -> str:
    if not isinstance(value, str) or not value.strip():
        raise ValueError(f"{path} must be a non-empty string")
    return value.strip()


def _surface_locations(lexeme: dict[str, Any]) -> dict[str, set[str]]:
    locations: dict[str, set[str]] = defaultdict(set)
    for field in ("forms", "conjugations"):
        entries = lexeme.get(field, [])
        if not isinstance(entries, list):
            raise ValueError(f"Lexeme {lexeme.get('key')!r} field {field!r} must be a list")
        for entry in entries:
            if not isinstance(entry, dict):
                raise ValueError(
                    f"Lexeme {lexeme.get('key')!r} field {field!r} contains a non-object"
                )
            form = entry.get("form")
            if isinstance(form, str) and form.strip():
                locations[normalize_identity(form)].add(field)
    return locations


def _build_form_index(lexemes: list[dict[str, Any]]) -> FormIndex:
    index: FormIndex = defaultdict(dict)
    for lexeme_index, lexeme in enumerate(lexemes):
        part_of_speech = _require_string(
            lexeme.get("partOfSpeech"),
            f"lexemes[{lexeme_index}].partOfSpeech",
        )
        for form_identity, fields in _surface_locations(lexeme).items():
            index[(form_identity, part_of_speech)][lexeme_index] = set(fields)
    return index


def _target_already_present(lexeme: dict[str, Any], target_identity: str) -> bool:
    text = lexeme.get("text")
    if isinstance(text, str) and normalize_identity(text) == target_identity:
        return True
    return target_identity in _surface_locations(lexeme)


def _add_target_form(lexeme: dict[str, Any], target: str) -> None:
    forms = lexeme.get("forms")
    if forms is None:
        forms = []
        lexeme["forms"] = forms
    if not isinstance(forms, list):
        raise ValueError(f"Lexeme {lexeme.get('key')!r} field 'forms' must be a list")

    forms.append({"form": target})
    forms.sort(
        key=lambda entry: (
            normalize_identity(_require_string(entry.get("form"), "forms[].form")),
            entry["form"],
        )
    )


def _validated_references(source_report: dict[str, Any]) -> list[dict[str, str]]:
    raw_references = source_report.get("unresolvedFormOfReferences")
    if not isinstance(raw_references, list):
        raise ValueError(
            "Source report field 'unresolvedFormOfReferences' must be a list"
        )

    references: list[dict[str, str]] = []
    for index, reference in enumerate(raw_references):
        if not isinstance(reference, dict):
            raise ValueError(
                f"unresolvedFormOfReferences[{index}] must be an object"
            )
        references.append(
            {
                "target": _require_string(
                    reference.get("target"),
                    f"unresolvedFormOfReferences[{index}].target",
                ),
                "parent": _require_string(
                    reference.get("parent"),
                    f"unresolvedFormOfReferences[{index}].parent",
                ),
                "partOfSpeech": _require_string(
                    reference.get("partOfSpeech"),
                    f"unresolvedFormOfReferences[{index}].partOfSpeech",
                ),
            }
        )
    return references


def add_unresolved_forms(
    dataset: dict[str, Any], source_report: dict[str, Any]
) -> dict[str, list[dict[str, Any]]]:
    """Mutate the dataset and report references resolved to matching lexemes."""

    raw_lexemes = dataset.get("lexemes")
    if not isinstance(raw_lexemes, list) or not all(
        isinstance(lexeme, dict) for lexeme in raw_lexemes
    ):
        raise ValueError("Dictionary field 'lexemes' must be a list of objects")
    lexemes: list[dict[str, Any]] = raw_lexemes
    references = _validated_references(source_report)
    form_index = _build_form_index(lexemes)

    pending = list(enumerate(references))
    resolved_by_index: dict[int, dict[str, Any]] = {}

    while pending:
        next_pending: list[tuple[int, dict[str, str]]] = []
        resolved_this_pass = 0

        for reference_index, reference in pending:
            target = reference["target"]
            target_identity = normalize_identity(target)
            lookup_key = (
                normalize_identity(reference["parent"]),
                reference["partOfSpeech"],
            )
            matches = form_index.get(lookup_key)
            if not matches:
                next_pending.append((reference_index, reference))
                continue

            matched_lexemes: list[dict[str, Any]] = []
            for lexeme_index in sorted(matches):
                lexeme = lexemes[lexeme_index]
                already_present = _target_already_present(lexeme, target_identity)
                if not already_present:
                    _add_target_form(lexeme, target)
                    form_index.setdefault(
                        (target_identity, reference["partOfSpeech"]), {}
                    ).setdefault(lexeme_index, set()).add("forms")

                matched_lexemes.append(
                    {
                        "key": _require_string(
                            lexeme.get("key"), f"lexemes[{lexeme_index}].key"
                        ),
                        "text": _require_string(
                            lexeme.get("text"), f"lexemes[{lexeme_index}].text"
                        ),
                        "parentFoundIn": sorted(matches[lexeme_index]),
                        "targetAction": (
                            "already-present" if already_present else "added"
                        ),
                    }
                )

            resolved_by_index[reference_index] = {
                **reference,
                "matchedLexemes": matched_lexemes,
            }
            resolved_this_pass += 1

        if resolved_this_pass == 0:
            pending = next_pending
            break
        pending = next_pending

    return {
        "addedForms": [
            resolved_by_index[index] for index in sorted(resolved_by_index)
        ],
        "notAddedForms": [
            {
                **reference,
                "reason": (
                    "No form or conjugation with the same partOfSpeech matched "
                    "the parent."
                ),
            }
            for _, reference in pending
        ],
    }


def main(argv: Sequence[str] | None = None) -> int:
    args = parse_args(argv)
    if not args.source_report.is_file():
        raise FileNotFoundError(f"Source report does not exist: {args.source_report}")
    if not args.dictionary.is_file():
        raise FileNotFoundError(f"Dictionary does not exist: {args.dictionary}")

    source_report = read_json_object(args.source_report)
    dataset = read_json_object(args.dictionary)
    report = add_unresolved_forms(dataset, source_report)

    atomic_write_json(args.dictionary, dataset)
    atomic_write_json(args.report, report)
    print(
        f"Resolved {len(report['addedForms']):,} unresolved form references; "
        f"{len(report['notAddedForms']):,} remain"
    )
    print(f"Updated dictionary at {args.dictionary}")
    print(f"Wrote resolution report to {args.report}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
