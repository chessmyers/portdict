import {
  FormKind, Gender, GrammaticalNumber, Language, PartOfSpeech,
  PortugueseUsageRegion, UsageLabel,
} from "@prisma/client";
import type { Client } from "pg";

const requiredEnums: Record<string, readonly string[]> = {
  Language: Object.values(Language), PartOfSpeech: Object.values(PartOfSpeech),
  Gender: Object.values(Gender), FormKind: Object.values(FormKind),
  GrammaticalNumber: Object.values(GrammaticalNumber),
  PortugueseUsageRegion: Object.values(PortugueseUsageRegion), UsageLabel: Object.values(UsageLabel),
};

export async function assertDatabaseEnums(client: Client): Promise<void> {
  const result = await client.query<{ name: string; value: string }>(`
    SELECT type.typname AS name, value.enumlabel AS value
    FROM pg_type AS type
    JOIN pg_namespace AS namespace ON namespace.oid = type.typnamespace
    JOIN pg_enum AS value ON value.enumtypid = type.oid
    WHERE namespace.nspname = current_schema() AND type.typname = ANY($1::text[])
  `, [Object.keys(requiredEnums)]);
  const missing = Object.entries(requiredEnums).flatMap(([name, values]) => {
    const available = new Set(result.rows.filter((row) => row.name === name).map((row) => row.value));
    return values.filter((value) => !available.has(value)).map((value) => `${name}.${value}`);
  });
  if (missing.length) {
    throw new Error(`Database enum values are missing: ${missing.join(", ")}. Run npm.cmd run db:migrate:deploy before importing. No writes performed.`);
  }
}
