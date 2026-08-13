from pathlib import Path

SOURCE_FILE = Path("scripts/dictionary-generation/input/portuguese-words.txt")
FILTERED_FILE = Path(
    "scripts/dictionary-generation/input/portuguese-words.filtered.txt"
)
REMOVED_FILE = Path("scripts/dictionary-generation/input/portuguese-words.removed.txt")

CLITICS = {
    "me",
    "te",
    "se",
    "nos",
    "vos",
    "lhe",
    "lhes",
    "lo",
    "la",
    "los",
    "las",
    "lho",
    "lha",
    "lhos",
    "lhas",
}

kept = []
removed = []

for raw_line in SOURCE_FILE.read_text(encoding="utf-8-sig").splitlines():
    word = raw_line.strip()

    if not word:
        continue

    hyphen_parts = word.lower().split("-")
    contains_attached_pronoun = any(part in CLITICS for part in hyphen_parts[1:])

    if contains_attached_pronoun:
        removed.append(word)
    else:
        kept.append(word)

FILTERED_FILE.write_text("\n".join(kept) + "\n", encoding="utf-8")
REMOVED_FILE.write_text("\n".join(removed) + "\n", encoding="utf-8")

print(f"Kept: {len(kept):,}")
print(f"Removed: {len(removed):,}")
