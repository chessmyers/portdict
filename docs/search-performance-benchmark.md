# Full-dictionary search benchmark

Elasticsearch had lower tail latency on the mixed workload and served suggestions without PostgreSQL queries. At 16 concurrent requests, PostgreSQL had lower median latency, higher throughput, and faster ordinary prefix queries.

## Latency and throughput

These are the results of the paired run with up to four parallel Elasticsearch searches per candidate stage. Latency is in milliseconds and includes candidate retrieval, response decoding, and the app's TypeScript ranker.

| Concurrent requests | Engine | Samples | p50 | p95 | p99 | Requests/sec |
| ---: | --- | ---: | ---: | ---: | ---: | ---: |
| 1 | PostgreSQL | 333 | 54.27 | 264.52 | 530.46 | 11.4 |
| 1 | Elasticsearch | 333 | 42.34 | 122.51 | 159.86 | 19.3 |
| 16 | PostgreSQL | 888 | 80.64 | 605.64 | 861.47 | 104.4 |
| 16 | Elasticsearch | 888 | 197.80 | 328.10 | 405.34 | 81.1 |

### Where the difference came from

| Query group | Examples | PostgreSQL p95 at 16 | Elasticsearch p95 at 16 |
| --- | --- | ---: | ---: |
| One or two characters | `a`, `ca` | 106.89 | 253.01 |
| Longer prefixes | `fala`, `spea` | 101.77 | 196.38 |
| Exact spelling in autocomplete | `falar`, `bebo`, `speak` | 429.53 | 352.81 |
| Internal substrings | `rtugu`, `trução` | 318.96 | 375.23 |
| Misses | `zzzqxx`, `qvxyzz` | 186.98 | 271.75 |
| Labeled typos | `falra`, `beebr`, `conehcer` | 831.14 | 366.81 |

At 16 concurrent requests the PostgreSQL provider executed 1,672 statements for 888 requests, an average of 1.88 statements and about 746 shared buffer hits per request. PostgreSQL read zero blocks into shared buffers during the measured pass. Elasticsearch executed zero PostgreSQL candidate queries because the index carried the result metadata. In the PostgreSQL plans, `falar` prefix retrieval used the B-tree, and `rtugu` substring and `falra` typo retrieval used the GIN index.

Local timing varied across runs. At 16 concurrent requests, PostgreSQL p95 ranged from 606 to 692 ms and throughput from 83 to 104 requests/sec. With four parallel searches per stage, Elasticsearch p95 ranged from 328 to 570 ms and throughput from 58 to 81 requests/sec. In the earlier run with one Elasticsearch search per stage, its p95 was 1,015 ms and it served 37 requests/sec. Each setting ran on the same host in sequence. The comparison is sensitive to host load, warmup, and Elasticsearch query concurrency.

## Relevance

- The engines returned identical ordered results for 84 of 87 queries outside the labeled typo group. The comparison included lemma and form identity, display spelling, matched short definition, and form annotations. Both linked `bebo` to `beber`, surfaced both the noun alias and verb form for `casas`, and returned `falar` as the leading translation suggestion for `speak`.
- For the 15 labeled typo targets that were eligible for fuzzy matching, PostgreSQL returned the intended normalized spelling in the first eight results for 11 queries and Elasticsearch for 9. The other nine labeled targets existed only as English translations, which the current app policy excludes from typo matching.
- Both engines suggested a conjugation linking to `falar` for `falra`. Both ranked other spellings above `falar` itself. The shared ranking and candidate cutoff affect correction quality alongside the engine's fuzzy matcher.

## What ran

- Both engines indexed **807,971 searchable records** from one repeatable-read snapshot of the full local dictionary. The snapshot contained 38,104 lemmas, 89,152 aliases, 547,535 nondefective conjugations, and 133,180 eligible English translations. Elasticsearch loaded the same rows from the PostgreSQL benchmark projection, and the counts matched by source.
- PostgreSQL 17.10 used a dedicated search projection with a composite B-tree for prefix and exact candidates and `pg_trgm` GIN for literal substrings and thresholded typo candidates. The timed configuration used a similarity threshold of 0.18 and a word-length bound. A nearest-neighbor GiST lookup was tried separately during setup.
- Elasticsearch 9.5.7 used one shard, zero replicas, a sorted keyword index for exact and prefix candidates, a `wildcard` field for internal substrings, and a two-edit fuzzy query with bounded expansions. The Elasticsearch index was 141 MiB after merging. The PostgreSQL projection and its indexes occupied 545 MiB, of which 169 MiB were indexes. Elasticsearch bulk loading and merging this snapshot took about 3 minutes 37 seconds on the benchmark host. [Elasticsearch index sorting](https://www.elastic.co/docs/reference/elasticsearch/index-settings/sorting), [PostgreSQL trigram indexes](https://www.postgresql.org/docs/17/pgtrgm.html#PGTRGM-INDEX).
- Both engines used the same normalization, ranker, eight-result limit, 64-row limit per source for prefixes and substrings, and 192-row cap for typo candidates. Candidate stages stopped when the next stage could no longer improve the ranked results. One- and two-character queries used exact and prefix matching.
- The two Docker containers each had a four-CPU quota and a 3 GiB memory cap on an Intel Core i7-13700H host. The harness warmed the engines with 111 hand-picked queries, then independently replayed the same shuffled workload three times with one worker and eight times with 16 closed-loop workers. These local provider measurements omit the browser debounce, Next.js routing, submitted exact resolution, and entry-page rendering. Production traffic weights, network latency, and shared database load remain to be measured.

## Decision for PortDict

Indexed PostgreSQL is the stronger candidate for a workload dominated by short inputs and prefixes. The dedicated index is a credible choice when isolating autocomplete from the primary database or reducing typo-heavy tail latency is the priority. The next production-like comparison should replay a representative query mix while exact searches and entry-page reads run alongside autocomplete. That will show whether the lower tail latency and lower database contention justify running the independent index. [Search performance plan](search-performance-plan.md).

## Reproduce locally

The harness reads the local dictionary through `DATABASE_URL` in `.env`. Its two targets are dedicated loopback containers. Use fresh containers for the two load commands and reuse the loaded containers for additional timed runs. [Benchmark harness](../scripts/search-benchmark.mjs).

```powershell
docker run -d --name portdict-bench-postgres --rm --cpus 4 --memory 3g `
  -p 127.0.0.1:55432:5432 -e POSTGRES_HOST_AUTH_METHOD=trust -e POSTGRES_DB=portdict_bench `
  postgres@sha256:a426e44bac0b759c95894d68e1a0ac03ecc20b619f498a91aae373bf06d8508d `
  -c shared_buffers=512MB -c work_mem=16MB -c effective_cache_size=2GB `
  -c track_io_timing=on -c shared_preload_libraries=pg_stat_statements -c fsync=on -c jit=off

docker run -d --name portdict-bench-elastic --rm --cpus 4 --memory 3g `
  -p 127.0.0.1:59200:9200 -e discovery.type=single-node -e xpack.security.enabled=false `
  -e xpack.ml.enabled=false -e 'ES_JAVA_OPTS=-Xms1g -Xmx1g' `
  docker.elastic.co/elasticsearch/elasticsearch:9.5.7@sha256:8aa3b18f6a26880f4c2fa1ffb37a48213e201b0b6a1a47412c66b1f5d533de91

docker exec portdict-bench-postgres pg_isready -U postgres -d portdict_bench
Invoke-RestMethod -Uri http://127.0.0.1:59200

node --env-file=.env --import tsx scripts/search-benchmark.mjs postgres
node --import tsx scripts/search-benchmark.mjs elastic
node --import tsx scripts/search-benchmark.mjs run
```

The run prints its full JSON report to stdout. To reproduce the serial Elasticsearch setting, set `$env:PORTDICT_ELASTIC_BRANCH_CONCURRENCY = '1'` before a run. When finished, stop the two benchmark containers with `docker stop portdict-bench-elastic portdict-bench-postgres`.
