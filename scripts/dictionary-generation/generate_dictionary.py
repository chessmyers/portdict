#!/usr/bin/env python3
"""Generate an import-ready Portuguese dictionary dataset with OpenAI Batch.

This utility is deliberately isolated from the Next.js runtime. It reads one
Portuguese word per line, enriches spaCy's context-free analysis with one LLM
request per distinct word, and assembles the results into the normalized JSON
contract consumed by scripts/import/local-json.ts.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import sys
import time
import unicodedata
import uuid
from dataclasses import asdict, dataclass
from datetime import datetime, timezone
from functools import lru_cache
from pathlib import Path
from typing import Any, Iterable, Sequence

SCHEMA_VERSION = 1
RUN_STATE_VERSION = 1
DEFAULT_MODEL = "gpt-5.6-luna"
DEFAULT_SPACY_MODEL = "pt_core_news_lg"
DEFAULT_BATCH_SIZE = 1_000
DEFAULT_MAX_ATTEMPTS = 3
DEFAULT_POLL_SECONDS = 60
MAX_BATCH_REQUESTS = 50_000
MAX_BATCH_FILE_BYTES = 200_000_000
MAX_OUTPUT_TOKENS = 16_000
SOURCE_ID = "openai-portuguese-dictionary-v1"

SCRIPT_DIR = Path(__file__).resolve().parent
DEFAULT_WORK_ROOT = SCRIPT_DIR / "work"

PARTS_OF_SPEECH = (
    "NOUN",
    "VERB",
    "ADJECTIVE",
    "ADVERB",
    "CONJUNCTION",
    "PREPOSITION",
    "PRONOUN",
    "INTERJECTION",
    "PHRASE",
)
PART_OF_SPEECH_ORDER = {value: index for index, value in enumerate(PARTS_OF_SPEECH)}
GENDERS = ("masculine", "feminine", "common", "variable")
MOODS = (
    "indicative",
    "subjunctive",
    "imperative",
    "conditional",
    "infinitive",
    "gerund",
    "participle",
)
TENSES = (
    "present",
    "preterite",
    "imperfect",
    "pluperfect",
    "future",
    "affirmative",
    "negative",
    "personal",
    "impersonal",
    "past",
)
PERSONS = ("first", "second", "third")
NUMBERS = ("singular", "plural")
PERSON_SLOTS = (
    ("first", "singular"),
    ("second", "singular"),
    ("third", "singular"),
    ("first", "plural"),
    ("second", "plural"),
    ("third", "plural"),
)


def _build_expected_verb_slots() -> tuple[tuple[str, str, str | None, str | None], ...]:
    slots: list[tuple[str, str, str | None, str | None]] = []

    for tense in ("present", "preterite", "imperfect", "pluperfect", "future"):
        slots.extend(
            ("indicative", tense, person, number) for person, number in PERSON_SLOTS
        )

    slots.extend(
        ("conditional", "present", person, number) for person, number in PERSON_SLOTS
    )

    for tense in ("present", "imperfect", "future"):
        slots.extend(
            ("subjunctive", tense, person, number) for person, number in PERSON_SLOTS
        )

    imperative_slots = PERSON_SLOTS[1:]
    for tense in ("affirmative", "negative"):
        slots.extend(
            ("imperative", tense, person, number) for person, number in imperative_slots
        )

    slots.extend(
        ("infinitive", "personal", person, number) for person, number in PERSON_SLOTS
    )
    slots.extend(
        (
            ("infinitive", "impersonal", None, None),
            ("gerund", "present", None, None),
            ("participle", "past", None, None),
        )
    )
    return tuple(slots)


EXPECTED_VERB_SLOTS = _build_expected_verb_slots()
EXPECTED_VERB_SLOT_SET = frozenset(EXPECTED_VERB_SLOTS)
VERB_SLOT_ORDER = {slot: index for index, slot in enumerate(EXPECTED_VERB_SLOTS)}


SYSTEM_PROMPT = """You create unreviewed lexical seed data for an English-Portuguese learner dictionary.

Analyze the supplied Portuguese surface word. The supplied spaCy output is useful evidence, not an authority. Return every valid contemporary Brazilian Portuguese analysis, including homographs with different parts of speech and cases where the same surface is both a headword and an inflected form. Do not return proper names, abbreviations, typographical errors, archaic-only entries, or highly specialized senses.

Canonical headwords must use dictionary form: singular nouns, the conventional masculine singular adjective form where one exists, and infinitives for verbs. Definitions must be concise English explanations. For each headword analysis, include the common learner-relevant senses, one to three English translations per sense, and at least one natural Brazilian Portuguese sentence plus an accurate English translation for every translation.

The database has no separate ARTICLE, DETERMINER, AUXILIARY, or NUMERAL enums. Map auxiliary forms to VERB; map articles and other determiners to PRONOUN when they stand in for a noun and otherwise to ADJECTIVE; map numerals to ADJECTIVE when they modify a noun and NOUN when they are used substantively. Never invent a part-of-speech value outside the schema.

If the supplied surface spelling is the canonical headword for an analysis, populate senses. If that headword is a verb, also populate exactly the complete simple-form table requested below. If the supplied surface is not that analysis's canonical headword, return empty senses and conjugations, a clear English formDescription, and verb morphology when applicable. A surface that is a headword in one analysis and an inflection in another must have separate analyses.

For verb headwords include these exact database sections and no compound tenses:
- indicative: present, preterite, imperfect, pluperfect, future; six persons each
- conditional: present; six persons
- subjunctive: present, imperfect, future; six persons each
- imperative: affirmative and negative; second/third singular plus first/second/third plural
- infinitive: personal with six persons, and one impersonal form
- gerund: one present form
- participle: one past form

Use only the enum spellings supplied by the response schema. Preserve Portuguese diacritics. Do not invent citations, URLs, licenses, database IDs, slugs, or target-lemma keys."""


@dataclass(frozen=True)
class WordRequestSpec:
    custom_id: str
    surface_word: str
    normalized_word: str
    spacy_analysis: list[dict[str, str]]
    request_kind: str = "input"
    required_lemma: str | None = None
    required_part_of_speech: str | None = None

    @classmethod
    def from_dict(cls, value: dict[str, Any]) -> "WordRequestSpec":
        return cls(
            custom_id=value["custom_id"],
            surface_word=value["surface_word"],
            normalized_word=value["normalized_word"],
            spacy_analysis=value["spacy_analysis"],
            request_kind=value.get("request_kind", "input"),
            required_lemma=value.get("required_lemma"),
            required_part_of_speech=value.get("required_part_of_speech"),
        )


@dataclass(frozen=True)
class CliOptions:
    input_path: Path
    output_path: Path
    batch_size: int
    max_attempts: int
    poll_seconds: int
    limit: int | None
    resume: bool
    model: str
    spacy_model: str


class GenerationError(RuntimeError):
    """A user-actionable generation failure."""


class ResponseValidationError(ValueError):
    """A model response did not satisfy lexical invariants."""


def normalize_search_term(value: str) -> str:
    """Mirror lib/search/normalize.ts for cross-language deduplication."""

    value = value.strip().lower()
    value = unicodedata.normalize("NFD", value)
    value = "".join(
        character for character in value if not "\u0300" <= character <= "\u036f"
    )
    value = _trim_edge_punctuation_symbols_and_space(value)
    return re.sub(r"\s+", " ", value)


def _trim_edge_punctuation_symbols_and_space(value: str) -> str:
    start = 0
    end = len(value)

    while start < end and _is_edge_character(value[start]):
        start += 1
    while end > start and _is_edge_character(value[end - 1]):
        end -= 1
    return value[start:end]


def _is_edge_character(character: str) -> bool:
    return character.isspace() or unicodedata.category(character)[:1] in {"P", "S"}


def surface_identity(value: str) -> str:
    """Compare headword spelling without erasing meaningful accents."""

    normalized = unicodedata.normalize("NFC", value.strip().lower())
    return re.sub(r"\s+", " ", normalized)


def read_word_file(path: Path, limit: int | None = None) -> tuple[list[str], int, int]:
    words: list[str] = []
    seen: set[str] = set()
    blank_count = 0
    duplicate_count = 0

    with path.open("r", encoding="utf-8-sig") as handle:
        for line_number, raw_line in enumerate(handle, start=1):
            word = raw_line.strip()
            if not word:
                blank_count += 1
                continue

            normalized = normalize_search_term(word)
            if not normalized:
                raise GenerationError(
                    f"Line {line_number} does not contain a searchable word: {word!r}."
                )
            distinct_identity = surface_identity(word)
            if distinct_identity in seen:
                duplicate_count += 1
                continue

            seen.add(distinct_identity)
            words.append(unicodedata.normalize("NFC", word))
            if limit is not None and len(words) >= limit:
                break

    if not words:
        raise GenerationError(f"No words were found in {path}.")

    return words, blank_count, duplicate_count


def analyze_words_with_spacy(
    words: Sequence[str], model_name: str
) -> list[list[dict[str, str]]]:
    try:
        import spacy  # type: ignore[import-not-found]
    except ImportError as error:
        raise GenerationError(
            "spaCy is not installed. Install scripts/dictionary-generation/requirements.txt first."
        ) from error

    try:
        nlp = spacy.load(model_name)
    except OSError as error:
        raise GenerationError(
            f"spaCy model {model_name!r} is unavailable. Run: "
            f"python -m spacy download {model_name}"
        ) from error

    analyses: list[list[dict[str, str]]] = []
    for document in nlp.pipe(words, batch_size=1_000):
        tokens = [
            {
                "text": token.text,
                "lemma": token.lemma_,
                "pos": token.pos_,
                "tag": token.tag_,
                "morphology": str(token.morph),
            }
            for token in document
            if not token.is_space
        ]
        analyses.append(tokens)

    if len(analyses) != len(words):
        raise GenerationError(
            "spaCy returned a different number of documents than requested."
        )
    return analyses


def make_initial_specs(
    words: Sequence[str], analyses: Sequence[list[dict[str, str]]]
) -> list[WordRequestSpec]:
    return [
        WordRequestSpec(
            custom_id=f"word-{index:08d}",
            surface_word=word,
            normalized_word=normalize_search_term(word),
            spacy_analysis=analysis,
        )
        for index, (word, analysis) in enumerate(
            zip(words, analyses, strict=True), start=1
        )
    ]


def make_repair_specs(
    missing_identities: Sequence[tuple[str, str]],
    analyses: Sequence[list[dict[str, str]]],
) -> list[WordRequestSpec]:
    specs: list[WordRequestSpec] = []

    for (lemma, part_of_speech), analysis in zip(
        missing_identities, analyses, strict=True
    ):
        digest = hashlib.sha256(
            f"{surface_identity(lemma)}\0{part_of_speech}".encode("utf-8")
        ).hexdigest()[:20]
        specs.append(
            WordRequestSpec(
                custom_id=f"repair-{digest}",
                surface_word=lemma,
                normalized_word=normalize_search_term(lemma),
                spacy_analysis=analysis,
                request_kind="repair",
                required_lemma=lemma,
                required_part_of_speech=part_of_speech,
            )
        )
    return specs


@lru_cache(maxsize=1)
def analysis_json_schema() -> dict[str, Any]:
    nullable_mood = [*MOODS, None]
    nullable_tense = [*TENSES, None]
    nullable_person = [*PERSONS, None]
    nullable_number = [*NUMBERS, None]

    example = _strict_object(
        {
            "portuguese": {"type": "string", "minLength": 1},
            "english": {"type": "string", "minLength": 1},
        }
    )
    translation = _strict_object(
        {
            "text": {"type": "string", "minLength": 1},
            "context": {"type": ["string", "null"]},
            "examples": {"type": "array", "minItems": 1, "items": example},
        }
    )
    sense = _strict_object(
        {
            "definition": {"type": "string", "minLength": 1},
            "translations": {
                "type": "array",
                "minItems": 1,
                "maxItems": 3,
                "items": translation,
            },
        }
    )
    morphology = _strict_object(
        {
            "mood": {"type": ["string", "null"], "enum": nullable_mood},
            "tense": {"type": ["string", "null"], "enum": nullable_tense},
            "person": {"type": ["string", "null"], "enum": nullable_person},
            "number": {"type": ["string", "null"], "enum": nullable_number},
        }
    )
    conjugation = _strict_object(
        {
            "form": {"type": "string", "minLength": 1},
            "mood": {"type": "string", "enum": list(MOODS)},
            "tense": {"type": "string", "enum": list(TENSES)},
            "person": {"type": ["string", "null"], "enum": nullable_person},
            "number": {"type": ["string", "null"], "enum": nullable_number},
            "description": {"type": ["string", "null"]},
        }
    )
    lexical_analysis = _strict_object(
        {
            "canonicalLemma": {"type": "string", "minLength": 1},
            "partOfSpeech": {"type": "string", "enum": list(PARTS_OF_SPEECH)},
            "gender": {
                "type": ["string", "null"],
                "enum": [*GENDERS, None],
            },
            "formDescription": {"type": ["string", "null"]},
            "morphology": morphology,
            "senses": {
                "type": "array",
                "maxItems": 5,
                "items": sense,
            },
            "conjugations": {"type": "array", "items": conjugation},
        }
    )
    return _strict_object(
        {
            "inputWord": {"type": "string", "minLength": 1},
            "analyses": {"type": "array", "items": lexical_analysis},
        }
    )


def _strict_object(properties: dict[str, Any]) -> dict[str, Any]:
    return {
        "type": "object",
        "properties": properties,
        "required": list(properties),
        "additionalProperties": False,
    }


def build_batch_request_line(spec: WordRequestSpec, model: str) -> dict[str, Any]:
    payload: dict[str, Any] = {
        "inputWord": spec.surface_word,
        "spaCyAnalysis": spec.spacy_analysis,
    }
    if spec.request_kind == "repair":
        payload["requiredHeadword"] = {
            "canonicalLemma": spec.required_lemma,
            "partOfSpeech": spec.required_part_of_speech,
            "instruction": "Return a complete headword analysis for this exact lemma and part of speech.",
        }

    return {
        "custom_id": spec.custom_id,
        "method": "POST",
        "url": "/v1/responses",
        "body": {
            "model": model,
            "instructions": SYSTEM_PROMPT,
            "input": json.dumps(payload, ensure_ascii=False, separators=(",", ":")),
            "reasoning": {"effort": "low"},
            "text": {
                "verbosity": "low",
                "format": {
                    "type": "json_schema",
                    "name": "portuguese_word_analysis",
                    "strict": True,
                    "schema": analysis_json_schema(),
                },
            },
            "max_output_tokens": MAX_OUTPUT_TOKENS,
            "store": False,
        },
    }


def validate_word_analysis(payload: Any, spec: WordRequestSpec) -> dict[str, Any]:
    if not isinstance(payload, dict):
        raise ResponseValidationError("response must be a JSON object")
    if not isinstance(payload.get("inputWord"), str):
        raise ResponseValidationError("inputWord must be a string")
    if surface_identity(payload["inputWord"]) != surface_identity(spec.surface_word):
        raise ResponseValidationError(
            f"inputWord {payload['inputWord']!r} does not match {spec.surface_word!r}"
        )

    analyses = payload.get("analyses")
    if not isinstance(analyses, list) or not analyses:
        raise ResponseValidationError("analyses must contain at least one analysis")

    found_required_headword = False
    for index, analysis in enumerate(analyses):
        path = f"analyses[{index}]"
        _validate_analysis(analysis, spec.surface_word, path)

        if (
            spec.required_lemma
            and spec.required_part_of_speech
            and surface_identity(analysis["canonicalLemma"])
            == surface_identity(spec.required_lemma)
            and analysis["partOfSpeech"] == spec.required_part_of_speech
            and _is_headword_analysis(spec.surface_word, analysis)
        ):
            found_required_headword = True

    if spec.request_kind == "repair" and not found_required_headword:
        raise ResponseValidationError(
            f"repair response omitted {spec.required_lemma}/{spec.required_part_of_speech}"
        )
    return payload


def _validate_analysis(analysis: Any, surface_word: str, path: str) -> None:
    if not isinstance(analysis, dict):
        raise ResponseValidationError(f"{path} must be an object")

    lemma = _require_nonempty_string(analysis, "canonicalLemma", path)
    part_of_speech = analysis.get("partOfSpeech")
    if part_of_speech not in PARTS_OF_SPEECH:
        raise ResponseValidationError(f"{path}.partOfSpeech is invalid")
    if analysis.get("gender") not in {*GENDERS, None}:
        raise ResponseValidationError(f"{path}.gender is invalid")
    if not _is_optional_string(analysis.get("formDescription")):
        raise ResponseValidationError(
            f"{path}.formDescription must be a string or null"
        )

    morphology = analysis.get("morphology")
    _validate_morphology(morphology, f"{path}.morphology")

    senses = analysis.get("senses")
    conjugations = analysis.get("conjugations")
    if not isinstance(senses, list):
        raise ResponseValidationError(f"{path}.senses must be an array")
    if not isinstance(conjugations, list):
        raise ResponseValidationError(f"{path}.conjugations must be an array")

    for sense_index, sense in enumerate(senses):
        _validate_sense(sense, f"{path}.senses[{sense_index}]")
    for conjugation_index, conjugation in enumerate(conjugations):
        _validate_conjugation(conjugation, f"{path}.conjugations[{conjugation_index}]")

    is_headword = surface_identity(surface_word) == surface_identity(lemma)
    if is_headword:
        if not senses:
            raise ResponseValidationError(f"{path} is a headword but has no senses")
        if part_of_speech == "VERB":
            _validate_complete_verb_table(conjugations, path)
        elif conjugations:
            raise ResponseValidationError(f"{path} is not a verb but has conjugations")
    else:
        if senses or conjugations:
            raise ResponseValidationError(
                f"{path} is an inflected analysis and must not contain senses or conjugations"
            )
        if (
            not isinstance(analysis.get("formDescription"), str)
            or not analysis["formDescription"].strip()
        ):
            raise ResponseValidationError(
                f"{path} is an inflected analysis and needs formDescription"
            )


def _validate_morphology(value: Any, path: str) -> None:
    if not isinstance(value, dict):
        raise ResponseValidationError(f"{path} must be an object")
    allowed = {
        "mood": {*MOODS, None},
        "tense": {*TENSES, None},
        "person": {*PERSONS, None},
        "number": {*NUMBERS, None},
    }
    for field, values in allowed.items():
        if value.get(field) not in values:
            raise ResponseValidationError(f"{path}.{field} is invalid")


def _validate_sense(value: Any, path: str) -> None:
    if not isinstance(value, dict):
        raise ResponseValidationError(f"{path} must be an object")
    _require_nonempty_string(value, "definition", path)
    translations = value.get("translations")
    if not isinstance(translations, list) or not translations:
        raise ResponseValidationError(f"{path}.translations must not be empty")

    for index, translation in enumerate(translations):
        translation_path = f"{path}.translations[{index}]"
        if not isinstance(translation, dict):
            raise ResponseValidationError(f"{translation_path} must be an object")
        _require_nonempty_string(translation, "text", translation_path)
        if not _is_optional_string(translation.get("context")):
            raise ResponseValidationError(f"{translation_path}.context is invalid")
        examples = translation.get("examples")
        if not isinstance(examples, list) or not examples:
            raise ResponseValidationError(
                f"{translation_path}.examples must not be empty"
            )
        for example_index, example in enumerate(examples):
            example_path = f"{translation_path}.examples[{example_index}]"
            if not isinstance(example, dict):
                raise ResponseValidationError(f"{example_path} must be an object")
            _require_nonempty_string(example, "portuguese", example_path)
            _require_nonempty_string(example, "english", example_path)


def _validate_conjugation(value: Any, path: str) -> None:
    if not isinstance(value, dict):
        raise ResponseValidationError(f"{path} must be an object")
    _require_nonempty_string(value, "form", path)
    slot = _conjugation_slot(value)
    if slot not in EXPECTED_VERB_SLOT_SET:
        raise ResponseValidationError(f"{path} has unsupported slot {slot!r}")
    if not _is_optional_string(value.get("description")):
        raise ResponseValidationError(f"{path}.description must be a string or null")


def _validate_complete_verb_table(
    conjugations: Sequence[dict[str, Any]], path: str
) -> None:
    slots = [_conjugation_slot(item) for item in conjugations]
    duplicates = {slot for slot in slots if slots.count(slot) > 1}
    if duplicates:
        raise ResponseValidationError(
            f"{path} has duplicate conjugation slots: {duplicates}"
        )

    missing = EXPECTED_VERB_SLOT_SET.difference(slots)
    extra = set(slots).difference(EXPECTED_VERB_SLOT_SET)
    if missing or extra:
        raise ResponseValidationError(
            f"{path} has an incomplete verb table: {len(missing)} missing, {len(extra)} extra"
        )


def _conjugation_slot(value: dict[str, Any]) -> tuple[str, str, str | None, str | None]:
    return (
        value.get("mood"),
        value.get("tense"),
        value.get("person"),
        value.get("number"),
    )


def _require_nonempty_string(value: dict[str, Any], field: str, path: str) -> str:
    field_value = value.get(field)
    if not isinstance(field_value, str) or not field_value.strip():
        raise ResponseValidationError(f"{path}.{field} must be a non-empty string")
    return field_value.strip()


def _is_optional_string(value: Any) -> bool:
    return value is None or isinstance(value, str)


def _is_headword_analysis(surface_word: str, analysis: dict[str, Any]) -> bool:
    return surface_identity(surface_word) == surface_identity(
        analysis["canonicalLemma"]
    )


def chunk_request_specs_for_batch(
    specs: Sequence[WordRequestSpec], size: int, model: str
) -> list[list[WordRequestSpec]]:
    chunks: list[list[WordRequestSpec]] = []
    current: list[WordRequestSpec] = []
    current_bytes = 0

    for spec in specs:
        line_bytes = len(_serialized_batch_line(spec, model).encode("utf-8")) + 1
        if line_bytes > MAX_BATCH_FILE_BYTES:
            raise GenerationError(
                f"Request {spec.custom_id} alone exceeds the 200 MB Batch input limit."
            )
        if current and (
            len(current) >= size or current_bytes + line_bytes > MAX_BATCH_FILE_BYTES
        ):
            chunks.append(current)
            current = []
            current_bytes = 0
        current.append(spec)
        current_bytes += line_bytes

    if current:
        chunks.append(current)
    return chunks


def extract_response_text(body: dict[str, Any]) -> str:
    if body.get("status") == "incomplete" or body.get("incomplete_details"):
        raise ResponseValidationError("Responses API result is incomplete")

    direct_text = body.get("output_text")
    if isinstance(direct_text, str) and direct_text:
        return direct_text

    texts: list[str] = []
    for output_item in body.get("output", []):
        if not isinstance(output_item, dict):
            continue
        for content in output_item.get("content", []):
            if not isinstance(content, dict):
                continue
            content_type = content.get("type")
            if content_type == "refusal":
                raise ResponseValidationError(
                    f"model refusal: {content.get('refusal', 'unspecified refusal')}"
                )
            if content_type == "output_text" and isinstance(content.get("text"), str):
                texts.append(content["text"])

    if not texts:
        raise ResponseValidationError("Responses API result contains no output_text")
    return "".join(texts)


def process_batch_result_files(
    output_path: Path | None,
    error_path: Path | None,
    specs: Sequence[WordRequestSpec],
) -> tuple[dict[str, dict[str, Any]], dict[str, str]]:
    spec_by_id = {spec.custom_id: spec for spec in specs}
    successes: dict[str, dict[str, Any]] = {}
    failures: dict[str, str] = {}
    seen: set[str] = set()

    if output_path and output_path.exists():
        for line_number, line in _read_jsonl(output_path):
            custom_id = line.get("custom_id")
            if not isinstance(custom_id, str) or custom_id not in spec_by_id:
                continue
            seen.add(custom_id)
            try:
                if line.get("error"):
                    raise ResponseValidationError(f"batch error: {line['error']}")
                response = line.get("response")
                if not isinstance(response, dict):
                    raise ResponseValidationError("batch line has no response object")
                if response.get("status_code") != 200:
                    raise ResponseValidationError(
                        f"HTTP status {response.get('status_code')}: {response.get('body')}"
                    )
                body = response.get("body")
                if not isinstance(body, dict):
                    raise ResponseValidationError(
                        "batch response body must be an object"
                    )
                payload = json.loads(extract_response_text(body))
                successes[custom_id] = validate_word_analysis(
                    payload, spec_by_id[custom_id]
                )
                failures.pop(custom_id, None)
            except (json.JSONDecodeError, ResponseValidationError, TypeError) as error:
                failures[custom_id] = f"line {line_number}: {error}"

    if error_path and error_path.exists():
        for line_number, line in _read_jsonl(error_path):
            custom_id = line.get("custom_id")
            if isinstance(custom_id, str) and custom_id in spec_by_id:
                seen.add(custom_id)
                failures[custom_id] = (
                    f"error line {line_number}: {line.get('error', line)}"
                )

    for custom_id in spec_by_id.keys() - seen:
        failures[custom_id] = "batch returned no output or error line"
    for custom_id in successes:
        failures.pop(custom_id, None)

    return successes, failures


def _read_jsonl(path: Path) -> Iterable[tuple[int, dict[str, Any]]]:
    with path.open("r", encoding="utf-8") as handle:
        for line_number, raw_line in enumerate(handle, start=1):
            if not raw_line.strip():
                continue
            try:
                value = json.loads(raw_line)
            except json.JSONDecodeError as error:
                raise GenerationError(
                    f"Invalid JSONL in {path}:{line_number}: {error}"
                ) from error
            if isinstance(value, dict):
                yield line_number, value


def find_missing_lemma_identities(
    results: dict[str, dict[str, Any]],
    initial_specs: Sequence[WordRequestSpec],
    all_specs: Sequence[WordRequestSpec],
) -> list[tuple[str, str]]:
    full_identities: set[tuple[str, str]] = set()
    referenced: dict[tuple[str, str], tuple[str, str]] = {}
    spec_by_id = {spec.custom_id: spec for spec in all_specs}

    for custom_id, payload in results.items():
        spec = spec_by_id.get(custom_id)
        if not spec:
            continue
        for analysis in payload["analyses"]:
            display_identity = (
                analysis["canonicalLemma"].strip(),
                analysis["partOfSpeech"],
            )
            identity = _lexeme_identity(*display_identity)
            referenced.setdefault(identity, display_identity)
            if _is_headword_analysis(spec.surface_word, analysis):
                full_identities.add(identity)

    initial_ids = {spec.custom_id for spec in initial_specs}
    referenced_by_inputs = {
        _lexeme_identity(analysis["canonicalLemma"], analysis["partOfSpeech"])
        for custom_id, payload in results.items()
        if custom_id in initial_ids
        for analysis in payload["analyses"]
    }
    missing = referenced_by_inputs.difference(full_identities)
    return sorted(
        (referenced[identity] for identity in missing), key=_identity_sort_key
    )


def _lexeme_identity(lemma: str, part_of_speech: str) -> tuple[str, str]:
    return surface_identity(lemma), part_of_speech


def _identity_sort_key(identity: tuple[str, str]) -> tuple[str, int]:
    return normalize_search_term(identity[0]), PART_OF_SPEECH_ORDER.get(
        identity[1], 999
    )


def assemble_dataset(
    results: dict[str, dict[str, Any]],
    initial_specs: Sequence[WordRequestSpec],
    all_specs: Sequence[WordRequestSpec],
    model: str,
) -> dict[str, Any]:
    builders: dict[tuple[str, str], dict[str, Any]] = {}

    for spec in all_specs:
        payload = results.get(spec.custom_id)
        if not payload:
            continue
        for analysis in payload["analyses"]:
            if not _is_headword_analysis(spec.surface_word, analysis):
                continue
            identity = _lexeme_identity(
                analysis["canonicalLemma"], analysis["partOfSpeech"]
            )
            builder = builders.setdefault(identity, _new_lexeme_builder(analysis))
            _merge_headword_analysis(builder, analysis)

    for spec in initial_specs:
        payload = results.get(spec.custom_id)
        if not payload:
            continue
        for analysis in payload["analyses"]:
            if _is_headword_analysis(spec.surface_word, analysis):
                continue
            identity = _lexeme_identity(
                analysis["canonicalLemma"], analysis["partOfSpeech"]
            )
            builder = builders.get(identity)
            if not builder:
                raise GenerationError(
                    f"No complete lemma was generated for {analysis['canonicalLemma']}/"
                    f"{analysis['partOfSpeech']} referenced by {spec.surface_word}."
                )
            _attach_inflected_form(builder, spec.surface_word, analysis)

    if not builders:
        raise GenerationError("No complete lexemes were generated.")

    key_by_identity = _assign_lexeme_keys(builders)
    lexemes = [
        _finalize_lexeme(builders[identity], key_by_identity[identity])
        for identity in sorted(builders, key=_identity_sort_key)
    ]
    dataset = {
        "schemaVersion": SCHEMA_VERSION,
        "source": {
            "sourceId": SOURCE_ID,
            "name": "OpenAI-generated Portuguese learner dictionary",
            "attribution": (
                f"Machine-generated with OpenAI {model} from a user-supplied Portuguese "
                "word list; unreviewed."
            ),
            "retrievedAt": datetime.now(timezone.utc).isoformat(),
            "confidence": 50,
            "sourceQuality": 25,
            "isManualOverride": False,
        },
        "lexemes": lexemes,
    }
    validate_final_dataset(dataset)
    return dataset


def _new_lexeme_builder(analysis: dict[str, Any]) -> dict[str, Any]:
    return {
        "text": analysis["canonicalLemma"].strip(),
        "partOfSpeech": analysis["partOfSpeech"],
        "gender": analysis.get("gender"),
        "forms": {},
        "senses": [],
        "conjugations": {},
    }


def _merge_headword_analysis(builder: dict[str, Any], analysis: dict[str, Any]) -> None:
    if not builder.get("gender") and analysis.get("gender"):
        builder["gender"] = analysis["gender"]

    for sense in analysis["senses"]:
        definition_key = normalize_search_term(sense["definition"])
        existing = next(
            (
                item
                for item in builder["senses"]
                if normalize_search_term(item["definition"]) == definition_key
            ),
            None,
        )
        if existing is None:
            existing = {"definition": sense["definition"].strip(), "translations": []}
            builder["senses"].append(existing)
        _merge_translations(existing["translations"], sense["translations"])

    for conjugation in analysis["conjugations"]:
        key = (
            *_conjugation_slot(conjugation),
            normalize_search_term(conjugation["form"]),
        )
        builder["conjugations"].setdefault(key, _clean_conjugation(conjugation))


def _merge_translations(
    target: list[dict[str, Any]], incoming: Sequence[dict[str, Any]]
) -> None:
    for translation in incoming:
        key = (
            normalize_search_term(translation["text"]),
            normalize_search_term(translation.get("context") or ""),
        )
        existing = next(
            (
                item
                for item in target
                if (
                    normalize_search_term(item["text"]),
                    normalize_search_term(item.get("context") or ""),
                )
                == key
            ),
            None,
        )
        if existing is None:
            existing = {
                "text": translation["text"].strip(),
                "context": _clean_optional_string(translation.get("context")),
                "examples": [],
            }
            target.append(existing)

        seen_examples = {
            (
                normalize_search_term(example["portuguese"]),
                normalize_search_term(example["english"]),
            )
            for example in existing["examples"]
        }
        for example in translation["examples"]:
            example_key = (
                normalize_search_term(example["portuguese"]),
                normalize_search_term(example["english"]),
            )
            if example_key not in seen_examples:
                existing["examples"].append(
                    {
                        "portuguese": example["portuguese"].strip(),
                        "english": example["english"].strip(),
                    }
                )
                seen_examples.add(example_key)


def _attach_inflected_form(
    builder: dict[str, Any], surface_word: str, analysis: dict[str, Any]
) -> None:
    description = _clean_optional_string(analysis.get("formDescription"))
    morphology = analysis["morphology"]

    if (
        analysis["partOfSpeech"] == "VERB"
        and morphology["mood"]
        and morphology["tense"]
    ):
        slot = (
            morphology["mood"],
            morphology["tense"],
            morphology["person"],
            morphology["number"],
        )
        exact_key = (*slot, normalize_search_term(surface_word))
        if exact_key in builder["conjugations"]:
            return
        occupied = any(key[:4] == slot for key in builder["conjugations"])
        if not occupied and slot in EXPECTED_VERB_SLOT_SET:
            builder["conjugations"][exact_key] = {
                "form": surface_word,
                "mood": morphology["mood"],
                "tense": morphology["tense"],
                "person": morphology["person"],
                "number": morphology["number"],
                "description": description,
            }
            return

    form_key = normalize_search_term(surface_word)
    builder["forms"].setdefault(
        form_key,
        {"form": surface_word, "description": description},
    )


def _assign_lexeme_keys(
    builders: dict[tuple[str, str], dict[str, Any]],
) -> dict[tuple[str, str], str]:
    assigned: dict[tuple[str, str], str] = {}
    used: set[str] = set()

    for identity in sorted(builders, key=_identity_sort_key):
        builder = builders[identity]
        component = re.sub(
            r"[^a-z0-9]+", "-", normalize_search_term(builder["text"])
        ).strip("-")
        if not component:
            component = hashlib.sha256(builder["text"].encode("utf-8")).hexdigest()[:12]
        base = f"pt-{component}-{builder['partOfSpeech'].lower()}"
        key = base
        if key in used:
            suffix = hashlib.sha256(
                f"{identity[0]}\0{identity[1]}".encode("utf-8")
            ).hexdigest()[:8]
            key = f"{base}-{suffix}"
        assigned[identity] = key
        used.add(key)
    return assigned


def _finalize_lexeme(builder: dict[str, Any], lexeme_key: str) -> dict[str, Any]:
    lexeme: dict[str, Any] = {
        "key": lexeme_key,
        "text": builder["text"],
        "language": "PT",
        "partOfSpeech": builder["partOfSpeech"],
    }
    if builder.get("gender"):
        lexeme["gender"] = builder["gender"]

    forms = sorted(
        builder["forms"].values(), key=lambda item: normalize_search_term(item["form"])
    )
    if forms:
        lexeme["forms"] = [_without_none_values(item) for item in forms]

    senses: list[dict[str, Any]] = []
    for order, sense in enumerate(builder["senses"], start=1):
        translations = []
        for translation in sense["translations"]:
            finalized_translation: dict[str, Any] = {
                "text": translation["text"],
                "language": "EN",
                "examples": translation["examples"],
            }
            if translation.get("context"):
                finalized_translation["context"] = translation["context"]
            translations.append(finalized_translation)
        senses.append(
            {
                "key": f"{lexeme_key}-sense-{order:03d}",
                "definition": sense["definition"],
                "order": order,
                "translations": translations,
            }
        )
    if senses:
        lexeme["senses"] = senses

    conjugations = sorted(
        builder["conjugations"].values(),
        key=lambda item: (
            VERB_SLOT_ORDER.get(_conjugation_slot(item), 999),
            normalize_search_term(item["form"]),
        ),
    )
    if conjugations:
        lexeme["conjugations"] = [_without_none_values(item) for item in conjugations]
    return lexeme


def _clean_conjugation(value: dict[str, Any]) -> dict[str, Any]:
    return {
        "form": value["form"].strip(),
        "mood": value["mood"],
        "tense": value["tense"],
        "person": value.get("person"),
        "number": value.get("number"),
        "description": _clean_optional_string(value.get("description")),
    }


def _clean_optional_string(value: Any) -> str | None:
    if not isinstance(value, str):
        return None
    stripped = value.strip()
    return stripped or None


def _without_none_values(value: dict[str, Any]) -> dict[str, Any]:
    return {key: item for key, item in value.items() if item is not None}


def validate_final_dataset(dataset: Any) -> None:
    errors: list[str] = []
    if not isinstance(dataset, dict):
        raise GenerationError("Final dataset must be an object.")
    if dataset.get("schemaVersion") != SCHEMA_VERSION:
        errors.append(f"schemaVersion must be {SCHEMA_VERSION}")

    source = dataset.get("source")
    if not isinstance(source, dict):
        errors.append("source must be an object")
    else:
        for field in ("sourceId", "name", "attribution"):
            if not isinstance(source.get(field), str) or not source[field].strip():
                errors.append(f"source.{field} must be a non-empty string")

    lexemes = dataset.get("lexemes")
    if not isinstance(lexemes, list) or not lexemes:
        errors.append("lexemes must be a non-empty array")
    else:
        keys: set[str] = set()
        for index, lexeme in enumerate(lexemes):
            path = f"lexemes[{index}]"
            if not isinstance(lexeme, dict):
                errors.append(f"{path} must be an object")
                continue
            key = lexeme.get("key")
            if not isinstance(key, str) or not key:
                errors.append(f"{path}.key must be a non-empty string")
            elif key in keys:
                errors.append(f"{path}.key duplicates {key}")
            else:
                keys.add(key)
            if lexeme.get("language") != "PT":
                errors.append(f"{path}.language must be PT")
            if lexeme.get("partOfSpeech") not in PARTS_OF_SPEECH:
                errors.append(f"{path}.partOfSpeech is invalid")
            if not isinstance(lexeme.get("text"), str) or not lexeme["text"].strip():
                errors.append(f"{path}.text must be a non-empty string")

            senses = lexeme.get("senses")
            if not isinstance(senses, list) or not senses:
                errors.append(f"{path}.senses must be a non-empty array")
                continue
            for sense_index, sense in enumerate(senses):
                sense_path = f"{path}.senses[{sense_index}]"
                translations = (
                    sense.get("translations") if isinstance(sense, dict) else None
                )
                if not isinstance(translations, list) or not translations:
                    errors.append(f"{sense_path}.translations must be non-empty")
                    continue
                for translation_index, translation in enumerate(translations):
                    translation_path = f"{sense_path}.translations[{translation_index}]"
                    examples = (
                        translation.get("examples")
                        if isinstance(translation, dict)
                        else None
                    )
                    if not isinstance(examples, list) or not examples:
                        errors.append(f"{translation_path}.examples must be non-empty")
            if lexeme.get("partOfSpeech") == "VERB":
                conjugations = lexeme.get("conjugations", [])
                try:
                    _validate_complete_verb_table(conjugations, path)
                except ResponseValidationError as error:
                    errors.append(str(error))

    if errors:
        preview = "\n- ".join(errors[:100])
        suffix = f"\n...and {len(errors) - 100} more" if len(errors) > 100 else ""
        raise GenerationError(f"Final dataset validation failed:\n- {preview}{suffix}")


def _input_sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for block in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(block)
    return digest.hexdigest()


def _safe_work_name(output_path: Path) -> str:
    name = re.sub(r"[^A-Za-z0-9._-]+", "-", output_path.stem).strip("-.")
    return (name or "dictionary")[:80]


def _load_json(path: Path) -> Any:
    with path.open("r", encoding="utf-8") as handle:
        return json.load(handle)


def _atomic_write_json(path: Path, value: Any, *, indent: int | None = 2) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_name(f".{path.name}.{uuid.uuid4().hex}.tmp")
    try:
        with temporary.open("w", encoding="utf-8", newline="\n") as handle:
            json.dump(value, handle, ensure_ascii=False, indent=indent)
            handle.write("\n")
            handle.flush()
            os.fsync(handle.fileno())
        os.replace(temporary, path)
    finally:
        if temporary.exists():
            temporary.unlink()


def _append_jsonl(path: Path, value: dict[str, Any]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("a", encoding="utf-8", newline="\n") as handle:
        handle.write(json.dumps(value, ensure_ascii=False, separators=(",", ":")))
        handle.write("\n")
        handle.flush()
        os.fsync(handle.fileno())


def _load_result_log(path: Path) -> dict[str, dict[str, Any]]:
    results: dict[str, dict[str, Any]] = {}
    if not path.exists():
        return results
    for _, record in _read_jsonl(path):
        custom_id = record.get("custom_id")
        payload = record.get("payload")
        if isinstance(custom_id, str) and isinstance(payload, dict):
            results[custom_id] = payload
    return results


def _write_batch_input(
    path: Path, specs: Sequence[WordRequestSpec], model: str
) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8", newline="\n") as handle:
        for spec in specs:
            handle.write(_serialized_batch_line(spec, model))
            handle.write("\n")


def _serialized_batch_line(spec: WordRequestSpec, model: str) -> str:
    return json.dumps(
        build_batch_request_line(spec, model),
        ensure_ascii=False,
        separators=(",", ":"),
    )


def _save_manifest(path: Path, manifest: dict[str, Any]) -> None:
    _atomic_write_json(path, manifest)


def _download_file_text(client: Any, file_id: str, path: Path) -> None:
    response = client.files.content(file_id)
    text_value = response.text
    if callable(text_value):
        text_value = text_value()
    if not isinstance(text_value, str):
        raise GenerationError(f"OpenAI file {file_id} did not return text content.")
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text_value, encoding="utf-8", newline="\n")


def _get_attribute(value: Any, field: str, default: Any = None) -> Any:
    if isinstance(value, dict):
        return value.get(field, default)
    return getattr(value, field, default)


def _execute_batch_record(
    client: Any,
    record: dict[str, Any],
    specs: Sequence[WordRequestSpec],
    manifest: dict[str, Any],
    manifest_path: Path,
    results_path: Path,
    model: str,
    poll_seconds: int,
) -> None:
    if record.get("processed"):
        return

    input_path = Path(record["inputPath"])
    output_path = Path(record["outputPath"])
    error_path = Path(record["errorPath"])

    if not input_path.exists():
        _write_batch_input(input_path, specs, model)

    if not record.get("inputFileId"):
        print(f"Uploading {record['key']} ({len(specs)} requests)...", flush=True)
        with input_path.open("rb") as handle:
            uploaded = client.files.create(file=handle, purpose="batch")
        record["inputFileId"] = _get_attribute(uploaded, "id")
        _save_manifest(manifest_path, manifest)

    if not record.get("batchId"):
        created = client.batches.create(
            input_file_id=record["inputFileId"],
            endpoint="/v1/responses",
            completion_window="24h",
            metadata={"description": record["key"]},
        )
        record["batchId"] = _get_attribute(created, "id")
        record["status"] = _get_attribute(created, "status")
        _save_manifest(manifest_path, manifest)
        print(f"Submitted {record['key']} as {record['batchId']}.", flush=True)

    terminal_statuses = {"completed", "failed", "expired", "cancelled"}
    while True:
        batch = client.batches.retrieve(record["batchId"])
        status = _get_attribute(batch, "status")
        record["status"] = status
        record["outputFileId"] = _get_attribute(batch, "output_file_id")
        record["errorFileId"] = _get_attribute(batch, "error_file_id")
        counts = _get_attribute(batch, "request_counts")
        if counts:
            record["requestCounts"] = {
                "total": _get_attribute(counts, "total", 0),
                "completed": _get_attribute(counts, "completed", 0),
                "failed": _get_attribute(counts, "failed", 0),
            }
        _save_manifest(manifest_path, manifest)

        if status in terminal_statuses:
            break
        counts_text = record.get("requestCounts", {})
        print(
            f"{record['key']}: {status}; "
            f"{counts_text.get('completed', 0)}/{counts_text.get('total', len(specs))} completed.",
            flush=True,
        )
        time.sleep(poll_seconds)

    if record.get("outputFileId") and not output_path.exists():
        _download_file_text(client, record["outputFileId"], output_path)
    if record.get("errorFileId") and not error_path.exists():
        _download_file_text(client, record["errorFileId"], error_path)

    successes, failures = process_batch_result_files(
        output_path if output_path.exists() else None,
        error_path if error_path.exists() else None,
        specs,
    )
    for custom_id, payload in successes.items():
        _append_jsonl(
            results_path,
            {"custom_id": custom_id, "payload": payload, "batch_key": record["key"]},
        )

    record["failureReasons"] = failures
    record["processed"] = True
    record["successfulRequests"] = len(successes)
    _save_manifest(manifest_path, manifest)
    print(
        f"Processed {record['key']}: {len(successes)} succeeded, {len(failures)} failed.",
        flush=True,
    )


def run_request_phase(
    client: Any,
    specs: Sequence[WordRequestSpec],
    phase: str,
    manifest: dict[str, Any],
    manifest_path: Path,
    results_path: Path,
    work_dir: Path,
    model: str,
    batch_size: int,
    max_attempts: int,
    poll_seconds: int,
) -> tuple[dict[str, dict[str, Any]], list[WordRequestSpec]]:
    spec_by_id = {spec.custom_id: spec for spec in specs}

    for attempt in range(1, max_attempts + 1):
        results = _load_result_log(results_path)
        pending = [spec for spec in specs if spec.custom_id not in results]
        if not pending:
            return results, []

        records = [
            record
            for record in manifest["batches"]
            if record["phase"] == phase and record["attempt"] == attempt
        ]
        if not records:
            records = []
            batch_chunks = chunk_request_specs_for_batch(pending, batch_size, model)
            for chunk_index, chunk in enumerate(batch_chunks, start=1):
                key = f"{phase}-attempt-{attempt}-chunk-{chunk_index:05d}"
                batch_dir = work_dir / "batches"
                records.append(
                    {
                        "key": key,
                        "phase": phase,
                        "attempt": attempt,
                        "customIds": [spec.custom_id for spec in chunk],
                        "inputPath": str(batch_dir / f"{key}.input.jsonl"),
                        "outputPath": str(batch_dir / f"{key}.output.jsonl"),
                        "errorPath": str(batch_dir / f"{key}.error.jsonl"),
                        "status": "prepared",
                        "processed": False,
                    }
                )
            manifest["batches"].extend(records)
            _save_manifest(manifest_path, manifest)

        for record in records:
            record_specs = [spec_by_id[custom_id] for custom_id in record["customIds"]]
            _execute_batch_record(
                client,
                record,
                record_specs,
                manifest,
                manifest_path,
                results_path,
                model,
                poll_seconds,
            )

    results = _load_result_log(results_path)
    return results, [spec for spec in specs if spec.custom_id not in results]


def _write_failure_report(
    path: Path,
    failed_specs: Sequence[WordRequestSpec],
    manifest: dict[str, Any],
) -> None:
    reasons: dict[str, str] = {}
    for record in manifest["batches"]:
        for custom_id, reason in record.get("failureReasons", {}).items():
            reasons[custom_id] = reason
    _atomic_write_json(
        path,
        {
            "failed": [
                {
                    "customId": spec.custom_id,
                    "word": spec.surface_word,
                    "requestKind": spec.request_kind,
                    "reason": reasons.get(spec.custom_id, "No successful response."),
                }
                for spec in failed_specs
            ]
        },
    )


def _load_openai_client(api_key: str) -> Any:
    try:
        from openai import OpenAI  # type: ignore[import-not-found]
    except ImportError as error:
        raise GenerationError(
            "The OpenAI Python SDK is not installed. Install "
            "scripts/dictionary-generation/requirements.txt first."
        ) from error
    return OpenAI(api_key=api_key, max_retries=5, timeout=120.0)


def _new_run(
    options: CliOptions,
    work_dir: Path,
    manifest_path: Path,
    requests_path: Path,
) -> tuple[dict[str, Any], list[WordRequestSpec]]:
    if work_dir.exists():
        raise GenerationError(
            f"Work directory already exists: {work_dir}. Use --resume or choose another output name."
        )
    words, blank_count, duplicate_count = read_word_file(
        options.input_path, options.limit
    )
    print(
        f"Loaded {len(words)} distinct words "
        f"({blank_count} blank and {duplicate_count} duplicate lines skipped).",
        flush=True,
    )
    analyses = analyze_words_with_spacy(words, options.spacy_model)
    specs = make_initial_specs(words, analyses)
    work_dir.mkdir(parents=True)
    _atomic_write_json(requests_path, [asdict(spec) for spec in specs])

    manifest: dict[str, Any] = {
        "version": RUN_STATE_VERSION,
        "createdAt": datetime.now(timezone.utc).isoformat(),
        "inputPath": str(options.input_path),
        "inputSha256": _input_sha256(options.input_path),
        "outputPath": str(options.output_path),
        "model": options.model,
        "spacyModel": options.spacy_model,
        "batchSize": options.batch_size,
        "maxAttempts": options.max_attempts,
        "limit": options.limit,
        "batches": [],
        "completed": False,
    }
    _save_manifest(manifest_path, manifest)
    return manifest, specs


def _resume_run(
    options: CliOptions,
    manifest_path: Path,
    requests_path: Path,
) -> tuple[dict[str, Any], list[WordRequestSpec]]:
    if not manifest_path.exists() or not requests_path.exists():
        raise GenerationError("No resumable manifest and request registry were found.")
    manifest = _load_json(manifest_path)
    expected = {
        "inputPath": str(options.input_path),
        "outputPath": str(options.output_path),
        "inputSha256": _input_sha256(options.input_path),
        "model": options.model,
        "spacyModel": options.spacy_model,
        "batchSize": options.batch_size,
        "maxAttempts": options.max_attempts,
        "limit": options.limit,
    }
    mismatches = [
        field for field, value in expected.items() if manifest.get(field) != value
    ]
    if mismatches:
        raise GenerationError(
            "Resume options do not match the saved run: " + ", ".join(mismatches)
        )
    specs = [WordRequestSpec.from_dict(value) for value in _load_json(requests_path)]
    return manifest, specs


def run(options: CliOptions) -> None:
    if not options.input_path.is_file():
        raise GenerationError(f"Input word list does not exist: {options.input_path}")

    api_key = os.environ.get("OPENAI_API_KEY", "").strip()
    if not api_key or api_key == "YOUR_OPENAI_API_KEY":
        raise GenerationError(
            "OPENAI_API_KEY is required. Set it in the environment; do not commit the real key."
        )

    work_dir = DEFAULT_WORK_ROOT / _safe_work_name(options.output_path)
    manifest_path = work_dir / "manifest.json"
    requests_path = work_dir / "requests.json"
    results_path = work_dir / "results.jsonl"
    failure_path = options.output_path.with_suffix(
        options.output_path.suffix + ".failures.json"
    )

    if options.resume:
        manifest, all_specs = _resume_run(options, manifest_path, requests_path)
    else:
        manifest, all_specs = _new_run(options, work_dir, manifest_path, requests_path)

    if manifest.get("completed") and options.output_path.exists():
        print(f"Run is already complete: {options.output_path}", flush=True)
        return

    client = _load_openai_client(api_key)
    initial_specs = [spec for spec in all_specs if spec.request_kind == "input"]
    results, failed = run_request_phase(
        client,
        initial_specs,
        "initial",
        manifest,
        manifest_path,
        results_path,
        work_dir,
        options.model,
        options.batch_size,
        options.max_attempts,
        options.poll_seconds,
    )
    if failed:
        _write_failure_report(failure_path, failed, manifest)
        raise GenerationError(
            f"{len(failed)} input words failed after {options.max_attempts} attempts. "
            f"See {failure_path}."
        )

    missing = find_missing_lemma_identities(results, initial_specs, all_specs)
    existing_repairs = {
        _lexeme_identity(spec.required_lemma or "", spec.required_part_of_speech or "")
        for spec in all_specs
        if spec.request_kind == "repair"
    }
    new_missing = [
        identity
        for identity in missing
        if _lexeme_identity(*identity) not in existing_repairs
    ]
    if new_missing:
        print(
            f"Preparing {len(new_missing)} missing-lemma repair requests.", flush=True
        )
        repair_analyses = analyze_words_with_spacy(
            [identity[0] for identity in new_missing], options.spacy_model
        )
        all_specs.extend(make_repair_specs(new_missing, repair_analyses))
        _atomic_write_json(requests_path, [asdict(spec) for spec in all_specs])

    repair_specs = [spec for spec in all_specs if spec.request_kind == "repair"]
    if repair_specs:
        results, failed = run_request_phase(
            client,
            repair_specs,
            "repair",
            manifest,
            manifest_path,
            results_path,
            work_dir,
            options.model,
            options.batch_size,
            options.max_attempts,
            options.poll_seconds,
        )
        if failed:
            _write_failure_report(failure_path, failed, manifest)
            raise GenerationError(
                f"{len(failed)} lemma repairs failed after {options.max_attempts} attempts. "
                f"See {failure_path}."
            )

    remaining_missing = find_missing_lemma_identities(results, initial_specs, all_specs)
    if remaining_missing:
        unresolved_specs = [
            spec
            for spec in repair_specs
            if _lexeme_identity(
                spec.required_lemma or "", spec.required_part_of_speech or ""
            )
            in {_lexeme_identity(*identity) for identity in remaining_missing}
        ]
        _write_failure_report(failure_path, unresolved_specs, manifest)
        raise GenerationError(
            f"{len(remaining_missing)} referenced lemmas remain incomplete. See {failure_path}."
        )

    dataset = assemble_dataset(results, initial_specs, all_specs, options.model)
    _atomic_write_json(options.output_path, dataset)
    manifest["completed"] = True
    manifest["completedAt"] = datetime.now(timezone.utc).isoformat()
    manifest["lexemeCount"] = len(dataset["lexemes"])
    _save_manifest(manifest_path, manifest)
    print(
        f"Wrote {len(dataset['lexemes'])} import-ready lexemes to {options.output_path}.",
        flush=True,
    )


def parse_args(argv: Sequence[str] | None = None) -> CliOptions:
    parser = argparse.ArgumentParser(
        description="Generate an import-ready Portuguese dictionary JSON file through OpenAI Batch."
    )
    parser.add_argument(
        "input", type=Path, help="UTF-8 text file with one word per line"
    )
    parser.add_argument(
        "output", type=Path, help="Final normalized dictionary JSON file"
    )
    parser.add_argument("--batch-size", type=int, default=DEFAULT_BATCH_SIZE)
    parser.add_argument("--max-attempts", type=int, default=DEFAULT_MAX_ATTEMPTS)
    parser.add_argument("--poll-seconds", type=int, default=DEFAULT_POLL_SECONDS)
    parser.add_argument(
        "--limit", type=int, help="Only process the first N distinct words"
    )
    parser.add_argument(
        "--resume",
        action="store_true",
        help="Resume the saved run for this output name",
    )
    args = parser.parse_args(argv)

    if not 1 <= args.batch_size <= MAX_BATCH_REQUESTS:
        parser.error(f"--batch-size must be between 1 and {MAX_BATCH_REQUESTS}")
    if args.max_attempts < 1:
        parser.error("--max-attempts must be at least 1")
    if args.poll_seconds < 1:
        parser.error("--poll-seconds must be at least 1")
    if args.limit is not None and args.limit < 1:
        parser.error("--limit must be at least 1")

    return CliOptions(
        input_path=args.input.resolve(),
        output_path=args.output.resolve(),
        batch_size=args.batch_size,
        max_attempts=args.max_attempts,
        poll_seconds=args.poll_seconds,
        limit=args.limit,
        resume=args.resume,
        model=os.environ.get("OPENAI_MODEL", DEFAULT_MODEL).strip() or DEFAULT_MODEL,
        spacy_model=os.environ.get("SPACY_MODEL", DEFAULT_SPACY_MODEL).strip()
        or DEFAULT_SPACY_MODEL,
    )


def main() -> int:
    try:
        run(parse_args())
        return 0
    except KeyboardInterrupt:
        print("Interrupted. Re-run the same command with --resume.", file=sys.stderr)
        return 130
    except (GenerationError, OSError) as error:
        print(f"Error: {error}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
