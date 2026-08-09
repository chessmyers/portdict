# OpenAI dictionary generator

This offline Python utility converts a UTF-8 text file containing one
Portuguese word per line into the normalized JSON dataset accepted by the
project's Prisma import pipeline. It does not run as part of the Next.js app and
does not write to PostgreSQL.

The generator uses spaCy as an initial linguistic signal, then submits one
OpenAI Responses API request for every distinct case-insensitive input spelling
through the Batch API. Diacritics remain significant, so `por` and `pôr` are
both processed. The model can return multiple analyses for ambiguous words. For
example, `como` can remain an adverb or conjunction headword while also linking
to the verb `comer` as a conjugated form.

Generated lexical content is unreviewed. Treat the file as candidate seed data,
review representative samples before importing it, and confirm that you have
the right to use and redistribute the source word list.

## Setup

Use Python 3.11 or newer in a virtual environment. From the repository root on
Windows:

```powershell
py -m venv .venv-dictionary
.\.venv-dictionary\Scripts\python.exe -m pip install -r scripts\dictionary-generation\requirements.txt
.\.venv-dictionary\Scripts\python.exe -m spacy download pt_core_news_sm
```

Set the API key only in the current environment. Never put a real key in this
repository:

```powershell
$env:OPENAI_API_KEY="YOUR_OPENAI_API_KEY"
```

Optional environment overrides are:

- `OPENAI_MODEL`, defaulting to `gpt-5.6-luna`.
- `SPACY_MODEL`, defaulting to `pt_core_news_sm`.

## Run

Start with a small paid sample before submitting the whole language:

```powershell
.\.venv-dictionary\Scripts\python.exe scripts\dictionary-generation\generate_dictionary.py C:\path\to\portuguese-words.txt scripts\dictionary-generation\output\portuguese-dictionary.sample.json --limit 10
```

For the complete file, remove `--limit`:

```powershell
.\.venv-dictionary\Scripts\python.exe scripts\dictionary-generation\generate_dictionary.py C:\path\to\portuguese-words.txt scripts\dictionary-generation\output\portuguese-dictionary.json
```

The default batch contains 1,000 word requests. Adjust it for the Batch queue
limit on your OpenAI usage tier with `--batch-size`. The script processes one
batch at a time, polls until it reaches a terminal state, downloads the raw
JSONL results, and retries failed or invalid word responses up to three times.
Batch jobs can take up to 24 hours, so a complete run can be long-lived.

If the process is interrupted, repeat the exact command and add `--resume`:

```powershell
.\.venv-dictionary\Scripts\python.exe scripts\dictionary-generation\generate_dictionary.py C:\path\to\portuguese-words.txt scripts\dictionary-generation\output\portuguese-dictionary.json --resume
```

The saved input path, file hash, output path, model, spaCy model, batch size,
attempt count, and limit must match. Run state and raw Batch files are kept in
`scripts/dictionary-generation/work/<output-name>/`.

Other options:

```text
--batch-size N     Requests per Batch input file (default 1000, maximum 50000)
--max-attempts N   Attempts for failed/refused/invalid responses (default 3)
--poll-seconds N   Batch status polling interval (default 60)
--limit N          Process only the first N distinct words
--resume           Continue a saved run for the same output name
```

The script refuses to publish the final JSON if a word still fails or an
inflection cannot be connected to a complete lemma. Details are written beside
the requested output as `<output>.failures.json`.

## Output and import

The final file is an import-ready object with `schemaVersion`, `source`, and a
large `lexemes` array. It intentionally omits Prisma IDs, slugs, normalized
search fields, and English target-lemma relationships; the existing loader
derives the database fields and supports translation text without a target
lemma row.

After reviewing the generated file, import it as a controlled database
operation:

```powershell
npm.cmd run import:json -- scripts\dictionary-generation\output\portuguese-dictionary.json --replace-source
```

`--replace-source` replaces prior rows from
`openai-portuguese-dictionary-v1`. Do not run imports during a Vercel build.

## Offline tests

The tests do not call OpenAI and do not require the spaCy language model:

```powershell
.\.venv-dictionary\Scripts\python.exe -m unittest discover scripts\dictionary-generation -p "test_*.py"
```
