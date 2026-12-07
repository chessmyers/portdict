import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  normalizePronunciationSpelling,
  PRONUNCIATION_LOCALES,
  PRONUNCIATION_VERSION,
  PRONUNCIATION_VOICES,
} from "../../lib/dictionary/pronunciation";
import { entryBatches, validateDirectory } from "../import/files";

export const DEFAULT_DICTIONARY_SOURCE = "scripts/dictionary-generation/complete_dictionary";
export const PRONUNCIATION_WORK_DIRECTORY = "scripts/dictionary-generation/work/pronunciation";

export type PronunciationManifest = {
  version: typeof PRONUNCIATION_VERSION;
  voices: typeof PRONUNCIATION_VOICES;
  sourceFingerprint: string;
  entryKeys: string[];
  spellings: string[];
};

export function characterCount(spelling: string): number {
  return [...spelling].length;
}

export function pronunciationTotals(spellings: readonly string[]) {
  const characters = spellings.reduce((total, spelling) => total + characterCount(spelling), 0)
    * PRONUNCIATION_LOCALES.length;
  return {
    spellings: spellings.length,
    clips: spellings.length * PRONUNCIATION_LOCALES.length,
    characters,
    estimatedSynthesisUsd: characters * 4 / 1_000_000,
  };
}

function validSpelling(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 && !value.includes("\0")
    && value === normalizePronunciationSpelling(value) && Buffer.byteLength(value, "utf8") <= 5_000;
}

export async function planPronunciation(directory: string, entryKeys: readonly string[]): Promise<PronunciationManifest> {
  const source = await validateDirectory(directory);
  const selectedKeys = new Set(entryKeys);
  const foundKeys = new Set<string>();
  const spellings = new Set<string>();

  function addSpelling(text: string, entryKey: string) {
    const spelling = normalizePronunciationSpelling(text);
    if (!validSpelling(spelling)) throw new Error(`${entryKey}: invalid spelling for synthesis`);
    spellings.add(spelling);
  }

  for await (const { entries } of entryBatches(source)) {
    for (const entry of entries) {
      if (entry.language !== "PT" || (selectedKeys.size && !selectedKeys.has(entry.key))) continue;
      if (selectedKeys.size) foundKeys.add(entry.key);
      addSpelling(entry.text, entry.key);
      for (const form of entry.forms ?? []) {
        if (form.formKind) addSpelling(form.form, entry.key);
      }
      for (const form of entry.conjugations ?? []) {
        if (!form.isDefective) addSpelling(form.form, entry.key);
      }
    }
  }

  const missing = [...selectedKeys].filter((key) => !foundKeys.has(key));
  if (missing.length) throw new Error(`Portuguese entry keys not found: ${missing.join(", ")}`);
  if (!spellings.size) throw new Error("The source contains no Portuguese spellings to synthesize.");

  return {
    version: PRONUNCIATION_VERSION,
    voices: PRONUNCIATION_VOICES,
    sourceFingerprint: createHash("sha256").update(JSON.stringify(source.files)).digest("hex"),
    entryKeys: [...selectedKeys].sort(),
    spellings: [...spellings].sort(),
  };
}

export async function writePronunciationManifest(file: string, manifest: PronunciationManifest): Promise<void> {
  await mkdir(path.dirname(file), { recursive: true });
  const contents = { ...manifest, totals: pronunciationTotals(manifest.spellings) };
  await writeFile(file, JSON.stringify(contents, null, 2) + "\n", { encoding: "utf8", flag: "wx" });
}

export async function readPronunciationManifest(file: string): Promise<PronunciationManifest> {
  const contents = await readFile(file, "utf8");
  let manifest: Partial<PronunciationManifest>;
  try {
    manifest = JSON.parse(contents.replace(/^\uFEFF/, ""));
  } catch {
    throw new Error(`${file}: invalid manifest JSON`);
  }

  if (!manifest || manifest.version !== PRONUNCIATION_VERSION
    || PRONUNCIATION_LOCALES.some((locale) => manifest.voices?.[locale] !== PRONUNCIATION_VOICES[locale])) {
    throw new Error(`${file}: expected a ${PRONUNCIATION_VERSION} manifest with the configured WaveNet voices. Run plan with a new manifest filename.`);
  }

  const { sourceFingerprint, entryKeys, spellings } = manifest;
  if (typeof sourceFingerprint !== "string" || !/^[a-f0-9]{64}$/.test(sourceFingerprint)
    || !Array.isArray(entryKeys) || entryKeys.some((key) => typeof key !== "string" || !key.startsWith("pt-"))
    || !Array.isArray(spellings) || !spellings.length
    || spellings.some((spelling, index) => !validSpelling(spelling) || (index > 0 && spellings[index - 1] >= spelling))) {
    throw new Error(`${file}: invalid manifest metadata or unsorted, duplicate, or invalid spellings`);
  }

  return {
    version: PRONUNCIATION_VERSION,
    voices: PRONUNCIATION_VOICES,
    sourceFingerprint,
    entryKeys,
    spellings,
  };
}
