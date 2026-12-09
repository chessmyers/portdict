import { performance } from "node:perf_hooks";
import pg from "pg";
import normalizeModule from "../lib/search/normalize.ts";
import suggestionsModule from "../lib/search/suggestions.ts";

const { normalizeSearchTerm } = normalizeModule;
const { rankSuggestions } = suggestionsModule;
const postgres = { host: "127.0.0.1", port: 55432, database: "portdict_bench", user: "postgres" };
const elastic = "http://127.0.0.1:59200";
const index = "portdict-bench-terms";
const kinds = ["lemma", "alias", "conjugation", "translation"];
const nonTranslationKinds = kinds.filter((kind) => kind !== "translation");
const resultLimit = 8;
const candidateLimit = 64;
const typoLimit = 192;
const batchSize = 4000;
const elasticBranchConcurrency = Number(process.env.PORTDICT_ELASTIC_BRANCH_CONCURRENCY ?? 4);
const stableOrder = ["n", "text", "lemma_id", "sense_order", "item_order", "id"];
const indexOrder = ["kind", ...stableOrder];

const snapshotSql = `
  WITH first_senses AS (
    SELECT DISTINCT ON ("lemmaId") "lemmaId", "text"
    FROM "Definition" ORDER BY "lemmaId", "order", id
  ), lemmas AS (
    SELECT l.*, jsonb_build_object(
      'id', l.id, 'sourceKey', "sourceKey", 'text', l.text, 'normalizedText', "normalizedText",
      'language', language, 'partOfSpeech', "partOfSpeech", 'slug', slug,
      'gender', gender, 'shortDefinition', s.text, 'contractionParts', "contractionParts"
    ) AS data
    FROM "Lemma" l LEFT JOIN first_senses s ON s."lemmaId" = l.id
  )
  SELECT 'lemma' AS kind, id, "normalizedText" AS n, text, id AS lemma_id,
         0 AS sense_order, 0 AS item_order, NULL::text AS description, NULL::text AS label, data AS lemma
  FROM lemmas
  UNION ALL
  SELECT 'alias', a.id, a."normalizedTerm", a.term, a."lemmaId", 0, 0, a.description,
         CASE WHEN a."formKind" = 'INFLECTION' AND a.number = 'PLURAL' THEN 'Plural' END, l.data
  FROM "SearchAlias" a JOIN lemmas l ON l.id = a."lemmaId"
  UNION ALL
  SELECT 'conjugation', c.id, c."normalizedForm", c.form, c."lemmaId", 0, 0, c.description, NULL, l.data
  FROM "ConjugationForm" c JOIN lemmas l ON l.id = c."lemmaId" WHERE NOT c."isDefective"
  UNION ALL
  SELECT 'translation', t.id, t."normalizedText", t.text, d."lemmaId", d."order", t."order", NULL, NULL,
         jsonb_set(l.data, '{shortDefinition}', to_jsonb(d.text))
  FROM "Translation" t JOIN "Definition" d ON d.id = t."definitionId"
  JOIN lemmas l ON l.id = d."lemmaId" WHERE t.language = 'EN' AND l.language = 'PT'
`;

async function readBatches(client, sql, handler) {
  await client.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
  try {
    await client.query(`DECLARE benchmark_terms NO SCROLL CURSOR FOR ${sql}`);
    for (;;) {
      const { rows } = await client.query(`FETCH FORWARD ${batchSize} FROM benchmark_terms`);
      if (!rows.length) break;
      await handler(rows);
    }
  } finally {
    await client.query("ROLLBACK");
  }
}

async function buildPostgres(pool) {
  const url = new URL(process.env.DATABASE_URL);
  if (!["127.0.0.1", "localhost", "[::1]"].includes(url.hostname) || url.port === String(postgres.port)) {
    throw new Error("Use a separate loopback dictionary database as DATABASE_URL");
  }
  const source = new pg.Client({ connectionString: url.toString(), options: "-c default_transaction_read_only=on" });
  await source.connect();
  const start = performance.now();
  let imported = 0;
  try {
    await pool.query(`
      CREATE EXTENSION pg_trgm;
      CREATE EXTENSION pg_stat_statements;
      CREATE TABLE terms (
        kind text COLLATE "C" NOT NULL, id text COLLATE "C" NOT NULL,
        n text COLLATE "C" NOT NULL, text text COLLATE "C" NOT NULL,
        lemma_id text COLLATE "C" NOT NULL, sense_order int NOT NULL, item_order int NOT NULL,
        description text, label text, lemma jsonb NOT NULL
      );
    `);
    await readBatches(source, snapshotSql, async (rows) => {
      await pool.query("INSERT INTO terms SELECT * FROM jsonb_populate_recordset(NULL::terms, $1)", [JSON.stringify(rows)]);
      imported += rows.length;
      if (imported % 120000 === 0) console.error(`PostgreSQL rows loaded: ${imported}`);
    });
  } finally {
    await source.end();
  }
  const loaded = performance.now();
  await pool.query(`
    CREATE UNIQUE INDEX terms_identity ON terms (kind, id);
    CREATE INDEX terms_prefix ON terms (kind, n, text, lemma_id, sense_order, item_order, id);
    CREATE INDEX terms_contains ON terms USING gin (n gin_trgm_ops) WHERE kind <> 'translation';
  `);
  await pool.query("VACUUM (ANALYZE) terms");
  const { rows } = await pool.query("SELECT kind, count(*)::int FROM terms GROUP BY kind ORDER BY kind");
  console.log(JSON.stringify({ engine: "postgres", count: imported, counts: rows, loadSeconds: seconds(loaded - start), indexSeconds: seconds(performance.now() - loaded) }));
}

async function esRequest(path, body, ndjson = false, method = body === undefined ? "GET" : "POST") {
  const response = await fetch(elastic + path, {
    method,
    signal: AbortSignal.timeout(120000),
    ...(body === undefined ? {} : {
      headers: { "content-type": ndjson ? "application/x-ndjson" : "application/json" },
      body: ndjson ? body : JSON.stringify(body),
    }),
  });
  const value = await response.json();
  if (!response.ok) throw new Error(`Elasticsearch ${path}: ${JSON.stringify(value).slice(0, 1500)}`);
  return value;
}

async function buildElastic(pool) {
  const start = performance.now();
  const keyword = { type: "keyword" };
  await esRequest(`/${index}`, {
    settings: {
      number_of_shards: 1, number_of_replicas: 0, refresh_interval: "-1",
      "index.sort.field": indexOrder, "index.sort.order": indexOrder.map(() => "asc"),
    },
    mappings: {
      dynamic: false,
      properties: {
        kind: keyword, id: keyword, n: { ...keyword, fields: { substring: { type: "wildcard" } } },
        text: keyword, lemma_id: keyword, sense_order: { type: "integer" }, item_order: { type: "integer" },
      },
    },
  }, false, "PUT");
  let imported = 0;
  const client = await pool.connect();
  try {
    await readBatches(client, "SELECT * FROM terms", async (rows) => {
      const body = rows.map((row) => `{"index":{}}\n${JSON.stringify(row)}\n`).join("");
      const result = await esRequest(`/${index}/_bulk?filter_path=errors,items.*.error`, body, true);
      if (result.errors) throw new Error(`Bulk indexing failed: ${JSON.stringify(result.items.find((item) => item.index?.error))}`);
      imported += rows.length;
      if (imported % 120000 === 0) console.error(`Elasticsearch documents loaded: ${imported}`);
    });
  } finally {
    client.release();
  }
  const loaded = performance.now();
  await esRequest(`/${index}/_refresh`, undefined, false, "POST");
  await esRequest(`/${index}/_forcemerge?max_num_segments=1`, undefined, false, "POST");
  const result = await esRequest(`/${index}/_search`, { size: 0, aggs: { sources: { terms: { field: "kind", size: 4 } } } });
  const counts = result.aggregations.sources.buckets.map(({ key, doc_count }) => ({ kind: key, count: doc_count }));
  console.log(JSON.stringify({ engine: "elasticsearch", count: imported, counts, loadSeconds: seconds(loaded - start), mergeSeconds: seconds(performance.now() - loaded) }));
}

const sqlOrder = stableOrder.join(", ");
const selectTerms = "SELECT * FROM terms";

function postgresQuery(stage, query) {
  const escaped = query.replace(/[\\%_]/g, "\\$&");
  if (stage === "typo") {
    const distanceLimit = Math.max(2, Math.floor(query.length / 3));
    return {
      text: `${selectTerms} WHERE kind <> 'translation' AND n % $1 AND length(n) BETWEEN $2 AND $3
             ORDER BY similarity(n, $1) DESC, ${sqlOrder} LIMIT ${typoLimit}`,
      values: [query, query.length - distanceLimit, query.length + distanceLimit],
    };
  }
  const branches = stage === "prefix" ? kinds : nonTranslationKinds;
  const sql = branches.map((kind) => {
    const clause = stage === "substring" ? "kind <> 'translation' AND n LIKE $1 AND n NOT LIKE $2"
      : kind === "translation" && query.length < 3 ? "n = $2" : "n LIKE $1";
    return `(${selectTerms} WHERE kind = '${kind}' AND ${clause} ORDER BY ${sqlOrder} LIMIT ${candidateLimit})`;
  });
  return {
    text: sql.join(" UNION ALL "),
    values: stage === "substring" ? [`%${escaped}%`, `${escaped}%`]
      : query.length < 3 ? [`${escaped}%`, query] : [`${escaped}%`],
  };
}

function elasticQueries(stage, query) {
  if (stage === "typo") {
    return [{
      size: typoLimit, track_total_hits: false,
      query: { bool: {
        must: { fuzzy: { n: { value: query, fuzziness: 2, transpositions: true, max_expansions: 128 } } },
        must_not: { term: { kind: "translation" } },
      } },
      sort: ["_score", ...stableOrder],
    }];
  }
  const branches = stage === "prefix" ? kinds : nonTranslationKinds;
  const prefix = { prefix: { n: query } };
  const escaped = query.replace(/[\\*?]/g, "\\$&");
  return branches.map((kind) => ({
    size: candidateLimit, track_total_hits: false, sort: indexOrder,
    query: { bool: {
      filter: [{ term: { kind } }, stage === "substring" ? { wildcard: { "n.substring": `*${escaped}*` } }
        : kind === "translation" && query.length < 3 ? { term: { n: query } } : prefix],
      ...(stage === "substring" ? { must_not: prefix } : {}),
    } },
  }));
}

async function fetchElastic(stage, query) {
  const body = elasticQueries(stage, query).map((request) => `{}\n${JSON.stringify(request)}\n`).join("");
  const result = await esRequest(`/${index}/_msearch?max_concurrent_searches=${elasticBranchConcurrency}`, body, true);
  return result.responses.flatMap((response) => {
    if (response.error || response.timed_out || response._shards?.failed) {
      throw new Error(`Elastic search failure: ${JSON.stringify(response).slice(0, 900)}`);
    }
    return response.hits.hits.map((hit) => hit._source);
  });
}

function candidate(row) {
  const form = row.kind === "alias" || row.kind === "conjugation";
  return {
    text: row.text, normalizedText: row.n, source: form ? "form" : row.kind,
    formSource: form ? row.kind : null, description: row.description, formLabel: row.label ?? undefined,
    lemma: row.lemma,
  };
}

async function suggest(fetchRows, input) {
  const start = performance.now();
  const query = normalizeSearchTerm(input);
  const rows = await fetchRows("prefix", query);
  let stages = 1;
  let ranked = rankSuggestions(query, rows.map(candidate), resultLimit);
  if (/[a-z0-9]{3}/.test(query) && (ranked.length < resultLimit || ranked.at(-1).score >= 4000)) {
    rows.push(...await fetchRows("substring", query));
    stages++;
    ranked = rankSuggestions(query, rows.map(candidate), resultLimit);
  }
  if (query.length >= 4 && (ranked.length < resultLimit || ranked.at(-1).score >= 5000)) {
    rows.push(...await fetchRows("typo", query));
    stages++;
    ranked = rankSuggestions(query, rows.map(candidate), resultLimit);
  }
  return { ms: performance.now() - start, stages, results: ranked };
}

const cohorts = {
  short: "a,b,c,d,e,f,p,s,z,ca,co,de,es,fa,fi,lh,qu,re,zz".split(","),
  prefix: "fala,beb,aprend,conhe,portug,cheg,compr,viaj,escol,obrig,transl,underst,rememb,spea,beau,diári,amanh,agradec,cham,procur".split(","),
  exact: "falar,bebo,casas,como,speak,coração,coracao,pelo,d'água,água,tem,ter,ser,estar,mãe,pôr,por,obrigado,você,bom dia,good morning,look for".split(","),
  substring: "lar,nhe,eir,rtugu,lhad,triz,mport,iscên,ransp,rrinh,cion,rment,trução,ândeg".split(","),
  miss: "zzzqxx,qvxyzz,xqvjk,zzz987,nqvzx,fzqkj,mzqvh,xxqra,qqqbb,xxzzqq,zzzzzz,vwqjx".split(","),
};

const labeledTypos = [
  ["falra", "falar"], ["beebr", "beber"], ["conehcer", "conhecer"], ["aprendre", "aprender"],
  ["obirgado", "obrigado"], ["corcao", "coracao"], ["brsail", "brasil"], ["viagam", "viagem"],
  ["comrpar", "comprar"], ["perciso", "preciso"], ["famliia", "familia"], ["janel", "janela"],
  ["trablaho", "trabalho"], ["esquceer", "esquecer"], ["protugues", "portugues"], ["speka", "speak"],
  ["tranlsate", "translate"], ["remebmer", "remember"], ["understnad", "understand"], ["beleive", "believe"],
  ["freind", "friend"], ["langauge", "language"], ["dictonary", "dictionary"], ["tomorow", "tomorrow"],
];
cohorts.typo = labeledTypos.map(([query]) => query);

function workload(repeats) {
  const pairs = Object.entries(cohorts).flatMap(([cohort, queries]) => queries.map((query) => ({ cohort, query })));
  const tasks = Array.from({ length: repeats }, () => pairs).flat();
  let state = 741593;
  for (let i = tasks.length - 1; i > 0; i--) {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    const position = state % (i + 1);
    [tasks[i], tasks[position]] = [tasks[position], tasks[i]];
  }
  return tasks;
}

function seconds(ms) {
  return Number((ms / 1000).toFixed(2));
}

function summarize(values) {
  const sorted = values.map(({ ms }) => ms).sort((a, b) => a - b);
  const percentile = (rate) => Number(sorted[Math.ceil(rate * sorted.length) - 1].toFixed(2));
  return {
    n: sorted.length, p50: percentile(0.5), p95: percentile(0.95), p99: percentile(0.99),
    meanStages: Number((values.reduce((sum, value) => sum + value.stages, 0) / sorted.length).toFixed(2)),
  };
}

async function postgresStats(pool) {
  const { rows: [row] } = await pool.query(`
    SELECT coalesce(sum(calls), 0) AS calls, coalesce(sum(shared_blks_hit), 0) AS hits,
           coalesce(sum(shared_blks_read), 0) AS reads
    FROM pg_stat_statements WHERE query LIKE '%SELECT * FROM terms WHERE kind%'
      AND query NOT LIKE '%pg_stat_statements%'
  `);
  return Object.fromEntries(Object.entries(row).map(([key, value]) => [key, Number(value)]));
}

function identity(result) {
  return JSON.stringify([result.lemma.id, result.text, result.normalizedText, result.source, result.formSource,
    result.lemma.shortDefinition, result.description, result.formLabel]);
}

async function run(pool) {
  const selectedEngine = process.argv[3];
  if (selectedEngine && !["postgres", "elasticsearch"].includes(selectedEngine)) throw new Error("Invalid engine filter");
  const pgFetch = async (stage, query) => (await pool.query(postgresQuery(stage, query))).rows;
  const { rows: pgCounts } = await pool.query("SELECT kind, count(*)::int FROM terms GROUP BY kind ORDER BY kind");
  const esCount = await esRequest(`/${index}/_count`);
  if (esCount.count !== pgCounts.reduce((sum, row) => sum + row.count, 0)) throw new Error("Source counts differ");
  const esVersion = (await esRequest("/")).version.number;
  const pgVersion = (await pool.query("SHOW server_version")).rows[0].server_version;
  const timings = [];
  const relevance = { typo: [], nonTypoExactLists: 0, nonTypoCompared: 0, nonTypoDifferences: [], samples: {} };
  const { rows: targetRows } = await pool.query(`
    SELECT n, bool_or(kind <> 'translation') AS typo_eligible FROM terms WHERE n = ANY($1) GROUP BY n
  `, [labeledTypos.map(([, target]) => target)]);
  const targets = new Map(targetRows.map(({ n, typo_eligible }) => [n, typo_eligible]));
  for (const { cohort, query } of workload(1)) {
    const [p, e] = await Promise.all([suggest(pgFetch, query), suggest(fetchElastic, query)]);
    if (cohort === "typo") {
      const target = labeledTypos.find(([q]) => q === query)[1];
      relevance.typo.push({ query, target, targetPresent: targets.has(target), typoEligible: targets.get(target) ?? false,
        postgresRank: p.results.findIndex((hit) => hit.normalizedText === target) + 1,
        elasticRank: e.results.findIndex((hit) => hit.normalizedText === target) + 1 });
    } else {
      relevance.nonTypoCompared++;
      if (p.results.map(identity).join("\n") === e.results.map(identity).join("\n")) relevance.nonTypoExactLists++;
      else relevance.nonTypoDifferences.push(query);
    }
    if (["falar", "falra", "bebo", "casas", "como", "speak", "coração", "lar", "ca"].includes(query)) {
      relevance.samples[query] = Object.fromEntries([["postgres", p], ["elasticsearch", e]].map(([engine, value]) => [engine,
        value.results.map((hit) => `${hit.text} → ${hit.lemma.text} [${hit.formSource ?? hit.source}]`)]));
    }
  }
  for (const concurrency of [1, 16]) {
    for (const [engine, fetchRows] of concurrency === 1 ? [["postgres", pgFetch], ["elasticsearch", fetchElastic]]
      : [["elasticsearch", fetchElastic], ["postgres", pgFetch]]) {
      if (selectedEngine && engine !== selectedEngine) continue;
      const tasks = workload(concurrency === 1 ? 3 : 8);
      const samples = [];
      const before = await postgresStats(pool);
      let next = 0;
      const start = performance.now();
      await Promise.all(Array.from({ length: concurrency }, async () => {
        while (next < tasks.length) {
          const { query, cohort } = tasks[next++];
          const { ms, stages } = await suggest(fetchRows, query);
          samples.push({ cohort, ms, stages });
        }
      }));
      const elapsed = performance.now() - start;
      const after = await postgresStats(pool);
      const entry = {
        engine, concurrency, ...summarize(samples), requestsPerSecond: Number((samples.length * 1000 / elapsed).toFixed(1)),
        postgres: Object.fromEntries(Object.keys(before).map((key) => [key, after[key] - before[key]])),
        cohorts: Object.fromEntries(Object.keys(cohorts).map((cohort) => [cohort, summarize(samples.filter((sample) => sample.cohort === cohort))])),
      };
      console.error(JSON.stringify(entry));
      timings.push(entry);
    }
  }
  const { rows: [size] } = await pool.query("SELECT pg_relation_size('terms')::int AS heap, pg_indexes_size('terms')::int AS indexes, pg_total_relation_size('terms')::int AS total");
  const { _all: { primaries: { store: { size_in_bytes: elasticBytes } } } } = await esRequest(`/${index}/_stats/store`);
  const plans = [];
  for (const [stage, term] of [["prefix", "a"], ["prefix", "falar"], ["substring", "rtugu"], ["typo", "falra"]]) {
    const { text, values } = postgresQuery(stage, term);
    const { rows: [explain] } = await pool.query(`EXPLAIN (ANALYZE, BUFFERS, TIMING OFF, FORMAT JSON) ${text}`, values);
    const summary = explain["QUERY PLAN"][0];
    const indexes = new Set();
    function collect(node) {
      if (node["Index Name"]) indexes.add(node["Index Name"]);
      for (const child of node.Plans ?? []) collect(child);
    }
    collect(summary.Plan);
    plans.push({ stage, term, indexes: [...indexes], hitBlocks: summary.Plan["Shared Hit Blocks"],
      readBlocks: summary.Plan["Shared Read Blocks"], executionMs: summary["Execution Time"] });
  }
  console.log(JSON.stringify({ versions: { postgres: pgVersion, elasticsearch: esVersion }, elasticBranchConcurrency, pgCounts,
    timings, relevance, plans, bytes: { postgres: size, elasticsearch: elasticBytes } }, null, 2));
}

const commands = { postgres: buildPostgres, elastic: buildElastic, run };
const command = commands[process.argv[2]];
if (!command) throw new Error("Expected postgres, elastic, or run");
const pool = new pg.Pool({ ...postgres, max: 16, statement_timeout: 60000,
  options: "-c pg_trgm.similarity_threshold=0.18" });
try {
  await command(pool);
} finally {
  await pool.end();
}
