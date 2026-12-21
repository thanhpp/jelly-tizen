# Q8F Tuned Benchmark (`Optimize2`)

Captured 2026-12-21 (UTC) / 2026-12-22 (UTC+7).

## Environment & Fixture

- **TV**: Samsung `QA50Q8FAAKXXV` (`25_RSL_QTV_T10`, `50" QLED`), wired (`192.168.1.49`), Tizen `10.0`
- **App**: `JellyTizen` v3.2.0 (`JellyTiz01.jellytizen`, `out/JellyTizen-bench.wgt`, unsigned `12522282` bytes, signed `12552882` bytes, installed `2026-12-22 01:09:51`)
- **Fixture**: item ID `05f5e84484a6fc42a96052f5464fb3de` (1080p H.264/AAC MKV)
- **Jellyfin server**: `<redacted>` (`https`, credentials omitted)
- **Bench server**: `scripts/bench-server.mjs` hosted on `x1carbon` (`192.168.1.18:8787`, Node `v20.19.2`, `BENCH_SESSIONS` off)

## Tuning Changes (`src/state/videoEngine.js`)

1. **DirectPlay initial buffer (`6s` -> `4s`)**: `tz.avplaySetBufferingParams({ bitrate: source.Bitrate, initialSeconds: isTranscode || isHls ? 6 : 4 })`.
2. **Parallel + eager Tizen AVPlay module preload**: cached `tizenPreload` promise loading `Promise.all([import('../platform/tizen/video.js'), import('../pages/Player/tizenTrackUtils.js')])` and running `tz.initTizenAPI()` once, started eagerly on Tizen (module load and `open()`) and awaited in `openAvplay()`.

## Metric Definition

Monotonic milliseconds (`performance.now()`) from `videoEngine.open()` (`startedAt`) to confirmed advancing playback in `settle()` via `oncurrentplaytime` (`confirmedAt`), reported as `metricMs = confirmedAt - startedAt`.

## Tuned Runs

Raw telemetry files are stored locally (gitignored) under `bench-out/tuned/run-*.json`.

| Run | `runId` | `status` | `metricMs` | `playMethod` | `positionMs` | `errors` | `receivedAt` (UTC) |
| --- | --- | --- | ---: | --- | ---: | --- | --- |
| 1 | `bench-1797876608003-ergsia` | `advancing` | 2223.70 | `DirectPlay` | 247 | none | `2026-12-21T18:10:12.602Z` |
| 2 | `bench-1797876620695-9qsye8` | `advancing` | 2016.50 | `DirectPlay` | 270 | none | `2026-12-21T18:10:24.989Z` |
| 3 | `bench-1797876632571-rtjiyq` | `advancing` | 2232.70 | `DirectPlay` | 484 | none | `2026-12-21T18:10:36.753Z` |

Exact `metricMs` values from raw JSON: `2223.7000000029802`, `2016.5`, `2232.7000000029802`.

## Baseline vs Tuned Comparison

Baseline reference: [`docs/benchmarks/q8f-baseline.md`](q8f-baseline.md) (`Optimize1`, 3 / 3 valid `DirectPlay` runs, no errors).

| Metric | Baseline (`Optimize1`) | Tuned (`Optimize2`) | Delta (ms) | Delta (%) |
| --- | ---: | ---: | ---: | ---: |
| Valid runs | 3 / 3 | 3 / 3 | 0 | — |
| Median | 2949.70 ms | 2223.70 ms | -726.00 ms | -24.61% |
| Min | 2557.80 ms | 2016.50 ms | -541.30 ms | -21.16% |
| Max | 3178.90 ms | 2232.70 ms | -946.20 ms | -29.77% |

## Verdict

**IMPROVED** — tuned median `2223.70 ms` is `726.00 ms` (`24.61%`) lower than baseline median `2949.70 ms`.
