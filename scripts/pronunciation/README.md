# Generate and upload Portuguese pronunciation audio

The pronunciation CLI reads the finished dictionary JSON, generates MP3 clips
with Google Cloud Text-to-Speech, and uploads them to Cloudflare R2. Each
spelling gets one clip per locale.

| Locale | WaveNet voice |
| --- | --- |
| Brazilian Portuguese (`pt-BR`) | `pt-BR-Wavenet-C` |
| European Portuguese (`pt-PT`) | `pt-PT-Wavenet-E` |

The lookup covers Portuguese headwords, forms with a `formKind`, and
non-defective conjugations. Repeated spellings share clips. The original
dictionary JSON remains the source of the spelling and grammatical metadata.

## Set up Google Cloud and R2

Run the commands in PowerShell from the repository root. Use the project's
usual Node.js and npm setup with dev dependencies installed.

```powershell
npm.cmd install
npm.cmd run pronunciation -- --help
```

### Google Cloud

1. Select or create a Google Cloud project, link a billing account, and install
   the Google Cloud CLI. Sign in with `gcloud init` if the CLI is new to you.
2. Enable the Text-to-Speech API and authenticate the batch job with Application
   Default Credentials. The quota project is the project billed for synthesis.

```powershell
$env:GOOGLE_CLOUD_PROJECT = Read-Host 'Google Cloud project ID'
gcloud services enable texttospeech.googleapis.com --project $env:GOOGLE_CLOUD_PROJECT
gcloud auth application-default login
gcloud auth application-default set-quota-project $env:GOOGLE_CLOUD_PROJECT
```

Use the project ID, such as `portdict-audio`, as shown in the Google Cloud
console. The login opens a browser once. The auth library refreshes access tokens
during long runs. Keep these credentials on the computer running the job.
[Google setup](https://docs.cloud.google.com/text-to-speech/docs/get-started)
· [Application Default Credentials](https://docs.cloud.google.com/text-to-speech/docs/authentication)

### Cloudflare R2

1. Create an R2 bucket with Standard storage, such as `portdict-pronunciation`.
2. In R2's API token settings, create an **Object Read & Write** token scoped
   to that bucket. Copy the **Account ID**, **Access Key ID**, and **Secret
   Access Key**. The script uses the bucket's S3-compatible endpoint.
3. To play clips publicly, connect a custom domain in the bucket's **Settings**
   under **Public access**. For example, use `audio.portdict.com` if the
   domain is in the same Cloudflare account. Keep this bucket dedicated to
   audio intended for public playback.

```powershell
$env:R2_BUCKET = 'portdict-pronunciation'
$env:R2_ACCOUNT_ID = Read-Host 'Cloudflare account ID'
$env:R2_ACCESS_KEY_ID = Read-Host 'R2 access key ID'
$env:R2_SECRET_ACCESS_KEY = [System.Net.NetworkCredential]::new('', (Read-Host 'R2 secret access key' -AsSecureString)).Password
```

These variables configure the current PowerShell session. Set them again in a
new session or configure them in the environment of the machine running the
job. The CLI reads them directly from the environment. For a read-only
`verify` run, a bucket-scoped **Object Read** token also works.
[R2 credentials](https://developers.cloudflare.com/r2/api/tokens/)
· [Public bucket setup](https://developers.cloudflare.com/r2/buckets/public-buckets/)
· [CDN caching](https://developers.cloudflare.com/cache/interaction-cloudflare-products/r2/)

## Run a pilot

Create a manifest for three complete entries. Each `--entry` takes the exact
source key from the dictionary. The planner validates the input offline, prints
the clip and character totals, and saves a fingerprint of all 100 source shards.

```powershell
$work = 'scripts/dictionary-generation/work/pronunciation'
$pilot = Join-Path $work 'pilot-v2.json'
npm.cmd run pronunciation -- plan --manifest $pilot --entry pt-beber-verb --entry pt-casa-noun --entry pt-gostar-verb
```

The default source directory is `scripts/dictionary-generation/complete_dictionary`.
Pass `--source <directory>` to plan against a different set of the same 100
shards. Choose a new filename for each manifest. The planner creates the parent
directory if needed and refuses to replace an existing manifest. The default
work directory is ignored by Git.

If you already ran a pilot with `pt-BR-Wavenet-D`, create a new manifest.
The new Brazilian clips go under `v2/pt-BR/` and Portugal clips under
`v1/pt-PT/` can be reused.

The current pilot has 117 spellings, 234 clips, and 1,752 synthesis characters.
Generate it and check R2 coverage.

```powershell
npm.cmd run pronunciation -- run --manifest $pilot --max-characters 5000
npm.cmd run pronunciation -- verify --manifest $pilot
```

`verify` checks that every expected object exists and has a nonzero size. It
exits with code 1 and prints example object keys when clips are missing or empty.
Once the public domain is connected, check the response headers and play both
clips. Replace the example domain with the one you connected.

```powershell
$audioBase = 'https://audio.portdict.com'
$keys = (npm.cmd --silent run pronunciation -- keys bebo | Out-String) | ConvertFrom-Json
$brUrl = "$audioBase/$($keys.'pt-BR')"
$ptUrl = "$audioBase/$($keys.'pt-PT')"
curl.exe -I $brUrl
curl.exe -I $ptUrl
Start-Process $brUrl
Start-Process $ptUrl
```

Both responses should be HTTP 200 with `Content-Type: audio/mpeg`. Listen to
actual headwords, plurals, and verb forms in both accents. Review homographs
such as noun and verb `gosto` separately. The current spelling-based keys give
them one clip per accent, so distinct readings will need a per-entry override
before offering both readings in the UI.

## Generate the full catalog and resume later

Create a manifest without an entry filter, review its estimate, and run it.
The example character cap allows a little room above the current corpus total.
For a later snapshot, set the cap based on the new estimate and the amount of
generation you want to allow per invocation.

```powershell
$work = 'scripts/dictionary-generation/work/pronunciation'
$full = Join-Path $work 'full-v2.json'
npm.cmd run pronunciation -- plan --manifest $full
npm.cmd run pronunciation -- run --manifest $full --max-characters 11000000
npm.cmd run pronunciation -- verify --manifest $full
```

The initial snapshot contains about **1.01 million clips and 10.77 million
characters** across both accents. WaveNet synthesis is about **US$43** at the
list rate before free usage, retries, and R2 charges. At the default **500
synthesis requests/minute**, sending all the requests takes about **34 hours**.
Listing, uploading, and retries may increase total elapsed time. Run the full
job from a machine that can stay awake. Set `--requests-per-minute` lower if
your project quota or connection requires it.
[WaveNet pricing](https://cloud.google.com/text-to-speech/pricing)
· [Google quotas](https://docs.cloud.google.com/text-to-speech/quotas)
· [R2 pricing](https://developers.cloudflare.com/r2/pricing/)

If the terminal closes, an upload fails, or you stop the job, rerun the same
`run` command. Each run lists existing R2 objects and skips completed clips.
An MP3 is staged at `work/pronunciation/pending/<object-key>` under
`scripts/dictionary-generation/` until R2 confirms the upload. Keep this folder
to reuse clips after an interruption. Uploads only create absent objects.
Running one process per bucket avoids paying twice to synthesize a clip while
two processes are preparing the same upload.

`--max-characters` counts the text before every synthesis attempt, including
retries, within that invocation. Existing objects and staged uploads consume
zero characters. A cap of `0` stops the job at the first clip that needs
synthesis. If the cap leaves clips unfinished, the run exits with code 1 and
reports the remaining count. Its uploaded clips are available on the next run.

If R2 reports an empty object, inspect its key before rerunning. For a Google
HTTP 403, confirm the Text-to-Speech API is enabled, billing is linked, and the
ADC user can use the quota project. For repeated HTTP 429 responses, check the
project quota and reduce `--requests-per-minute`. An R2 authentication error
usually calls for checking the account ID, the S3 keys issued for the token,
and the token's access to the named bucket.

## Reference the audio in PortDict

An object key has the shape `<clip-version>/<locale>/<sha256-of-utf8-spelling>.mp3`.
The helper trims surrounding whitespace and normalizes the spelling to Unicode
NFC. It preserves case and accents, so `avó` and `avô` resolve to separate
clips. Use the stored display text from each headword, form, or conjugation.

When wiring up playback, calculate the keys on the server and pass the full
URLs to the audio controls. The helper uses Node's SHA-256 implementation.

```typescript
import { pronunciationObjectKey } from "@/lib/dictionary/pronunciation";

const audioBase = "https://audio.portdict.com";
const brUrl = `${audioBase}/${pronunciationObjectKey(spelling, "pt-BR")}`;
const ptUrl = `${audioBase}/${pronunciationObjectKey(spelling, "pt-PT")}`;
```

The existing Prisma query supplies the spelling used by the helper. The browser
can play the resulting public MP3 URL directly on click. The batch command
needs Google and R2 credentials. Playback needs the public URL.

For future dictionary imports, create a new manifest from the updated shards.
Run it against the same bucket, verify coverage, and then publish the
[dictionary update](../import/README.md). A new spelling gets new keys and
existing spellings reuse their clips. Each locale has its own clip version for
immutable caching. A later voice change should bump that locale's clip version
and the manifest version.
