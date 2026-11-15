import type { ImportMode, ImportOptions } from "./types";

export const usage = "npm.cmd run import:json -- <directory> [--dry-run | --verify | --update]";
export function parseArguments(args: string[]): ImportOptions {
  let directory: string | undefined;
  let mode: ImportMode = "import";
  const flags = new Set<string>();
  for (const arg of args) {
    if (arg.startsWith("-")) {
      if (!["--dry-run", "--verify", "--update"].includes(arg)) throw new Error(`Unknown option ${arg}. ${usage}`);
      if (flags.size) throw new Error(`Choose only one mode flag. ${usage}`);
      flags.add(arg); mode = arg.slice(2) as ImportMode;
    } else {
      if (directory) throw new Error(`Expected one directory argument. ${usage}`);
      directory = arg;
    }
  }
  if (!directory) throw new Error(`Directory argument is required. ${usage}`);
  return { directory, mode };
}
export function redactError(message: string, connectionString: string | undefined) {
  let safe = connectionString ? message.split(connectionString).join("[DATABASE_URL]") : message;
  if (connectionString) {
    try {
      const password = new URL(connectionString).password;
      for (const secret of new Set([password, decodeURIComponent(password)])) {
        if (secret) safe = safe.split(secret).join("[REDACTED]");
      }
    } catch { /* Malformed URLs are still redacted in full above. */ }
  }
  return safe.replace(/postgres(?:ql)?:\/\/[^\s"']+/gi, "[DATABASE_URL]");
}
