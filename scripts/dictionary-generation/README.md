# Sixth-pass LLM correction

`correct_entries_with_openai.py` audits the bare entry arrays in
`output/sixth_pass_correct_data_with_llm/PRE-llm-correction-adjs-nouns-adverbs-and-verbs`.
It writes to the adjacent `POST-llm-correction-adjs-nouns-adverbs-and-verbs` directory.
Paths are resolved from the script, so the working directory does not affect the data paths.

The existing `.venv-dictionary` and `requirements.txt` include the OpenAI SDK.
Set `OPENAI_API_KEY` in your environment, or replace `API_KEY_PLACEHOLDER` locally.
Do not commit a real API key. The unchanged placeholder is rejected before any calls or output writes.

From the repository root:

```powershell
# Preview every prompt and response schema for file 1; no key, network or writes.
.\.venv-dictionary\Scripts\python.exe -X utf8 scripts\dictionary-generation\correct_entries_with_openai.py 1 --dry-run

# Process file 4.
.\.venv-dictionary\Scripts\python.exe -X utf8 scripts\dictionary-generation\correct_entries_with_openai.py 4

# Preview or repair request errors in an existing POST file.
.\.venv-dictionary\Scripts\python.exe -X utf8 scripts\dictionary-generation\correct_entries_with_openai.py 1 --repair --dry-run
.\.venv-dictionary\Scripts\python.exe -X utf8 scripts\dictionary-generation\correct_entries_with_openai.py 1 --repair

# Process files 10 through 100 inclusively, at most eight files at a time.
.\.venv-dictionary\Scripts\python.exe -X utf8 scripts\dictionary-generation\correct_entries_with_openai.py 10-100 --workers 8

# Run the mocked Python tests without live API calls.
.\.venv-dictionary\Scripts\python.exe -X utf8 -m unittest discover -s scripts\dictionary-generation -p "test_*.py" -v
```

Entries run sequentially within each file. Each entry receives one `gpt-6-luna`
Responses API request with a strict JSON Schema. SDK retries are disabled.
The schema fixes the existing sense count, restricts sense keys, and requires exactly one example
for a usable sense. A sense preserved as uncertain must return all regenerated fields null;
populated definitions with null examples are no longer valid API output. Array sizes are bounded.
All selected inputs and recovery journals are checked before requests start.
`--timeout` sets seconds per request (default 180); `--max-output-tokens` defaults to 32768.
The model's default reasoning effort is used. Prompts omit conjugation tables and request
only applicable regenerated fields, rather than complete entries.

## Output and review

For input `1.json`, the script produces:

- `1.json`: merged entries in their original order.
- `1-flagged.json`: review records `{entryKey, senseKey?, field, reason}`; `[]` when none exist.
- `1-calls.jsonl`: durable input fingerprint, exact system/user prompts and schemas,
  returned JSON, request outcomes, response IDs and usage when available.
- `.1-calls.lock`: reusable OS lock file preventing concurrent writers for the same file.

Prompts are printed before each call, followed by its returned JSON or explicit failure.
Each console event is a flushed JSON line tagged with the file number and entry key.
Concurrent files can interleave events, but never individual event text. No API key is logged.
The input files are never changed. Outputs are atomically published after each outcome;
until completion they contain corrected processed entries and untouched remaining entries.
`file_summary.completed` indicates progress, and `run_summary` distinguishes operational
failures from lexical review flags. Output JSON uses UTF-8 without a BOM and a final newline.

The audit fills missing noun gender, regenerates noun/adjective forms, and regenerates
definitions, English translations, usage labels and one bilingual example per sense.
Populated noun gender is preserved and suspected errors are flagged. Existing senses retain
their identities, order and meanings; empty senses receive confidently known established meanings
for the supplied POS. Definitions/examples default to contemporary Brazilian Portuguese, with
regional and historical meanings retained and labeled. Entry/source metadata, notes, conjugations,
`isIrregular`, and every other field outside the authorized patch are preserved.
Surviving forms, translations and examples keep their relative order and metadata; new children
are appended, and translation orders are assigned consecutively from 1.

Uncertain old forms are preserved exactly using their original zero-based index
(`field: "forms[2]"`), while confident additions, corrections and removals still apply.
Uncertain new forms are omitted and described in a `forms` flag. A wholly uncertain
replacement preserves the old forms array. Uncertain definitions preserve the entire sense;
uncertain labels/translations/examples preserve only that field. Entry-wide POS concerns
preserve the whole entry; sense-specific POS concerns preserve that sense. Unidentifiable
empty senses remain empty/missing and are flagged. The model uses its knowledge and input
context; flags and strict JSON validation do not constitute independent lexical verification.
Legacy translation objects without `language` are accepted as context. When regenerated
English text matches such an object, its metadata is retained and `language: "EN"` is supplied
by the generated patch; uncertain translations remain unchanged.

API errors, refusals, truncation and unusable patches preserve the whole entry, produce a
`field: "request"` flag, and continue to the next entry without retrying. If otherwise valid
patches omit examples or nullable fields/senses, usable fields are retained and the missing
data gets a request flag. Redundant forms equal to the lemma are removed automatically.
Flags describe uncertainty about replacements; confidently corrected old errors are applied.
Lexical flags alone
do not fail the run; operational failures produce exit code 1. Invalid preflight data also returns 1.
An interrupted CLI run returns 130 after in-flight workers finish recording outcomes.

## Resume and fresh runs

Use `--repair` for existing POST files with request errors, including files generated by the
older schema. It first recovers usable saved patches whose input context still matches the
current entry, then makes at most one new call per remaining request-error entry per invocation.
Recovered definitions/translations are included in the repair context and retained while missing
data is filled. When all other required data is present, the repair request contains only the senses
missing examples and asks only for bilingual sentences. Every requested sense must return a sentence
pair or an explicit uncertainty reason; empty/null examples cannot satisfy that schema. Definitions,
forms and other existing fields remain unchanged during these example-only repairs.
Version 5 also targets the named missing fields in `Incomplete patch` request errors. It asks only
for those fields, returning one `{field, senseKey, value}` or `{field, senseKey, reason}` row per target.
This covers gender, forms, definitions, translations, labels and examples. Proper names may retain
their original spelling as English translations. Empty forms/labels arrays are valid; translations
and examples must be nonempty. Existing meaning/POS concerns require an uncertainty reason instead
of a guessed replacement. Explicit uncertainty preserves the old value and becomes a review-only
flag, so it is not automatically requested again. Other fields and unrelated flags are retained.
Fields already filled manually, including valid empty forms/labels arrays, clear stale incomplete
request flags without a new API call. Failed targeted calls remain retryable with the same narrow
scope; other request failures retain the existing full-audit fallback.
Successful entries and review-only flags are untouched. Fields changed from PRE
are retained, so manual edits are preserved. PRE inputs must still match the original audit.
Repair calls are appended to `<n>-repair-calls.jsonl`; the original audit journal is retained.
Saved repair outcomes can also be recovered if publication was interrupted. Repeating
`--repair` explicitly retries remaining request errors; it does not automatically retry a call.
`--repair --dry-run` previews which entries need new calls without modifying files or using a key.
`--repair` and `--overwrite` cannot be combined.

Version 4 recovers gender/forms flags incorrectly attached to an existing sense by making them
entry-level and retaining the sense key in the reason. The flagged gender/forms values are preserved.
Matching saved responses can be recovered by `--repair` without another API call; other unresolved
request errors may still require calls.

Versions 2 through 5 change the prompt/merge contract, so an older normal journal cannot be resumed using the
plain command. Use `--repair` to retain its successful output, or `--overwrite` for a fresh audit.

Repeat the same command to resume automatically. The journal must match the input bytes,
model, prompt, schema, implementation version and maximum output token setting.
Worker count and timeout may change. Completed results are replayed and output files rebuilt
without new calls. A fully attempted run can be replayed without an API key.

Each request is flushed to the journal before network activity. If an interrupted request has
no recorded result, it is flagged and preserved without automatically calling again: its API
outcome cannot be known safely. A torn final journal line is discarded during recovery;
the last complete request, if present, still prevents a repeated attempt. Failed entries also
remain failed on resume. Review their flags before deliberately starting a new run.

To explicitly discard a selected file's existing outputs/journal and make fresh calls, use
`--overwrite`. This repeats calls for all entries in the selected files and may incur charges.
Existing outputs without a valid journal, changed inputs, or incompatible journals require
this explicit option. Publication failures stop the affected file; other files continue.
Durable outcomes remain recoverable even if only one of the two JSON outputs was published.

Official API references: [GPT-6 Luna](https://developers.openai.com/api/docs/models/gpt-6-luna)
and [Structured Outputs](https://developers.openai.com/api/docs/guides/structured-outputs?api-mode=responses).
