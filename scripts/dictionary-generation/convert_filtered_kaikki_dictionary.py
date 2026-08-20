#!/usr/bin/env python3
"""Convert a filtered Portuguese vocabulary using a local Kaikki extract.

The filtered word list is authoritative. A first JSONL pass identifies target
headwords and target forms plus their canonical parents. A second pass builds
only those selected lexemes, so parent entries may occur on either side of a
form entry without loading the complete extract into memory.

The emitted objects follow the repository's schema-v2 field layout. Kaikki's
Portuguese glosses become ``definitionPt``; available English translations and
bilingual examples are normalized at the sense level. Missing English
definitions or example translations remain explicit enrichment gaps, so a
candidate file may still require enrichment before Prisma import.
"""

from __future__ import annotations

import argparse
import json
import os
import uuid
from collections import Counter, defaultdict
from collections.abc import KeysView
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Sequence

import convert_kaikki_dictionary as kaikki

SCRIPT_DIR = Path(__file__).resolve().parent
INPUT_DIR = SCRIPT_DIR / "input"
PORTUGUESE_INPUT_DIR = INPUT_DIR / "portuguese"
OUTPUT_DIR = SCRIPT_DIR / "output"

TARGET_WORDS_PATH = (
    PORTUGUESE_INPUT_DIR / "portuguese-words.filtered.have-kaikki-definitions.txt"
)
KAIKKI_JSONL_PATH = PORTUGUESE_INPUT_DIR / "pt-extract.jsonl"
OUTPUT_PATH = OUTPUT_DIR / "kaikki-filtered-portuguese-dictionary.json"
REPORT_PATH = OUTPUT_DIR / "kaikki-filtered-portuguese-dictionary.report.json"

SOURCE_ID = "kaikki-filtered-ptwiktionary-v1"

Identity = tuple[str, str]


@dataclass(frozen=True)
class TargetVocabulary:
    words: list[str]
    display_by_identity: dict[str, str]
    order_by_identity: dict[str, int]

    @property
    def identities(self) -> KeysView[str]:
        return self.display_by_identity.keys()


@dataclass(frozen=True)
class FormReference:
    surface_identity: str
    parent_identity: Identity
    parent_text: str
    source: str


@dataclass
class Selection:
    available_headwords: set[Identity]
    canonical_texts: dict[Identity, str]
    direct_headwords: dict[str, set[Identity]]
    resolved_form_parents: dict[str, set[Identity]]
    selected_identities: set[Identity]
    identity_ranks: dict[Identity, int]
    dependency_identities: set[Identity]
    skipped_parts_of_speech: Counter[str]
    targets_with_unsupported_records: set[str]
    unresolved_form_references: list[dict[str, str]]
    first_pass_records: int
    first_pass_portuguese_records: int


@dataclass(frozen=True)
class PendingForm:
    parent_identity: Identity
    form: str
    description: str | None
    conjugation: tuple[tuple[str, str], ...] | None


def parse_args(argv: Sequence[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description=(
            "Convert only the authoritative filtered Portuguese vocabulary "
            "from a local Kaikki/Wiktextract JSONL extract."
        )
    )
    parser.add_argument("--targets", type=Path, default=TARGET_WORDS_PATH)
    parser.add_argument("--kaikki", type=Path, default=KAIKKI_JSONL_PATH)
    parser.add_argument("--output", type=Path, default=OUTPUT_PATH)
    parser.add_argument("--report", type=Path, default=REPORT_PATH)
    return parser.parse_args(argv)


def read_target_vocabulary(path: Path) -> TargetVocabulary:
    words: list[str] = []
    display_by_identity: dict[str, str] = {}
    order_by_identity: dict[str, int] = {}

    with path.open("r", encoding="utf-8-sig") as handle:
        for raw_line in handle:
            word = raw_line.strip()
            if not word:
                continue
            words.append(word)
            identity = kaikki.normalize_identity(word)
            if identity not in display_by_identity:
                display_by_identity[identity] = word
                order_by_identity[identity] = len(words) - 1

    return TargetVocabulary(words, display_by_identity, order_by_identity)


def _has_headword_definition(entry: dict[str, Any]) -> bool:
    return any(
        isinstance(sense, dict)
        and not kaikki._is_form_of_sense(sense)
        and bool(kaikki._sense_definition(sense))
        for sense in entry.get("senses") or []
    )


def _choose_canonical_text(
    canonical_texts: dict[Identity, str], identity: Identity, word: str
) -> None:
    current = canonical_texts.get(identity)
    if current is None or (word.casefold(), word) < (current.casefold(), current):
        canonical_texts[identity] = word


def _iter_top_level_form_words(entry: dict[str, Any]):
    forms = entry.get("forms")
    if not isinstance(forms, list):
        return

    for form_entry in forms:
        if not isinstance(form_entry, dict):
            continue
        tags = {tag.casefold() for tag in kaikki._string_list(form_entry.get("tags"))}
        form = form_entry.get("form")
        if (
            "canonical" in tags
            or not isinstance(form, str)
            or not form.strip()
            or form.strip() in kaikki.SKIPPED_FORM_VALUES
        ):
            continue
        yield form.strip()


def _add_form_reference(
    references: dict[str, dict[tuple[Identity, str], FormReference]],
    surface_identity: str,
    parent_identity: Identity,
    parent_text: str,
    source: str,
) -> None:
    if surface_identity == parent_identity[0]:
        return
    reference = FormReference(
        surface_identity=surface_identity,
        parent_identity=parent_identity,
        parent_text=parent_text,
        source=source,
    )
    references[surface_identity].setdefault((parent_identity, source), reference)


def select_lexemes(targets: TargetVocabulary, kaikki_path: Path) -> Selection:
    target_identities = targets.identities
    available_headwords: set[Identity] = set()
    canonical_texts: dict[Identity, str] = {}
    direct_headwords: dict[str, set[Identity]] = defaultdict(set)
    form_references: dict[str, dict[tuple[Identity, str], FormReference]] = defaultdict(
        dict
    )
    skipped_parts_of_speech: Counter[str] = Counter()
    targets_with_unsupported_records: set[str] = set()
    first_pass_records = 0
    first_pass_portuguese_records = 0

    for _, entry in kaikki.iter_jsonl(kaikki_path):
        first_pass_records += 1
        if entry.get("lang_code") != "pt":
            continue
        first_pass_portuguese_records += 1

        word = entry.get("word")
        if not isinstance(word, str) or not word.strip():
            continue
        word = word.strip()
        word_identity = kaikki.normalize_identity(word)

        source_pos = entry.get("pos")
        part_of_speech = kaikki.PART_OF_SPEECH_MAP.get(source_pos)
        if not part_of_speech:
            if word_identity in target_identities:
                skipped_name = source_pos if isinstance(source_pos, str) else "missing"
                skipped_parts_of_speech[skipped_name] += 1
                targets_with_unsupported_records.add(word_identity)
            continue

        identity = (word_identity, part_of_speech)
        has_headword_definition = _has_headword_definition(entry)
        if has_headword_definition:
            available_headwords.add(identity)
            _choose_canonical_text(canonical_texts, identity, word)
            if word_identity in target_identities:
                direct_headwords[word_identity].add(identity)

            for form in _iter_top_level_form_words(entry):
                form_identity = kaikki.normalize_identity(form)
                if form_identity in target_identities:
                    _add_form_reference(
                        form_references,
                        form_identity,
                        identity,
                        word,
                        "top-level-form",
                    )

        if word_identity not in target_identities:
            continue
        for parent_text in kaikki.extract_form_targets(entry):
            parent_identity = (
                kaikki.normalize_identity(parent_text),
                part_of_speech,
            )
            _add_form_reference(
                form_references,
                word_identity,
                parent_identity,
                parent_text,
                "form-of",
            )

    resolved_form_parents: dict[str, set[Identity]] = defaultdict(set)
    unresolved_form_references: list[dict[str, str]] = []
    unresolved_seen: set[tuple[str, Identity]] = set()

    for surface_identity in targets.display_by_identity:
        for reference in form_references.get(surface_identity, {}).values():
            if reference.parent_identity in available_headwords:
                resolved_form_parents[surface_identity].add(reference.parent_identity)
                continue
            if reference.source != "form-of":
                continue
            unresolved_key = (surface_identity, reference.parent_identity)
            if unresolved_key in unresolved_seen:
                continue
            unresolved_seen.add(unresolved_key)
            unresolved_form_references.append(
                {
                    "target": targets.display_by_identity[surface_identity],
                    "parent": reference.parent_text,
                    "partOfSpeech": reference.parent_identity[1],
                }
            )

    selected_identities = (
        set().union(*direct_headwords.values()) if direct_headwords else set()
    )
    dependency_identities: set[Identity] = set()
    identity_ranks: dict[Identity, int] = {}

    for surface_identity, target_order in targets.order_by_identity.items():
        for identity in sorted(
            direct_headwords.get(surface_identity, set())
            | resolved_form_parents.get(surface_identity, set())
        ):
            selected_identities.add(identity)
            identity_ranks[identity] = min(
                identity_ranks.get(identity, target_order), target_order
            )
        for identity in resolved_form_parents.get(surface_identity, set()):
            if identity[0] not in target_identities:
                dependency_identities.add(identity)

    return Selection(
        available_headwords=available_headwords,
        canonical_texts=canonical_texts,
        direct_headwords=dict(direct_headwords),
        resolved_form_parents=dict(resolved_form_parents),
        selected_identities=selected_identities,
        identity_ranks=identity_ranks,
        dependency_identities=dependency_identities,
        skipped_parts_of_speech=skipped_parts_of_speech,
        targets_with_unsupported_records=targets_with_unsupported_records,
        unresolved_form_references=unresolved_form_references,
        first_pass_records=first_pass_records,
        first_pass_portuguese_records=first_pass_portuguese_records,
    )


def _conjugation_from_form_of_entry(
    entry: dict[str, Any], form: str
) -> dict[str, Any] | None:
    tags = set(kaikki._entry_tags(entry))
    for sense in entry.get("senses") or []:
        if isinstance(sense, dict) and kaikki._is_form_of_sense(sense):
            tags.update(kaikki._sense_tags(sense))
    return kaikki.conjugation_from_form({"form": form, "tags": sorted(tags)})


def _freeze_conjugation(
    conjugation: dict[str, Any] | None,
) -> tuple[tuple[str, str], ...] | None:
    if not conjugation:
        return None
    return tuple(sorted((key, value) for key, value in conjugation.items()))


def _thaw_conjugation(
    conjugation: tuple[tuple[str, str], ...] | None,
) -> dict[str, str] | None:
    return dict(conjugation) if conjugation else None


def _pending_sort_key(pending: PendingForm) -> tuple[Any, ...]:
    conjugation = _thaw_conjugation(pending.conjugation) or {}
    return (
        pending.parent_identity,
        kaikki.normalize_identity(pending.form),
        pending.form,
        conjugation.get("mood", ""),
        conjugation.get("tense", ""),
        conjugation.get("person", ""),
        conjugation.get("number", ""),
        pending.description or "",
    )


def _attach_pending_form(
    builder: dict[str, Any], pending: PendingForm, stats: Counter[str]
) -> None:
    conjugation = _thaw_conjugation(pending.conjugation)
    form_identity = kaikki.normalize_identity(pending.form)
    if conjugation and builder["partOfSpeech"] == "VERB":
        if any(
            kaikki.normalize_identity(existing["form"]) == form_identity
            for existing in builder["conjugations"].values()
        ):
            return
        if pending.description:
            conjugation["description"] = pending.description
        key = (
            conjugation["mood"],
            conjugation["tense"],
            conjugation.get("person"),
            conjugation.get("number"),
            form_identity,
        )
        if key not in builder["conjugations"]:
            builder["conjugations"][key] = conjugation
            stats["conjugations"] += 1
        return

    before = len(builder["forms"])
    kaikki.add_form(builder, pending.form, pending.description)
    if len(builder["forms"]) > before:
        stats["searchForms"] += 1


def materialize_selected_lexemes(
    targets: TargetVocabulary,
    kaikki_path: Path,
    selection: Selection,
) -> tuple[dict[Identity, dict[str, Any]], Counter[str], int, int]:
    builders: dict[Identity, dict[str, Any]] = {}
    pending_forms: set[PendingForm] = set()
    stats: Counter[str] = Counter()
    second_pass_records = 0
    second_pass_portuguese_records = 0

    for _, entry in kaikki.iter_jsonl(kaikki_path):
        second_pass_records += 1
        if entry.get("lang_code") != "pt":
            continue
        second_pass_portuguese_records += 1

        word = entry.get("word")
        if not isinstance(word, str) or not word.strip():
            continue
        word = word.strip()
        word_identity = kaikki.normalize_identity(word)
        part_of_speech = kaikki.PART_OF_SPEECH_MAP.get(entry.get("pos"))
        if not part_of_speech:
            continue
        identity = (word_identity, part_of_speech)

        if identity in selection.selected_identities and not kaikki.is_form_of_entry(
            entry
        ):
            builder = builders.setdefault(
                identity,
                kaikki.new_builder(
                    selection.canonical_texts.get(identity, word),
                    part_of_speech,
                    kaikki.extract_gender(entry, part_of_speech),
                    kaikki.extract_is_irregular(entry, part_of_speech),
                    kaikki.extract_usage_region(entry),
                ),
            )
            if not builder.get("gender"):
                builder["gender"] = kaikki.extract_gender(
                    entry, part_of_speech
                )
            if builder.get("isIrregular") is None:
                builder["isIrregular"] = kaikki.extract_is_irregular(
                    entry, part_of_speech
                )
            if builder.get("usageRegion") is None:
                builder["usageRegion"] = kaikki.extract_usage_region(entry)
            kaikki.add_senses(builder, entry, stats)
            kaikki.add_top_level_forms(builder, entry, stats)

        resolved_parents = selection.resolved_form_parents.get(word_identity)
        if not resolved_parents:
            continue
        description = kaikki.extract_form_description(entry)
        conjugation = _conjugation_from_form_of_entry(entry, word)
        for parent_text in kaikki.extract_form_targets(entry):
            parent_identity = (
                kaikki.normalize_identity(parent_text),
                part_of_speech,
            )
            if parent_identity not in resolved_parents:
                continue
            pending_forms.add(
                PendingForm(
                    parent_identity=parent_identity,
                    form=word,
                    description=description,
                    conjugation=_freeze_conjugation(conjugation),
                )
            )

    for pending in sorted(pending_forms, key=_pending_sort_key):
        builder = builders.get(pending.parent_identity)
        if builder:
            _attach_pending_form(builder, pending, stats)

    return builders, stats, second_pass_records, second_pass_portuguese_records


def _ordered_identities(
    builders: dict[Identity, dict[str, Any]], selection: Selection
) -> list[Identity]:
    return sorted(
        builders,
        key=lambda identity: (
            selection.identity_ranks.get(identity, len(selection.identity_ranks)),
            kaikki.PART_OF_SPEECH_ORDER.get(identity[1], 999),
            identity[0],
            kaikki.normalize_key_component(builders[identity]["text"]),
        ),
    )


def _source_metadata() -> dict[str, Any]:
    return {
        "sourceId": SOURCE_ID,
        "name": "Filtered Portuguese Wiktionary via Kaikki/Wiktextract",
        "url": "https://kaikki.org/ptwiktionary/",
        "license": "CC BY-SA 4.0 and GFDL",
        "attribution": (
            "Portuguese Wiktionary data extracted by Wiktextract and distributed "
            "by Kaikki.org. Glosses remain in Portuguese; content is unreviewed."
        ),
        "confidence": 60,
        "sourceQuality": 55,
        "isManualOverride": False,
    }


def _build_report(
    targets: TargetVocabulary,
    selection: Selection,
    lexemes: list[dict[str, Any]],
    stats: Counter[str],
    second_pass_records: int,
    second_pass_portuguese_records: int,
) -> dict[str, Any]:
    headword_targets = {
        identity
        for identity, analyses in selection.direct_headwords.items()
        if analyses
    }
    form_targets = {
        identity
        for identity, parents in selection.resolved_form_parents.items()
        if parents
    }
    both_targets = headword_targets & form_targets
    resolved_targets = headword_targets | form_targets
    unsupported_identities = (
        selection.targets_with_unsupported_records - resolved_targets
    )
    unresolved_identities = (
        targets.identities - resolved_targets - unsupported_identities
    )

    sense_count = sum(len(lexeme.get("senses", [])) for lexeme in lexemes)
    form_count = sum(len(lexeme.get("forms", [])) for lexeme in lexemes)
    conjugation_count = sum(len(lexeme.get("conjugations", [])) for lexeme in lexemes)
    verb_irregularity_gaps = sum(
        lexeme["partOfSpeech"] == "VERB" and "isIrregular" not in lexeme
        for lexeme in lexemes
    )

    counts = {
        "inputTargets": len(targets.words),
        "uniqueNormalizedTargets": len(targets.identities),
        "resolvedUniqueTargets": len(resolved_targets),
        "reconciledUniqueTargets": (
            len(resolved_targets)
            + len(unsupported_identities)
            + len(unresolved_identities)
        ),
        "targetsResolvedAsHeadwords": len(headword_targets),
        "targetsResolvedAsFormsOrConjugations": len(form_targets),
        "targetsWithBothHeadwordAndFormAnalyses": len(both_targets),
        "parentLemmasAddedAsDependencies": len(selection.dependency_identities),
        "emittedLexemes": len(lexemes),
        "senses": sense_count,
        "formsOrSearchAliases": form_count,
        "conjugations": conjugation_count,
        "unsupportedTargets": len(unsupported_identities),
        "unresolvedTargets": len(unresolved_identities),
        "portugueseExamplesNeedingEnglish": stats["portugueseExamplesNeedingEnglish"],
        "englishDefinitionGaps": stats["englishDefinitionGaps"],
        "senseExampleGaps": stats["senseExampleGaps"],
        "translationGaps": stats["translationGaps"],
        "translations": stats["translations"],
        "bilingualExamples": stats["bilingualExamples"],
        "verbIrregularityGaps": verb_irregularity_gaps,
        "skippedPartOfSpeechRecords": sum(selection.skipped_parts_of_speech.values()),
        "unresolvedFormOfReferences": len(selection.unresolved_form_references),
        "firstPassRecordsScanned": selection.first_pass_records,
        "firstPassPortugueseRecordsScanned": (selection.first_pass_portuguese_records),
        "secondPassRecordsScanned": second_pass_records,
        "secondPassPortugueseRecordsScanned": second_pass_portuguese_records,
    }

    return {
        "modelCompatibility": {
            "schemaVersion": kaikki.SCHEMA_VERSION,
            "fieldLayout": "NormalizedLexicalDataset",
            "importReady": (
                stats["englishDefinitionGaps"] == 0
                and stats["senseExampleGaps"] == 0
            ),
        },
        "counts": counts,
        "countBasis": (
            "Target-resolution counts use unique NFC-normalized, casefolded "
            "target identities. Headword and form counts overlap only in the "
            "explicit both-analyses count."
        ),
        "skippedPartsOfSpeech": dict(sorted(selection.skipped_parts_of_speech.items())),
        "unsupportedTargets": [
            targets.display_by_identity[identity]
            for identity in targets.display_by_identity
            if identity in unsupported_identities
        ],
        "unresolvedTargets": [
            targets.display_by_identity[identity]
            for identity in targets.display_by_identity
            if identity in unresolved_identities
        ],
        "unresolvedFormOfReferences": selection.unresolved_form_references,
        "warnings": [
            "This intermediate candidate dataset is not import-ready.",
            "definitionPt contains Portuguese Wiktionary glosses; missing "
            "definitionEn values remain null pending verified enrichment.",
            "Only paired Portuguese-English examples are emitted; unpaired "
            "Portuguese examples are counted as enrichment gaps.",
            "English translation candidates are nested under their matched "
            "sense and ordered from one.",
            "Only safely mapped Kaikki verb forms become conjugations; other "
            "retained forms become search aliases.",
        ],
    }


def build_filtered_dataset(
    targets: TargetVocabulary, kaikki_path: Path
) -> tuple[dict[str, Any], dict[str, Any]]:
    selection = select_lexemes(targets, kaikki_path)
    builders, stats, second_pass_records, second_pass_portuguese_records = (
        materialize_selected_lexemes(targets, kaikki_path, selection)
    )

    identities = _ordered_identities(builders, selection)
    keys = kaikki.assign_keys(builders, identities)
    lexemes = [
        kaikki.finalize_lexeme(builders[identity], keys[identity])
        for identity in identities
    ]
    dataset = {
        "schemaVersion": kaikki.SCHEMA_VERSION,
        "source": _source_metadata(),
        "lexemes": lexemes,
    }
    report = _build_report(
        targets,
        selection,
        lexemes,
        stats,
        second_pass_records,
        second_pass_portuguese_records,
    )
    return dataset, report


def convert_filtered_dictionary(
    target_words_path: Path, kaikki_path: Path
) -> tuple[dict[str, Any], dict[str, Any]]:
    return build_filtered_dataset(
        read_target_vocabulary(target_words_path), kaikki_path
    )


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


def main(argv: Sequence[str] | None = None) -> int:
    args = parse_args(argv)
    if not args.targets.is_file():
        raise FileNotFoundError(f"Target word list does not exist: {args.targets}")
    if not args.kaikki.is_file():
        raise FileNotFoundError(f"Kaikki JSONL file does not exist: {args.kaikki}")

    dataset, report = convert_filtered_dictionary(args.targets, args.kaikki)
    atomic_write_json(args.output, dataset)
    atomic_write_json(args.report, report)
    print(f"Wrote {len(dataset['lexemes']):,} lexemes to {args.output}")
    print(f"Wrote conversion report to {args.report}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
