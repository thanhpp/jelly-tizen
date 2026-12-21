# Q8F Sustained 7s Soak Benchmark (`BenchSoak1`)

Captured 2026-12-21 (UTC) / 2026-12-22 (UTC+7).

## Environment & Fixture

- **TV**: Samsung `QA50Q8FAAKXXV` (`25_RSL_QTV_T10`, `50" QLED`), wired (`192.168.1.49`), Tizen `10.0` (`sdbd_version: 2.2.31`, `cpu_arch: armv7`)
- **App**: `jelly-tizen` v3.2.0 (`JellyTiz01.jellytizen`, `out/JellyTizen-bench.wgt`, unsigned `12591495` bytes, signed `12622247` bytes)
- **Fixture**: item ID `05f5e84484a6fc42a96052f5464fb3de` (1080p H.264/AAC MKV)
- **Jellyfin server**: `<redacted>` (`https`, credentials omitted)
- **Bench server**: `scripts/bench-server.mjs` hosted on `x1carbon` (`192.168.1.18:8787`, Node `v20.19.2`, `BENCH_SESSIONS` off)

## Soak Telemetry Definition

- Startup metric (`metricMs`) is unchanged: monotonic milliseconds (`performance.now()`) from `videoEngine.open()` (`startedAt`) to confirmed advancing playback in `settle()` via `oncurrentplaytime` (`confirmedAt`).
- After `markPlaybackAdvancing()` fires, startup timeout is cleared and playback continues for `DEFAULT_SOAK_MS = 7000` ms while collecting:
  - `soakMs`: elapsed `performance.now() - soakStartTs` rounded to 2 decimal places
  - `startPositionMs` / `endPositionMs` / `advancedMs`: stream playhead progress (`Math.max(0, endPositionMs - startPositionMs)`)
  - `playheadTicks`: `1` on advancing tick plus each subsequent `oncurrentplaytime` tick after `moved`
  - `rebuffers`: `onbufferingstart` count after `moved`
  - `stalls`: `watchStall` stall count
  - `sustainedOk`: `advancedMs >= 4000 && errors.length === 0 && stalls === 0`

## Soak Runs

Raw telemetry files are stored locally (gitignored) under `bench-out/soak/run-*.json`.

| Run | `runId` | `metricMs` | `soakMs` | `startPositionMs` | `endPositionMs` | `advancedMs` | `playheadTicks` | `rebuffers` | `stalls` | `errors` | `sustainedOk` | `receivedAt` (UTC) |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- | --- | --- |
| 1 | `bench-1797878191372-zxmhgr` | 2127.40 | 7009.20 | 49 | 7052 | 7003 | 15 | 0 | 0 | none | `true` | `2026-12-21T18:36:42.962Z` |
| 2 | `bench-1797878210124-u2qyqm` | 1993.20 | 7009.50 | 310 | 7314 | 7004 | 15 | 0 | 0 | none | `true` | `2026-12-21T18:37:01.391Z` |
| 3 | `bench-1797878228655-2m7cjm` | 2178.10 | 7001.90 | 376 | 7380 | 7004 | 15 | 0 | 0 | none | `true` | `2026-12-21T18:37:20.137Z` |

Exact `metricMs` values from raw JSON: `2127.3999999910593`, `1993.2000000029802`, `2178.1000000089407`.

## Summary

- **Valid runs**: 3 / 3 (`failed`: 0, `sustainedOk`: 3 / 3)
- **PlayMethod**: `DirectPlay` (3 / 3)
- **Median `metricMs`**: `2127.40 ms` (min `1993.20 ms`, max `2178.10 ms`)
- **Rebuffers / stalls / errors**: `0 / 0 / 0` across all 3 runs
- **Playhead advance**: `7003 ms`, `7004 ms`, `7004 ms` (`15` ticks each)
