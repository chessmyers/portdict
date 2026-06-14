import "dotenv/config";

import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { importNormalizedLexicalDataset } from "./prisma-loader";
import { parseNormalizedLexicalDataset } from "./validation";

type CliOptions = {
  filePath: string;
  replaceSource: boolean;
};

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const connectionString = process.env.DATABASE_URL;

  if (!connectionString) {
    throw new Error("DATABASE_URL is required to import dictionary data.");
  }

  const rawJson = await readFile(resolve(options.filePath), "utf8");
  const dataset = parseNormalizedLexicalDataset(JSON.parse(rawJson));
  const adapter = new PrismaPg({ connectionString });
  const prisma = new PrismaClient({ adapter });

  try {
    await prisma.$connect();

    const counts = await importNormalizedLexicalDataset(prisma, dataset, {
      replaceSource: options.replaceSource,
    });

    console.info(
      `Imported ${counts.lemmas} lemmas, ${counts.senses} senses, ${counts.translations} translations, ${counts.examples} examples, ${counts.forms} forms, and ${counts.conjugations} conjugations from ${dataset.source.sourceId}.`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

function parseArgs(args: string[]): CliOptions {
  const replaceSource = args.includes("--replace-source");
  const positional = args.filter((arg) => !arg.startsWith("--"));
  const [filePath] = positional;

  if (!filePath) {
    throw new Error(
      "Usage: npm.cmd run import:json -- <path-to-normalized-json> [--replace-source]",
    );
  }

  return {
    filePath,
    replaceSource,
  };
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

