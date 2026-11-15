import { createHash } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { emptyCounts, type Counts, type ImportEntry, type Manifest } from "./types";
import { entrySlug, parseEntries } from "./validation";

export const shardNames = Array.from({ length: 100 }, (_, i) => `complete_dictionary_${i + 1}.json`);
export class DirectoryValidationError extends Error {
  constructor(public readonly manifest: Manifest, public readonly details: string[]) {
    super(`Dictionary validation failed; no database writes performed. ${details.join("; ")}`);
  }
}
function rawCounts(value: unknown): Counts {
  const counts = emptyCounts();
  const rows = (v: unknown): Record<string, unknown>[] => Array.isArray(v)
    ? v.filter((r): r is Record<string, unknown> => r !== null && typeof r === "object" && !Array.isArray(r)) : [];
  counts.lemmas = Array.isArray(value) ? value.length : 0;
  for (const entry of rows(value)) {
    counts.forms += Array.isArray(entry.forms) ? entry.forms.length : 0;
    counts.conjugations += Array.isArray(entry.conjugations) ? entry.conjugations.length : 0;
    counts.senses += Array.isArray(entry.senses) ? entry.senses.length : 0;
    for (const sense of rows(entry.senses)) {
      counts.translations += Array.isArray(sense.translations) ? sense.translations.length : 0;
      counts.examples += Array.isArray(sense.examples) ? sense.examples.length : 0;
    }
  }
  return counts;
}
export async function readShard(directory: string, name: string, hash?: string, onError?: (error: Error) => void) {
  const bytes = await readFile(path.join(directory, name));
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  if (hash && hash !== sha256) throw new Error(`${name}: file changed after validation; stop and rerun`);
  let value: unknown;
  try { value = JSON.parse(bytes.toString("utf8").replace(/^\uFEFF/, "")); }
  catch { throw new Error(`${name}: invalid JSON`); }
  return { sha256, counts: rawCounts(value), entries: parseEntries(value, name, onError) };
}
export async function validateDirectory(directory: string, progress: (message: string) => void = () => {}): Promise<Manifest> {
  const resolved = path.resolve(directory);
  const names = await readdir(resolved, { withFileTypes: true });
  const actual = new Set(names.filter((n) => n.name.toLowerCase().endsWith(".json") && n.isFile()).map((n) => n.name));
  const missing = shardNames.filter((n) => !actual.has(n));
  const extra = [...actual].filter((n) => !shardNames.includes(n));
  if (missing.length || extra.length) {
    throw new Error(`Expected exactly shards 1–100. Missing: ${missing.join(", ") || "none"}. Unexpected JSON files: ${extra.join(", ") || "none"}`);
  }
  const manifest: Manifest = { directory: resolved, files: [], counts: emptyCounts() };
  const keys = new Map<string, string>();
  const senses = new Map<string, string>();
  const slugs = new Map<string, string>();
  const errors: string[] = [];
  const report = (error: Error) => { errors.push(error.message); };
  function unique(map: Map<string, string>, key: string, location: string, kind: string) {
    if (map.has(key)) report(new Error(`${location}: duplicate ${kind} ${key}; first seen at ${map.get(key)}`));
    map.set(key, location);
  }
  for (const name of shardNames) {
    let shard: Awaited<ReturnType<typeof readShard>>;
    try { shard = await readShard(resolved, name, undefined, report); }
    catch (error) { report(error as Error); continue; }
    const { sha256, entries, counts } = shard;
    manifest.files.push({ name, sha256, entries: counts.lemmas });
    for (const field of Object.keys(counts) as Array<keyof Counts>) manifest.counts[field] += counts[field];
    for (const entry of entries) {
      const location = `${name} (${entry.key})`;
      unique(keys, entry.key, location, "entry key");
      unique(slugs, `${entry.language}:${entrySlug(entry)}`, location, "language/slug");
      for (const sense of entry.senses) {
        unique(senses, sense.key, `${location}.senses (${sense.key})`, "sense key");
      }
    }
    progress(`Checked ${name}: ${counts.lemmas} entries`);
  }
  if (errors.length) throw new DirectoryValidationError(manifest, errors);
  if (!manifest.counts.lemmas) throw new Error("Dictionary is empty");
  return manifest;
}
export async function* entryBatches(manifest: Manifest): AsyncGenerator<{ file: string; entries: ImportEntry[] }> {
  for (const file of manifest.files) {
    const { entries } = await readShard(manifest.directory, file.name, file.sha256);
    for (let i = 0; i < entries.length; i += 100) {
      yield { file: file.name, entries: entries.slice(i, i + 100) };
    }
  }
}
