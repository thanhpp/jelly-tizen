# Q8F Baseline Benchmark (`Optimize1`)

Captured 2026-12-21 (UTC) / 2026-12-22 (UTC+7).

## Environment & Fixture

- **TV**: Samsung `QA50Q8FAAKXXV` (`25_RSL_QTV_T10`, `50" QLED`), wired (`192.168.1.49`), Tizen `10.0` (`sdbd_version: 2.2.31`, `cpu_arch: armv7`)
- **App**: `JellyTizen` v3.2.0 (`JellyTiz01.jellytizen`, `out/JellyTizen-bench.wgt`, signed size `12552652` bytes, `installState=3`, `app_size=12552652`)
- **Fixture**: item ID `05f5e84484a6fc42a96052f5464fb3de` (1080p H.264/AAC MKV)
- **Jellyfin server**: `<redacted>` (`https`, credentials omitted)
- **Bench server**: `scripts/bench-server.mjs` hosted on `x1carbon` (`192.168.1.18:8787`, Node `v20.19.2`, `BENCH_SESSIONS` off)

## Metric Definition

Monotonic milliseconds (`performance.now()`) from `videoEngine.open()` (`startedAt`) to confirmed advancing playback in `settle()` via `oncurrentplaytime` (`confirmedAt`), reported as `metricMs = confirmedAt - startedAt`.

## Runs

Raw telemetry files are stored locally (gitignored) under `bench-out/baseline/run-*.json`.

| Run | `runId` | `status` | `metricMs` | `playMethod` | `positionMs` | `errors` | `receivedAt` (UTC) |
| --- | --- | --- | ---: | --- | ---: | --- | --- |
| 1 | `bench-1797876325001-6r6xwd` | `advancing` | 2949.70 | `DirectPlay` | 472 | none | `2026-12-21T18:05:30.082Z` |
| 2 | `bench-1797876339656-43yq6l` | `advancing` | 2557.80 | `DirectPlay` | 283 | none | `2026-12-21T18:05:43.848Z` |
| 3 | `bench-1797876353757-j2p0ht` | `advancing` | 3178.90 | `DirectPlay` | 169 | none | `2026-12-21T18:05:58.770Z` |

Exact `metricMs` values from raw JSON: `2949.7000000029802`, `2557.800000011921`, `3178.8999999910593`.

## Summary

- **Valid runs**: 3 / 3 (`failed`: 0)
- **Median**: `2949.70 ms`
- **Min**: `2557.80 ms`
- **Max**: `3178.90 ms`
