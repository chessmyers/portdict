import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import {
  pronunciationObjectKey,
  pronunciationObjectPrefix,
  PRONUNCIATION_LOCALES,
  type PronunciationLocale,
} from "../../lib/dictionary/pronunciation";
import { characterCount } from "./manifest";

export type PronunciationStore = {
  list: (prefix: string) => AsyncIterable<{ key: string; size: number }>;
  upload: (key: string, audio: Buffer) => Promise<"uploaded" | "existing">;
};

export type Synthesizer = (spelling: string, locale: PronunciationLocale) => Promise<Buffer>;

export class RetryableSynthesisError extends Error {
  constructor(message: string, public readonly retryAfterMs = 0) {
    super(message);
  }
}

function* clips(spellings: readonly string[]) {
  for (const spelling of spellings) {
    for (const locale of PRONUNCIATION_LOCALES) {
      yield { spelling, locale, key: pronunciationObjectKey(spelling, locale) };
    }
  }
}

async function readInventory(store: PronunciationStore, signal?: AbortSignal) {
  const inventory = new Map<string, number>();
  for (const locale of PRONUNCIATION_LOCALES) {
    signal?.throwIfAborted();
    for await (const object of store.list(pronunciationObjectPrefix(locale))) {
      signal?.throwIfAborted();
      inventory.set(object.key, object.size);
    }
  }
  return inventory;
}

function coverage(spellings: readonly string[], inventory: ReadonlyMap<string, number>) {
  const result = {
    expected: spellings.length * PRONUNCIATION_LOCALES.length,
    present: 0,
    missing: 0,
    empty: 0,
    missingExamples: [] as string[],
    emptyExamples: [] as string[],
  };

  for (const { key } of clips(spellings)) {
    const size = inventory.get(key);
    if (size === undefined) {
      result.missing++;
      if (result.missingExamples.length < 10) result.missingExamples.push(key);
    } else if (size === 0) {
      result.empty++;
      if (result.emptyExamples.length < 10) result.emptyExamples.push(key);
    } else {
      result.present++;
    }
  }
  return result;
}

export async function verifyPronunciation(spellings: readonly string[], store: PronunciationStore) {
  return coverage(spellings, await readInventory(store));
}

async function readStagedClip(file: string): Promise<Buffer | undefined> {
  let audio: Buffer;
  try {
    audio = await readFile(file);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return undefined;
    throw error;
  }
  if (!audio.length) throw new Error(`Staged MP3 is empty: ${file}`);
  return audio;
}

async function stageClip(file: string, audio: Buffer): Promise<void> {
  if (!audio.length) throw new Error("WaveNet returned no audio bytes.");
  await mkdir(path.dirname(file), { recursive: true });
  const temporaryFile = `${file}.${randomUUID()}.tmp`;
  try {
    await writeFile(temporaryFile, audio, { flag: "wx" });
    await rename(temporaryFile, file);
  } finally {
    await rm(temporaryFile, { force: true });
  }
}

type RunOptions = {
  stageDirectory: string;
  requestsPerMinute: number;
  maxCharacters?: number;
  signal?: AbortSignal;
  progress?: (message: string) => void;
};

export async function runPronunciation(
  spellings: readonly string[],
  store: PronunciationStore,
  synthesize: Synthesizer,
  { stageDirectory, requestsPerMinute, maxCharacters, signal, progress }: RunOptions,
) {
  const inventory = await readInventory(store, signal);
  const initial = coverage(spellings, inventory);
  if (initial.empty) {
    throw new Error(`R2 has ${initial.empty} empty clips. Inspect them before retrying. Example: ${initial.emptyExamples[0]}`);
  }
  const counts = {
    expected: initial.expected,
    alreadyStored: initial.present,
    uploaded: 0,
    storedDuringRun: 0,
    reusedStaged: 0,
    synthesized: 0,
    charactersAttempted: 0,
    remaining: initial.missing,
  };
  progress?.(`Found ${initial.present} of ${initial.expected} clips in R2. ${initial.missing} to upload.`);

  let failure: string | undefined;
  const jobs = clips(spellings);
  const intervalMs = 60_000 / requestsPerMinute;
  let nextRequestAt = 0;

  async function synthesizeClip(spelling: string, locale: PronunciationLocale): Promise<Buffer> {
    const characters = characterCount(spelling);
    for (let attempt = 0; ; attempt++) {
      let remainingWait = nextRequestAt - performance.now();
      while (remainingWait > 0) {
        await delay(remainingWait, undefined, { signal });
        remainingWait = nextRequestAt - performance.now();
      }
      signal?.throwIfAborted();
      if (failure) throw new Error("Generation stopped after a failed clip.");
      if (maxCharacters !== undefined && counts.charactersAttempted + characters > maxCharacters) {
        throw new Error(`The --max-characters limit (${maxCharacters}) would be exceeded by the next synthesis attempt.`);
      }
      counts.charactersAttempted += characters;
      nextRequestAt = performance.now() + intervalMs;

      try {
        return await synthesize(spelling, locale);
      } catch (error) {
        if (!(error instanceof RetryableSynthesisError) || attempt >= 3) throw error;
        const backoff = 500 * (2 ** attempt) + Math.random() * 250;
        await delay(Math.max(backoff, error.retryAfterMs), undefined, { signal });
      }
    }
  }

  async function worker() {
    while (!failure && !signal?.aborted && counts.remaining > 0) {
      const job = jobs.next();
      if (job.done) return;
      const { key, spelling, locale } = job.value;
      if (inventory.has(key)) continue;

      const file = path.join(stageDirectory, key);
      try {
        let audio = await readStagedClip(file);
        if (audio) {
          counts.reusedStaged++;
        } else {
          audio = await synthesizeClip(spelling, locale);
          await stageClip(file, audio);
          counts.synthesized++;
        }
        const upload = await store.upload(key, audio);
        if (upload === "uploaded") counts.uploaded++;
        else counts.storedDuringRun++;
        counts.remaining--;
        await rm(file, { force: true });
        const completed = counts.uploaded + counts.storedDuringRun;
        if (completed % 500 === 0) {
          progress?.(`Stored ${completed} clips this run. ${counts.remaining} remaining.`);
        }
      } catch (error) {
        if (!signal?.aborted) {
          const message = error instanceof Error ? error.message : "Unknown error";
          failure ??= `${key} (${spelling}): ${message}`;
        }
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(16, counts.remaining) }, () => worker()));
  return { ...counts, interrupted: signal?.aborted ?? false, failure };
}
