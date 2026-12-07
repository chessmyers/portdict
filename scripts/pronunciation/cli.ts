import path from "node:path";
import { parseArgs } from "node:util";
import {
  normalizePronunciationSpelling,
  pronunciationObjectKey,
  PRONUNCIATION_LOCALES,
} from "../../lib/dictionary/pronunciation";
import { createWaveNetSynthesizer } from "./google";
import {
  DEFAULT_DICTIONARY_SOURCE,
  planPronunciation,
  PRONUNCIATION_WORK_DIRECTORY,
  pronunciationTotals,
  readPronunciationManifest,
  writePronunciationManifest,
} from "./manifest";
import { runPronunciation, verifyPronunciation, type Synthesizer } from "./pipeline";
import { createR2Store } from "./r2";

const usage = `Usage from the repository root:
  npm.cmd run pronunciation -- plan --manifest <file> [--source <directory>] [--entry <source-key> ...]
  npm.cmd run pronunciation -- run --manifest <file> [--requests-per-minute <count>] [--max-characters <count>]
  npm.cmd run pronunciation -- verify --manifest <file>
  npm.cmd run pronunciation -- keys <spelling>

See scripts/pronunciation/README.md for cloud setup and a pilot run.`;

function environment(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} is required. See scripts/pronunciation/README.md.`);
  return value;
}

function integer(value: string, flag: string, min: number): number {
  const number = Number(value);
  if (!/^\d+$/.test(value) || !Number.isSafeInteger(number) || number < min) {
    throw new Error(`${flag} must be an integer of at least ${min}.`);
  }
  return number;
}

async function main() {
  const [command, ...args] = process.argv.slice(2);
  if (!command || command === "--help" || args.includes("--help")) {
    console.log(usage);
    return;
  }
  if (command === "keys") {
    if (args.length !== 1 || !normalizePronunciationSpelling(args[0])) throw new Error("keys expects one nonempty spelling.");
    const keys = Object.fromEntries(PRONUNCIATION_LOCALES.map((locale) => [locale, pronunciationObjectKey(args[0], locale)]));
    console.log(JSON.stringify(keys, null, 2));
    return;
  }
  if (command !== "plan" && command !== "run" && command !== "verify") {
    throw new Error(`Unknown command ${command}.\n${usage}`);
  }

  const { values } = parseArgs({
    args,
    options: {
      manifest: { type: "string" },
      source: { type: "string" },
      entry: { type: "string", multiple: true },
      "requests-per-minute": { type: "string" },
      "max-characters": { type: "string" },
    },
  });
  const file = values.manifest;
  if (!file) throw new Error("--manifest <file> is required.");
  if (command !== "plan" && (values.source !== undefined || values.entry !== undefined)) {
    throw new Error("--source and --entry are only supported by plan.");
  }
  if (command !== "run" && (values["requests-per-minute"] !== undefined || values["max-characters"] !== undefined)) {
    throw new Error("--requests-per-minute and --max-characters are only supported by run.");
  }

  if (command === "plan") {
    const source = values.source ?? DEFAULT_DICTIONARY_SOURCE;
    console.log(`Validating and reading the dictionary shards in ${source}`);
    const manifest = await planPronunciation(source, values.entry ?? []);
    await writePronunciationManifest(file, manifest);
    console.log(JSON.stringify({ manifest: path.resolve(file), ...pronunciationTotals(manifest.spellings) }, null, 2));
    return;
  }

  const manifest = await readPronunciationManifest(file);
  const store = createR2Store({
    accountId: environment("R2_ACCOUNT_ID"),
    bucket: environment("R2_BUCKET"),
    accessKeyId: environment("R2_ACCESS_KEY_ID"),
    secretAccessKey: environment("R2_SECRET_ACCESS_KEY"),
  });
  console.log(`Reading the R2 inventory for ${manifest.version}`);

  if (command === "verify") {
    const result = await verifyPronunciation(manifest.spellings, store);
    console.log(JSON.stringify(result, null, 2));
    if (result.missing || result.empty) process.exitCode = 1;
    return;
  }

  const requestsPerMinute = integer(values["requests-per-minute"] ?? "500", "--requests-per-minute", 1);
  const characterLimit = values["max-characters"];
  const maxCharacters = characterLimit === undefined ? undefined : integer(characterLimit, "--max-characters", 0);
  let synthesizer: Synthesizer | undefined;
  const synthesize: Synthesizer = (spelling, locale) => {
    synthesizer ??= createWaveNetSynthesizer(environment("GOOGLE_CLOUD_PROJECT"));
    return synthesizer(spelling, locale);
  };

  const controller = new AbortController();
  const stop = () => {
    console.error("Stopping after in-flight work finishes. Rerun this manifest to resume.");
    controller.abort();
  };
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);
  try {
    const { failure, ...result } = await runPronunciation(manifest.spellings, store, synthesize, {
      stageDirectory: path.join(PRONUNCIATION_WORK_DIRECTORY, "pending"),
      requestsPerMinute,
      maxCharacters,
      signal: controller.signal,
      progress: console.log,
    });
    console.log(JSON.stringify(result, null, 2));
    if (failure) console.error(failure);
    if (result.interrupted) process.exitCode = 130;
    else if (failure || result.remaining) process.exitCode = 1;
  } catch (error) {
    if (!controller.signal.aborted) throw error;
    process.exitCode = 130;
  } finally {
    process.off("SIGINT", stop);
    process.off("SIGTERM", stop);
  }
}

void main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Pronunciation command failed.");
  process.exitCode = 1;
});
