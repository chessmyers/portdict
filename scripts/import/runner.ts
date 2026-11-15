import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { Client } from "pg";
import { differencePaths, entryMatches, expectedContent, storedContent } from "./content";
import { assertDatabaseEnums } from "./database-validation";
import { DirectoryValidationError, entryBatches, validateDirectory } from "./files";
import { checkOwnership, readGraphs, writeBatch, type BatchResult } from "./store";
import type { ImportOptions, Manifest } from "./types";

export const IMPORT_LOCK = [1742049421, 1] as const;
export type Summary = {
  status: "success" | "failed"; mode: ImportOptions["mode"];
  files: Manifest["files"]; counts: Manifest["counts"];
  inserted: number; unchanged: number; updated: number;
  verified: number; mismatches: number; details: string[];
  lastCommittedBatch: string | null; elapsedMs: number;
};
export class ImportFailure extends Error {
  constructor(message: string, public readonly summary?: Summary) { super(message); }
}
export async function runImport(
  options: ImportOptions,
  connectionString: string | undefined,
  progress: (message: string) => void = () => {},
): Promise<Summary> {
  const start = Date.now();
  let manifest: Manifest;
  try { manifest = await validateDirectory(options.directory, progress); }
  catch (error) {
    if (!(error instanceof DirectoryValidationError)) throw error;
    throw new ImportFailure(error.message, {
      status: "failed", mode: options.mode, files: error.manifest.files, counts: error.manifest.counts,
      inserted: 0, unchanged: 0, updated: 0, verified: 0, mismatches: error.details.length,
      details: error.details.slice(0, 20), lastCommittedBatch: null, elapsedMs: Date.now() - start,
    });
  }
  const summary: Summary = {
    status: "success", mode: options.mode, files: manifest.files, counts: manifest.counts,
    inserted: 0, unchanged: 0, updated: 0, verified: 0, mismatches: 0, details: [],
    lastCommittedBatch: null, elapsedMs: 0,
  };
  if (options.mode === "dry-run") { summary.elapsedMs = Date.now() - start; return summary; }
  if (!connectionString) {
    summary.status = "failed"; summary.elapsedMs = Date.now() - start;
    throw new ImportFailure("DATABASE_URL is required outside --dry-run", summary);
  }
  const lock = new Client({ connectionString, connectionTimeoutMillis: 10_000 });
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString, max: 3, connectionTimeoutMillis: 10_000 }) });
  let locked = false;
  try {
    await lock.connect();
    const result = await lock.query<{ locked: boolean }>("SELECT pg_try_advisory_lock($1, $2) AS locked", [...IMPORT_LOCK]);
    locked = result.rows[0].locked;
    if (!locked) throw new Error("Another dictionary importer or verifier is running against this database");
    // If the locking connection fails, never continue with an unlocked writer.
    let lockLost = false;
    lock.on("error", () => { lockLost = true; });
    lock.on("end", () => { lockLost = true; });
    const checkLock = () => { if (lockLost) throw new Error("Importer lock connection was lost; stop and rerun"); };
    await assertDatabaseEnums(lock);
    progress("Database enum compatibility checked");
    const recordMismatch = (key: string, detail: string) => {
      summary.mismatches++;
      if (summary.details.length < 20) summary.details.push(`${key}: ${detail}`);
    };
    async function inspect(verify: boolean) {
      for await (const { file, entries } of entryBatches(manifest)) {
        checkLock();
        const rows = await readGraphs(prisma, entries);
        await checkOwnership(prisma, entries, rows);
        const byKey = new Map(rows.map((r) => [r.sourceKey, r]));
        for (const entry of entries) {
          const row = byKey.get(entry.key);
          if (!row) {
            if (verify) recordMismatch(entry.key, "missing lemma");
          } else if (!entryMatches(entry, row)) {
            if (verify || options.mode !== "update") {
              recordMismatch(entry.key, differencePaths(expectedContent(entry, row.slug), storedContent(row)).join(", "));
            }
          } else if (verify) summary.verified++;
        }
        progress(`${verify ? "Verified" : "Preflight checked"} ${file}: through ${entries.at(-1)!.key}`);
      }
    }
    if (options.mode !== "verify") {
      await inspect(false);
      if (summary.mismatches) throw new Error(`${summary.mismatches} existing entries differ; no writes performed. Use --update explicitly. ${summary.details.join("; ")}`);
      for await (const { file, entries } of entryBatches(manifest)) {
        checkLock();
        const result: BatchResult = await writeBatch(prisma, entries, options.mode === "update", checkLock);
        summary.inserted += result.inserted; summary.unchanged += result.unchanged; summary.updated += result.updated;
        summary.lastCommittedBatch = `${file}: through ${entries.at(-1)!.key}`;
        progress(`Committed ${summary.lastCommittedBatch}; inserted=${summary.inserted}, unchanged=${summary.unchanged}, updated=${summary.updated}`);
      }
    }
    await inspect(true);
    checkLock();
    if (summary.mismatches) throw new Error(`Verification failed for ${summary.mismatches} entries. ${summary.details.join("; ")}`);
    return summary;
  } catch (error) {
    summary.status = "failed";
    throw new ImportFailure(error instanceof Error ? error.message : "Import failed", summary);
  } finally {
    summary.elapsedMs = Date.now() - start;
    // Ending the dedicated session releases its advisory lock, including on failure.
    const cleanup = await Promise.allSettled([prisma.$disconnect(), lock.end()]);
    if (cleanup.some((result) => result.status === "rejected")) {
      if (summary.status === "success") {
        summary.status = "failed";
        throw new ImportFailure("Database connection cleanup failed after verification; inspect the summary", summary);
      }
      progress("Database connection cleanup also failed; the original import error is reported above");
    }
  }
}
