import { prisma } from "@/lib/prisma";
import { Prisma } from "@prisma/client";
import { suggestionEditDistanceLimit } from "./suggestions";
import type { SearchSuggestionCandidate, SuggestionStage } from "./types";

type CandidateRow = Omit<SearchSuggestionCandidate, "formLabel"> & { formLabel: string | null };

function prefixUpperBound(prefix: string) {
  const characters = Array.from(prefix);
  while (characters.length > 0) {
    const last = characters.pop()!.codePointAt(0)!;
    if (last < 0x10ffff) {
      // UTF-8 sorts in code point order under the C collation.
      return characters.join("") + String.fromCodePoint(last === 0xd7ff ? 0xe000 : last + 1);
    }
  }
  return null;
}

function prefixFilter(column: Prisma.Sql, prefix: string) {
  const upper = prefixUpperBound(prefix);
  const upperFilter = upper === null ? Prisma.empty : Prisma.sql`AND ${column} COLLATE "C" < ${upper}`;
  return Prisma.sql`${column} COLLATE "C" >= ${prefix} ${upperFilter}`;
}

function matchFilter(column: Prisma.Sql, query: string, stage: SuggestionStage) {
  if (stage === "prefix") return prefixFilter(column, query);

  const escaped = query.replace(/[\\%_]/g, "\\$&");
  if (stage === "substring") {
    return Prisma.sql`${column} LIKE ${`%${escaped}%`} AND ${column} NOT LIKE ${`${escaped}%`}`;
  }

  const distance = suggestionEditDistanceLimit(query);
  const length = Array.from(query).length;
  return Prisma.sql`${column} % ${query} AND ${column} NOT LIKE ${`%${escaped}%`}
    AND length(${column}) BETWEEN ${length - distance} AND ${length + distance}`;
}

function candidateOrder(normalized: Prisma.Sql, display: Prisma.Sql, query: string, stage: SuggestionStage) {
  const similarity = stage === "typo" ? Prisma.sql`similarity(${normalized}, ${query}) DESC,` : Prisma.empty;
  return Prisma.sql`${similarity} ${normalized} COLLATE "C", ${display} COLLATE "C", entry.id COLLATE "C"`;
}

function candidateQuery(query: string, stage: SuggestionStage, limit: number) {
  const lemmaTerm = Prisma.sql`entry."normalizedText"`;
  const aliasTerm = Prisma.sql`entry."normalizedTerm"`;
  const formTerm = Prisma.sql`entry."normalizedForm"`;
  const translationMatch = Array.from(query).length < 3
    ? Prisma.sql`${lemmaTerm} COLLATE "C" = ${query}`
    : prefixFilter(lemmaTerm, query);

  const translationCandidates = stage === "prefix" ? Prisma.sql`
    UNION ALL (
      SELECT entry.id, entry.text, entry."normalizedText", definition."lemmaId", 'translation',
        NULL::text, NULL::text, NULL::text, definition.text, definition."order", entry."order"
      FROM "Translation" entry
      JOIN "Definition" definition ON definition.id = entry."definitionId"
      JOIN "Lemma" root ON root.id = definition."lemmaId" AND root.language = 'PT'
      WHERE entry.language = 'EN' AND ${translationMatch}
      ORDER BY entry."normalizedText" COLLATE "C", definition."order", entry."order", entry.id COLLATE "C"
      LIMIT ${limit}
    )` : Prisma.empty;

  // Keep each posting separate through the candidate limit so homographs and matched senses reach the ranker.
  return Prisma.sql`
    WITH candidates (id, text, "normalizedText", "lemmaId", source, "formSource", description,
      "formLabel", "senseText", "senseOrder", "translationOrder") AS (
      (
        SELECT entry.id, entry.text, entry."normalizedText", entry.id, 'lemma',
          NULL::text, NULL::text, NULL::text, NULL::text, 0, 0
        FROM "Lemma" entry
        WHERE ${matchFilter(lemmaTerm, query, stage)}
        ORDER BY ${candidateOrder(lemmaTerm, Prisma.sql`entry.text`, query, stage)}
        LIMIT ${limit}
      ) UNION ALL (
        SELECT entry.id, entry.term, entry."normalizedTerm", entry."lemmaId", 'form', 'alias',
          entry.description, CASE WHEN entry."formKind" = 'INFLECTION' AND entry.number = 'PLURAL' THEN 'Plural' END,
          NULL::text, 0, 0
        FROM "SearchAlias" entry
        WHERE ${matchFilter(aliasTerm, query, stage)}
        ORDER BY ${candidateOrder(aliasTerm, Prisma.sql`entry.term`, query, stage)}
        LIMIT ${limit}
      ) UNION ALL (
        SELECT entry.id, entry.form, entry."normalizedForm", entry."lemmaId", 'form', 'conjugation',
          entry.description, NULL::text, NULL::text, 0, 0
        FROM "ConjugationForm" entry
        WHERE NOT entry."isDefective" AND ${matchFilter(formTerm, query, stage)}
        ORDER BY ${candidateOrder(formTerm, Prisma.sql`entry.form`, query, stage)}
        LIMIT ${limit}
      ) ${translationCandidates}
    )
    SELECT candidate.text, candidate."normalizedText", candidate.source, candidate."formSource",
      candidate.description, candidate."formLabel",
      jsonb_build_object(
        'id', root.id, 'sourceKey', root."sourceKey", 'text', root.text, 'normalizedText', root."normalizedText",
        'language', root.language, 'partOfSpeech', root."partOfSpeech", 'slug', root.slug, 'gender', root.gender,
        'contractionParts', root."contractionParts", 'shortDefinition', coalesce(candidate."senseText", first_sense.text)
      ) AS lemma
    FROM candidates candidate
    JOIN "Lemma" root ON root.id = candidate."lemmaId"
    LEFT JOIN LATERAL (
      SELECT definition.text FROM "Definition" definition
      WHERE definition."lemmaId" = root.id AND candidate.source <> 'translation'
      ORDER BY definition."order", definition.id LIMIT 1
    ) first_sense ON true
    ORDER BY candidate."normalizedText" COLLATE "C", candidate."senseOrder", candidate."translationOrder",
      candidate.text COLLATE "C", candidate.id COLLATE "C"
  `;
}

export async function findPostgresSuggestionCandidates(query: string, limit: number, stage: SuggestionStage) {
  const shortlistLimit = Math.min(80, Math.max(limit, stage === "typo" ? 64 : 20));
  const sql = candidateQuery(query, stage, shortlistLimit);
  const rows = stage === "typo"
    ? await prisma.$transaction(async (tx) => {
      // Keep the trigram threshold scoped to this query on the pooled connection.
      await tx.$executeRaw`SET LOCAL pg_trgm.similarity_threshold = 0.18`;
      return tx.$queryRaw<CandidateRow[]>(sql);
    })
    : await prisma.$queryRaw<CandidateRow[]>(sql);

  return rows.map(({ formLabel, ...candidate }) => ({ ...candidate, formLabel: formLabel ?? undefined }));
}
