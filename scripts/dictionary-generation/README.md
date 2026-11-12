# Sixth-pass LLM correction

Form metadata supports the following explicit values in both the correction and review schemas:

- `gender`: `MASCULINE`, `FEMININE`, `COMMON` (masculine/feminine), or `NEUTRAL` (explicit neutral-gender evidence).
- `number`: `SINGULAR`, `PLURAL`, or `BOTH` (one written form supports either number).
- `formKind`: the existing six kinds plus `NAME_VARIANT`, for a documented
  alternative personal name rather than a mere orthographic variant.

These additional gender values apply to form objects. Lemma-level gender remains
restricted to `MASCULINE`, `FEMININE`, and `COMMON`; no database schema change is involved.
Null still represents uncertainty in model proposals. Correction version 6 changes the prompt/schema fingerprint, so
older correction journals retain their existing compatibility checks.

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

## Interactive research and approval

`review_flagged_entries.py` reviews the remaining lexical flags directly from POST files, one
entry at a time. It uses `gpt-6.1-terra` and required web search to research a proposal. It does
not run the original audit again. Set `OPENAI_API_KEY` using the existing environment setup.

```powershell
# Preview one eligible entry and its API request; no key, API calls or file writes.
.\.venv-dictionary\Scripts\python.exe -X utf8 scripts\dictionary-generation\review_flagged_entries.py 1-1000 --dry-run --limit 1

# Review up to 20 flagged entries interactively. No dictionary change without acceptance.
.\.venv-dictionary\Scripts\python.exe -X utf8 scripts\dictionary-generation\review_flagged_entries.py 1-1000 --limit 20

# Resume with the same command, or return to skipped/unresolved entries explicitly.
.\.venv-dictionary\Scripts\python.exe -X utf8 scripts\dictionary-generation\review_flagged_entries.py 1-1000 --revisit-skipped --limit 20

# Apply validated proposals automatically; skip entries without an acceptable proposal.
.\.venv-dictionary\Scripts\python.exe -X utf8 scripts\dictionary-generation\review_flagged_entries.py 1-1000 --auto-accept --limit 20
```

The selector accepts a single number or inclusive range. `--limit` counts entries presented,
not requests; **Research again** explicitly incurs another research request for that entry.
The default timeout is 600 seconds, maximum output is 32,768 tokens, and each request permits
up to eight web-search tool calls. SDK retries are disabled. Research may have search/tool
charges as well as model-token charges. The reviewer never researches later entries in advance.

For each entry, the terminal displays current data, existing same-lemma destination entries,
flags, evidence links and explanations, and the complete proposed diff. Choose:

- **Accept**: approve the complete displayed proposal, including destination changes and any
  explicitly displayed last-sense entry removal. Only resolved flags are cleared.
- **Skip**: retain data/flags and defer the entry until `--revisit-skipped` is used.
- **Research again**: explicitly request a fresh proposal.
- **Quit**: stop; the saved proposal is reused on resume if its context is unchanged.

Interactive confirmation is the default. Add `--auto-accept` for unattended processing with
no keyboard prompts. It accepts every locally validated proposal that resolves at least one
flag, including KEEP decisions, POS changes, moves/merges, sense/empty-entry removals, and
obsolete-flag cleanup. Invalid proposals, research failures and all-unresolved suggestions are
skipped and deferred; auto mode never retries or researches again automatically. Unresolved
flags remain. Existing skip/resume behavior and `--limit` still apply; use `--revisit-skipped`
to include deferred entries. `--dry-run` stays read-only even with `--auto-accept`.
Automatic approvals/skips are marked `approval_mode: "auto"` in the journal; validation,
source checks, collision protection, file locks and crash recovery still apply.

Supported proposals include field corrections, POS changes, sense moves, confirmed duplicate
merges, and erroneous-sense removals. A move can affect a file outside the selected range; all
affected entries/files appear in the approval diff. Existing IDs remain stable for updates.
Moves receive locally allocated destination IDs, with old-to-new mappings recorded. Removed
IDs are not reused. Existing metadata and surviving order are preserved. Missing or unconfirmed
grammar after a POS change remains flagged. Conjugations are protected, not generated here.
When the last sense leaves an entry, its deletion is explicitly displayed and the full original
entry is archived. Unsupported, conflicting or unavailable evidence stays unresolved; an
unfamiliar meaning or absence from one dictionary is not deletion evidence.

Stale flags referring to an already removed entry/sense receive a separate confirmation to
clear only those obsolete flags, with no API call. Other flags remain. If a flag is merely in
the wrong file, the reviewer defers it for manual relocation. Duplicate entry/sense IDs are
reported; ambiguous lemmas are skipped until the IDs are resolved manually. Other lemmas can
still be reviewed. No automatic duplicate-ID renaming or deletion takes place.

`flagged-review.jsonl` contains durable requests, research responses/usage, proposals, skips,
approved before/after records, ID mappings, and commit markers. These logs may contain the
dictionary and retrieved evidence, but not the API key. Research citations must match URLs
reported by the search tool; that check does not independently prove lexical correctness.
Unchanged saved proposals require no new API call. Interrupted or failed research is never
automatically repeated: choose **Research again** explicitly. Partial approvals defer the
remaining source-entry flags rather than immediately requesting them again.

Approvals are journalled before publishing dictionary changes. Re-running the reviewer finishes
an interrupted approved transaction without another API call or approval. All affected files
are locked and checked before publication. Conflicting manual edits stop recovery without
overwriting them; keep the journal and inspect the reported conflict before proceeding. Do not
delete the journal while an approval is pending. `--dry-run` never performs recovery writes and
reports when a pending approval must first be completed by a normal run. PRE inputs and original
audit/repair journals are untouched. Use this reviewer for reviewed POS changes: the original
four-POS audit/repair command does not accept entries reclassified to other Prisma POS values.

The API uses a fixed output schema, shared instructions and tool definitions with an explicit
cache breakpoint before entry-specific context (`prompt_cache_options`, explicit mode, 30-minute
lifetime). Actual cached-input/cache-write token usage is logged. Cache hits depend on prefix
length, matching and availability; prompt caching does not cache the research result. The local
proposal journal is what avoids repeat calls after quitting. No dependencies are added; the
existing OpenAI SDK supports these request parameters.

Official references: [GPT-6.1 Terra](https://developers.openai.com/api/docs/models/gpt-6.1-terra),
[web search](https://developers.openai.com/api/docs/guides/tools-web-search), and
[prompt caching](https://developers.openai.com/api/docs/guides/prompt-caching).

## Complete missing sense data in POST

`complete_missing_sense_data.py` processes a numbered file or inclusive range directly in
`POST-llm-correction-adjs-nouns-adverbs-and-verbs`. It reads only numbered data files, including
entries listed in companion flagged reports. Existing flagged reports and audit/review journals
are preserved. Paths are relative to the script, regardless of the working directory.

```powershell
# Preview files 1 through 1000. No key, network, locks or output writes.
.\.venv-dictionary\Scripts\python.exe -X utf8 scripts\dictionary-generation\complete_missing_sense_data.py 1-1000 --dry-run

# Set OPENAI_API_KEY in your environment, then update file 4 in place.
.\.venv-dictionary\Scripts\python.exe -X utf8 scripts\dictionary-generation\complete_missing_sense_data.py 4

# Process up to ten eligible entries from files 10 through 100.
.\.venv-dictionary\Scripts\python.exe -X utf8 scripts\dictionary-generation\complete_missing_sense_data.py 10-100 --limit 10

# Resume saved work without repeating completed requests.
.\.venv-dictionary\Scripts\python.exe -X utf8 scripts\dictionary-generation\complete_missing_sense_data.py 10-100

# Explicitly make another attempt for failed/interrupted requests or invalid responses.
.\.venv-dictionary\Scripts\python.exe -X utf8 scripts\dictionary-generation\complete_missing_sense_data.py 10-100 --retry-errors

# Reconsider file 755 under the new policy and retry its previously failed requests.
.\.venv-dictionary\Scripts\python.exe -X utf8 scripts\dictionary-generation\complete_missing_sense_data.py 755 --retry-errors

# Retry file 106's saved missing-example failures using the corrected version-3 schema.
.\.venv-dictionary\Scripts\python.exe -X utf8 scripts\dictionary-generation\complete_missing_sense_data.py 106 --retry-errors
```

A sense qualifies when any of `definitionEn`, `translations` or `examples` is absent/null,
the English definition is blank, or either array is empty. Nonempty fields are preserved
exactly; this command does not audit partial objects inside populated arrays. Malformed field
types are reported and that entry is skipped. Entries with no senses are left unchanged.
The entire selected range is checked for missing files, invalid structure and duplicate keys
before calls or writes. Reclassified entries using any existing Prisma POS are supported.

One sequential `gpt-6-luna` Responses API request handles all eligible senses in an entry,
using its other senses as context. The model chooses KEEP or DELETE for each:

- KEEP fills only requested fields: an English definition, 1–3 ordered English translations,
  and/or one natural bilingual example. Populated fields and all unrelated metadata are retained.
- DELETE requires a concrete reason for an invalid meaning, a non-meaning grammatical heading,
  a duplicate of a surviving sibling, or a meaning the model cannot confidently interpret for the
  given spelling/POS (`deleteKind=UNINTERPRETABLE`). An unclear cross-reference is removed if the
  model cannot resolve it. Interpretable rare, historical, regional and technical senses are retained.
  A missing generated example, incomplete model response or request failure remains a retryable
  error; it does not trigger deletion. New REVIEW responses fail validation.

Version 3 sends a strict schema tailored to the entry's exact missing fields. A KEEP decision
must contain every requested field: nonblank English definition text, 1–3 translations, and/or
exactly one bilingual example, as applicable. Requested fields cannot be null, omitted or empty;
already populated fields must be null in the patch. DELETE has a separate schema branch requiring
null enrichment fields. This fixes the earlier nullable schema that permitted KEEP responses with
`examples: null` and caused the whole entry's patch to fail local validation. Responses are still
validated locally before publication. Refused, truncated or otherwise failed requests remain errors.

Validated decisions are applied automatically. Removing the last sense removes the entry;
its complete original record and all removed senses/reasons are archived in
`<n>-missing-data.jsonl`. Surviving keys and order values remain unchanged. No replacement
senses, POS changes, Portuguese-definition rewrites or conjugation changes are generated.
The model uses its lexical knowledge and supplied context, without web research; local
validation enforces structure and allowed changes, but does not independently verify meaning.
Existing flags are not cleared or updated, including flags referring to a removed sense;
the separate flagged-entry reviewer can handle those stale flags.

The dedicated journal stores requests, raw responses, usage, errors, before/after entry records,
and publication markers, without the API key. Keep it alongside its numbered file. It uses the
existing per-file lock and atomic UTF-8/LF output writer. Changes are journalled before publication;
rerunning finishes interrupted publication or applies an unchanged saved response without another
call. A torn final journal append is ignored and repaired on the next append. Conflicting external
edits stop publication without overwriting them. Inspect the reported conflict before continuing;
do not delete a journal containing pending publication. A dry run reports pending publication but
never performs recovery writes.

SDK retries are disabled. A failed/interrupted request or invalid result is preserved and skipped
until `--retry-errors`. Existing version-1 and version-2 journals remain readable and pending
publications still recover normally. Old REVIEW outcomes automatically receive a fresh model request
on the next normal run, using only the senses still missing data. They are not blindly converted
into deletions: the new request can KEEP an interpretable sense or DELETE an uninterpretable one.
Old failures still require `--retry-errors`, which creates a fresh request using the corrected
schema; completed enrichment remains intact. Keep the existing journals when retrying. The
`--revisit-unresolved` flag is accepted for compatibility but is no longer needed. Manual changes
to an entry make it new context and may cause a new request. The timeout defaults to 600 seconds and
`--max-output-tokens` defaults to 16384; changing the token limit also changes request context.
`--limit` counts entries processed this run, including recovered responses and failed calls,
but excluding deferred saved failures. Progress and the final JSON summary report candidate,
filled, deleted and failed counts, policy rechecks, and planned/actual calls. Processing errors return
exit code 1. Run the mocked Python tests using the
`unittest discover` command above; they never call the live API.
