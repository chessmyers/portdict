import "dotenv/config";
import { parseArguments, redactError } from "./cli";
import { ImportFailure, runImport } from "./runner";

async function main() {
  if (process.argv.slice(2).includes("--help")) {
    console.log("npm.cmd run import:json -- <directory> [--dry-run | --verify | --update]");
    return;
  }
  try {
    const summary = await runImport(parseArguments(process.argv.slice(2)), process.env.DATABASE_URL, console.log);
    console.log(JSON.stringify(summary, null, 2));
  } catch (error) {
    if (error instanceof ImportFailure && error.summary) {
      error.summary.status = "failed";
      console.log(redactError(JSON.stringify(error.summary, null, 2), process.env.DATABASE_URL));
    }
    console.error(redactError(error instanceof Error ? error.message : "Import failed", process.env.DATABASE_URL));
    process.exitCode = 1;
  }
}
void main();
