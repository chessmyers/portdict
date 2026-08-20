"""Shared Kaikki normalization helpers for the filtered dictionary workflow.

This module deliberately has no command-line entry point. The public workflow
is ``convert_filtered_kaikki_dictionary.py``; it owns vocabulary selection,
paths, reporting, and file output. Helpers here normalize Kaikki records into
the repository's schema-v2 lemma, sense, form, translation, example, and
conjugation shapes.

Kaikki's Portuguese Wiktionary extract does not supply every field required by
a completed bilingual sense. Unknown English definitions and unpaired examples
remain explicit enrichment gaps rather than being fabricated.
"""

from __future__ import annotations

import hashlib
import json
import re
import unicodedata
from collections import Counter
from pathlib import Path
from typing import Any, Iterable, Sequence


SCHEMA_VERSION = 2
PART_OF_SPEECH_MAP = {
    "noun": "NOUN",
    "verb": "VERB",
    "adj": "ADJECTIVE",
    "adv": "ADVERB",
    "conj": "CONJUNCTION",
    "prep": "PREPOSITION",
    "postp": "PREPOSITION",
    "pron": "PRONOUN",
    "article": "ADJECTIVE",
    "det": "ADJECTIVE",
    "num": "ADJECTIVE",
    "intj": "INTERJECTION",
    "phrase": "PHRASE",
    "prep_phrase": "PHRASE",
    "proverb": "PHRASE",
    "contraction": "PHRASE",
}
PART_OF_SPEECH_ORDER = {
    value: index for index, value in enumerate(dict.fromkeys(PART_OF_SPEECH_MAP.values()))
}

FORM_OF_TAGS = {"form-of", "alt-of"}
SKIPPED_FORM_VALUES = {"-", "—"}
PORTUGUESE_USAGE_REGIONS = {"BRAZIL", "PORTUGAL"}

_BRAZIL_MARKERS = {
    "brazil",
    "brazilian",
    "brazilian-portuguese",
    "portuguese-brazil",
}
_PORTUGAL_MARKERS = {
    "european-portuguese",
    "portugal",
    "portuguese-portugal",
}


def normalize_identity(value: str) -> str:
    return unicodedata.normalize("NFC", value.strip()).casefold()


def normalize_key_component(value: str) -> str:
    decomposed = unicodedata.normalize("NFD", value.strip().casefold())
    without_marks = "".join(
        character for character in decomposed if unicodedata.category(character) != "Mn"
    )
    return re.sub(r"[^a-z0-9]+", "-", without_marks).strip("-")


def iter_jsonl(path: Path) -> Iterable[tuple[int, dict[str, Any]]]:
    with path.open("r", encoding="utf-8-sig") as handle:
        for line_number, raw_line in enumerate(handle, start=1):
            if not raw_line.strip():
                continue
            try:
                entry = json.loads(raw_line)
            except json.JSONDecodeError as error:
                raise ValueError(
                    f"Invalid JSON on line {line_number} of {path}: {error}"
                ) from error
            if isinstance(entry, dict):
                yield line_number, entry


def _string_list(value: Any) -> list[str]:
    if not isinstance(value, list):
        return []
    return [item.strip() for item in value if isinstance(item, str) and item.strip()]


def _entry_tags(entry: dict[str, Any]) -> set[str]:
    return {tag.casefold() for tag in _string_list(entry.get("tags"))}


def _sense_tags(sense: dict[str, Any]) -> set[str]:
    return {tag.casefold() for tag in _string_list(sense.get("tags"))}


def _sense_definition(sense: dict[str, Any]) -> str | None:
    glosses = _string_list(sense.get("glosses"))
    return glosses[-1] if glosses else None


def _sense_definition_en(sense: dict[str, Any]) -> str | None:
    """Return an explicitly supplied English gloss without translating it."""

    for field in ("definitionEn", "definition_en", "english_gloss"):
        value = sense.get(field)
        if isinstance(value, str) and value.strip():
            return value.strip()
    return None


def _normalized_markers(value: dict[str, Any]) -> set[str]:
    markers: set[str] = set()
    for field in ("tags", "raw_tags", "topics"):
        for item in _string_list(value.get(field)):
            normalized = re.sub(r"[^a-z]+", "-", item.casefold()).strip("-")
            if normalized:
                markers.add(normalized)
    return markers


def extract_usage_region(value: dict[str, Any]) -> str | None:
    """Map explicit Kaikki regional labels to the normalized enum."""

    explicit = value.get("usageRegion")
    if explicit in PORTUGUESE_USAGE_REGIONS:
        return explicit

    markers = _normalized_markers(value)
    has_brazil = bool(markers.intersection(_BRAZIL_MARKERS))
    has_portugal = bool(markers.intersection(_PORTUGAL_MARKERS))
    if has_brazil == has_portugal:
        return None
    return "BRAZIL" if has_brazil else "PORTUGAL"


def extract_is_irregular(entry: dict[str, Any], part_of_speech: str) -> bool | None:
    """Return verb regularity only when Kaikki labels it explicitly."""

    if part_of_speech != "VERB":
        return None
    explicit = entry.get("isIrregular")
    if isinstance(explicit, bool):
        return explicit
    tags = _entry_tags(entry)
    if "irregular" in tags:
        return True
    if "regular" in tags:
        return False
    return None


def _is_form_of_sense(sense: dict[str, Any]) -> bool:
    return bool(_sense_tags(sense).intersection(FORM_OF_TAGS)) or isinstance(
        sense.get("form_of"), list
    )


def is_form_of_entry(entry: dict[str, Any]) -> bool:
    if _entry_tags(entry).intersection(FORM_OF_TAGS):
        return True
    senses = entry.get("senses")
    usable_senses = [sense for sense in senses or [] if isinstance(sense, dict)]
    return bool(usable_senses) and all(_is_form_of_sense(sense) for sense in usable_senses)


def extract_form_targets(entry: dict[str, Any]) -> list[str]:
    targets: list[str] = []
    seen: set[str] = set()
    for sense in entry.get("senses") or []:
        if not isinstance(sense, dict):
            continue
        for target in sense.get("form_of") or []:
            if not isinstance(target, dict):
                continue
            word = target.get("word")
            if not isinstance(word, str) or not word.strip():
                continue
            identity = normalize_identity(word)
            if identity not in seen:
                targets.append(word.strip())
                seen.add(identity)
    return targets


def extract_form_description(entry: dict[str, Any]) -> str | None:
    for sense in entry.get("senses") or []:
        if isinstance(sense, dict):
            definition = _sense_definition(sense)
            if definition:
                return definition
    return None


def extract_gender(entry: dict[str, Any], part_of_speech: str) -> str | None:
    if part_of_speech != "NOUN":
        return None
    tags = _entry_tags(entry)
    for tag, gender in (
        ("feminine", "FEMININE"),
        ("masculine", "MASCULINE"),
        ("common", "COMMON"),
    ):
        if tag in tags:
            return gender
    return None


def new_builder(
    word: str,
    part_of_speech: str,
    gender: str | None,
    is_irregular: bool | None = None,
    usage_region: str | None = None,
) -> dict[str, Any]:
    return {
        "text": word.strip(),
        "partOfSpeech": part_of_speech,
        "gender": gender,
        "isIrregular": is_irregular,
        "usageRegion": usage_region,
        "senses": [],
        "senseDefinitions": set(),
        "forms": {},
        "conjugations": {},
    }


def add_form(builder: dict[str, Any], form: str, description: str | None = None) -> None:
    cleaned = form.strip()
    identity = normalize_identity(cleaned)
    if (
        not cleaned
        or cleaned in SKIPPED_FORM_VALUES
        or identity == normalize_identity(builder["text"])
        or any(
            normalize_identity(conjugation["form"]) == identity
            for conjugation in builder["conjugations"].values()
        )
    ):
        return
    candidate: dict[str, Any] = {"form": cleaned}
    if description:
        candidate["description"] = description.strip()
    builder["forms"].setdefault(identity, candidate)


def _person_from_tags(tags: set[str]) -> str | None:
    for source, target in (
        ("first-person", "first"),
        ("second-person", "second"),
        ("third-person", "third"),
    ):
        if source in tags:
            return target
    return None


def _number_from_tags(tags: set[str]) -> str | None:
    if "singular" in tags:
        return "singular"
    if "plural" in tags:
        return "plural"
    return None


def conjugation_from_form(form_entry: dict[str, Any]) -> dict[str, Any] | None:
    form = form_entry.get("form")
    if not isinstance(form, str) or not form.strip() or form.strip() in SKIPPED_FORM_VALUES:
        return None

    tags = {tag.casefold() for tag in _string_list(form_entry.get("tags"))}
    mood: str | None = None
    tense: str | None = None

    if "gerund" in tags:
        mood, tense = "gerund", "present"
    elif "participle" in tags:
        mood, tense = "participle", "past"
    elif "imperative" in tags:
        mood = "imperative"
        tense = "negative" if "negative" in tags else "affirmative"
    elif "infinitive" in tags:
        mood = "infinitive"
        tense = "personal" if "personal" in tags else "impersonal"
    elif "conditional" in tags or ("future" in tags and "past" in tags):
        mood, tense = "conditional", "present"
    elif "subjunctive" in tags or "conjunctive" in tags:
        mood = "subjunctive"
        if "future" in tags:
            tense = "future"
        elif "past" in tags or "continuative" in tags:
            tense = "imperfect"
        elif "present" in tags:
            tense = "present"
    elif "indicative" in tags:
        mood = "indicative"
        if "pluperfect" in tags:
            tense = "pluperfect"
        elif "future" in tags:
            tense = "future"
        elif "past" in tags and "continuative" in tags:
            tense = "imperfect"
        elif "past" in tags:
            tense = "preterite"
        elif "present" in tags:
            tense = "present"

    if not mood or not tense:
        return None

    result: dict[str, Any] = {
        "form": form.strip(),
        "mood": mood,
        "tense": tense,
    }
    person = _person_from_tags(tags)
    number = _number_from_tags(tags)
    if person:
        result["person"] = person
    if number:
        result["number"] = number
    return result


def add_top_level_forms(
    builder: dict[str, Any], entry: dict[str, Any], stats: Counter[str]
) -> None:
    forms = entry.get("forms")
    if not isinstance(forms, list):
        return

    for form_entry in forms:
        if not isinstance(form_entry, dict):
            continue
        tags = {tag.casefold() for tag in _string_list(form_entry.get("tags"))}
        if "canonical" in tags:
            continue
        form = form_entry.get("form")
        if not isinstance(form, str):
            continue

        if builder["partOfSpeech"] == "VERB":
            conjugation = conjugation_from_form(form_entry)
            if conjugation:
                key = (
                    conjugation["mood"],
                    conjugation["tense"],
                    conjugation.get("person"),
                    conjugation.get("number"),
                    normalize_identity(conjugation["form"]),
                )
                if key not in builder["conjugations"]:
                    builder["conjugations"][key] = conjugation
                    stats["conjugations"] += 1
                continue

        before = len(builder["forms"])
        add_form(builder, form)
        if len(builder["forms"]) > before:
            stats["searchForms"] += 1


def _translation_sense_index(value: Any) -> int | None:
    if isinstance(value, int) and value >= 1:
        return value
    if isinstance(value, str) and value.isdigit() and int(value) >= 1:
        return int(value)
    return None


def _bilingual_examples(
    sense: dict[str, Any], stats: Counter[str]
) -> list[dict[str, str]]:
    examples: list[dict[str, str]] = []
    seen: set[tuple[str, str]] = set()
    for source_example in sense.get("examples") or []:
        if not isinstance(source_example, dict):
            continue
        portuguese = source_example.get("text") or source_example.get("portuguese")
        english = source_example.get("translation") or source_example.get("english")
        if not isinstance(portuguese, str) or not portuguese.strip():
            continue
        if not isinstance(english, str) or not english.strip():
            stats["portugueseExamplesNeedingEnglish"] += 1
            continue
        pair = (portuguese.strip(), english.strip())
        if pair in seen:
            continue
        seen.add(pair)
        examples.append({"portuguese": pair[0], "english": pair[1]})
        stats["bilingualExamples"] += 1
    return examples


def _english_translations(
    translations: Sequence[dict[str, Any]], stats: Counter[str]
) -> list[dict[str, Any]]:
    normalized: list[dict[str, Any]] = []
    seen: set[str] = set()
    for translation in translations:
        word = translation.get("word")
        if not isinstance(word, str) or not word.strip():
            continue
        identity = normalize_identity(word)
        if identity in seen:
            continue
        seen.add(identity)
        normalized.append(
            {
                "text": word.strip(),
                "language": "EN",
                "order": len(normalized) + 1,
            }
        )
        stats["translations"] += 1
    return normalized


def add_senses(builder: dict[str, Any], entry: dict[str, Any], stats: Counter[str]) -> None:
    source_senses = [
        sense
        for sense in entry.get("senses") or []
        if isinstance(sense, dict) and not _is_form_of_sense(sense)
    ]
    english_translations = [
        translation
        for translation in entry.get("translations") or []
        if isinstance(translation, dict)
        and translation.get("lang_code") == "en"
        and isinstance(translation.get("word"), str)
        and translation["word"].strip()
    ]

    for source_index, sense in enumerate(source_senses, start=1):
        definition = _sense_definition(sense)
        if not definition:
            stats["sensesWithoutGloss"] += 1
            continue
        definition_identity = normalize_identity(definition)
        if definition_identity in builder["senseDefinitions"]:
            continue

        examples = _bilingual_examples(sense, stats)

        matching_translations = []
        for translation in english_translations:
            translation_index = _translation_sense_index(translation.get("sense_index"))
            if translation_index == source_index or (
                translation_index is None and len(source_senses) == 1
            ):
                matching_translations.append(translation)
            elif translation_index is None:
                stats["ambiguousEnglishTranslations"] += 1

        normalized_translations = _english_translations(matching_translations, stats)
        builder["senses"].append(
            {
                "definitionEn": _sense_definition_en(sense),
                "definitionPt": definition,
                "usageRegion": extract_usage_region(sense),
                "translations": normalized_translations,
                "examples": examples,
            }
        )
        if not builder["senses"][-1]["definitionEn"]:
            stats["englishDefinitionGaps"] += 1
        if not examples:
            stats["senseExampleGaps"] += 1
        if not normalized_translations:
            stats["translationGaps"] += 1
        builder["senseDefinitions"].add(definition_identity)
        stats["senses"] += 1


def build_dataset(entries: Iterable[dict[str, Any]]) -> tuple[dict[str, Any], dict[str, Any]]:
    builders: dict[tuple[str, str], dict[str, Any]] = {}
    pending_forms: list[tuple[str, str, str, str | None]] = []
    stats: Counter[str] = Counter()

    for entry in entries:
        stats["inputRecords"] += 1
        if entry.get("lang_code") != "pt":
            continue
        stats["portugueseRecords"] += 1

        source_pos = entry.get("pos")
        part_of_speech = PART_OF_SPEECH_MAP.get(source_pos)
        if not part_of_speech:
            stats[f"skippedPos:{source_pos or 'missing'}"] += 1
            continue

        word = entry.get("word")
        if not isinstance(word, str) or not word.strip():
            stats["recordsWithoutWord"] += 1
            continue

        if is_form_of_entry(entry):
            targets = extract_form_targets(entry)
            if not targets:
                stats["formOfRecordsWithoutTarget"] += 1
                continue
            description = extract_form_description(entry)
            for target in targets:
                pending_forms.append((target, part_of_speech, word.strip(), description))
            stats["formOfRecords"] += 1
            continue

        identity = (normalize_identity(word), part_of_speech)
        builder = builders.setdefault(
            identity,
            new_builder(
                word,
                part_of_speech,
                extract_gender(entry, part_of_speech),
                extract_is_irregular(entry, part_of_speech),
                extract_usage_region(entry),
            ),
        )
        if not builder.get("gender"):
            builder["gender"] = extract_gender(entry, part_of_speech)
        if builder.get("isIrregular") is None:
            builder["isIrregular"] = extract_is_irregular(entry, part_of_speech)
        if builder.get("usageRegion") is None:
            builder["usageRegion"] = extract_usage_region(entry)
        add_senses(builder, entry, stats)
        add_top_level_forms(builder, entry, stats)
        stats["headwordRecords"] += 1

    undefined_identities = [
        identity for identity, builder in builders.items() if not builder["senses"]
    ]
    stats["discardedHeadwordsWithoutSenses"] = len(undefined_identities)
    for identity in undefined_identities:
        del builders[identity]

    for target, part_of_speech, form, description in pending_forms:
        builder = builders.get((normalize_identity(target), part_of_speech))
        if not builder:
            stats["unresolvedFormReferences"] += 1
            continue
        before = len(builder["forms"])
        add_form(builder, form, description)
        if len(builder["forms"]) > before:
            stats["searchForms"] += 1

    identities = sorted(
        builders,
        key=lambda identity: (
            normalize_key_component(builders[identity]["text"]),
            PART_OF_SPEECH_ORDER.get(identity[1], 999),
            identity[0],
        ),
    )
    keys = assign_keys(builders, identities)
    lexemes = [finalize_lexeme(builders[identity], keys[identity]) for identity in identities]
    stats["lexemes"] = len(lexemes)

    dataset = {
        "schemaVersion": SCHEMA_VERSION,
        "source": {
            "sourceId": "kaikki-ptwiktionary-v1",
            "name": "Portuguese Wiktionary via Kaikki/Wiktextract",
            "url": "https://kaikki.org/ptwiktionary/",
            "license": "CC BY-SA 4.0 and GFDL",
            "attribution": (
                "Portuguese Wiktionary data extracted by Wiktextract and distributed "
                "by Kaikki.org. Glosses remain in Portuguese; content is unreviewed."
            ),
            "confidence": 60,
            "sourceQuality": 55,
            "isManualOverride": False,
        },
        "lexemes": lexemes,
    }
    report = {
        "counts": dict(sorted(stats.items())),
        "warnings": [
            "Definitions are Portuguese Wiktionary glosses, not English definitions.",
            "Only paired Portuguese-English examples are emitted; unpaired "
            "Portuguese examples remain enrichment gaps.",
            "English translation candidates are nested under the matching sense "
            "and ordered from one.",
            "Conjugation tables contain only forms that can be mapped safely from "
            "Kaikki tags and may be incomplete.",
            "Unsupported parts of speech are skipped and counted as skippedPos:<value>.",
        ],
    }
    return dataset, report


def assign_keys(
    builders: dict[tuple[str, str], dict[str, Any]],
    identities: Sequence[tuple[str, str]],
) -> dict[tuple[str, str], str]:
    assigned: dict[tuple[str, str], str] = {}
    used: set[str] = set()
    for identity in identities:
        builder = builders[identity]
        component = normalize_key_component(builder["text"])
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


def finalize_lexeme(builder: dict[str, Any], key: str) -> dict[str, Any]:
    lexeme: dict[str, Any] = {
        "key": key,
        "text": builder["text"],
        "language": "PT",
        "partOfSpeech": builder["partOfSpeech"],
    }
    if builder.get("gender"):
        lexeme["gender"] = builder["gender"]
    if builder.get("isIrregular") is not None:
        lexeme["isIrregular"] = builder["isIrregular"]
    if builder.get("usageRegion"):
        lexeme["usageRegion"] = builder["usageRegion"]

    forms = sorted(builder["forms"].values(), key=lambda item: normalize_identity(item["form"]))
    if forms:
        lexeme["forms"] = forms

    senses = [
        {
            "key": f"{key}-sense-{index:03d}",
            "definitionEn": sense["definitionEn"],
            "definitionPt": sense["definitionPt"],
            "order": index,
            "translations": sense["translations"],
            "examples": sense["examples"],
            **(
                {"usageRegion": sense["usageRegion"]}
                if sense.get("usageRegion")
                else {}
            ),
        }
        for index, sense in enumerate(builder["senses"], start=1)
    ]
    if senses:
        lexeme["senses"] = senses

    conjugations = sorted(
        builder["conjugations"].values(),
        key=lambda item: (
            item["mood"],
            item["tense"],
            item.get("person") or "",
            item.get("number") or "",
            normalize_identity(item["form"]),
        ),
    )
    if conjugations:
        lexeme["conjugations"] = conjugations
    return lexeme
