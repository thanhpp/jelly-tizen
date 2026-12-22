# AGENTS.md

## Target & Identity

- Samsung Tizen TV app `JellyTizen` (app ID `JellyTiz01.jellytizen`, package `JellyTiz01`).
- Single-endpoint Jellyfin client. Do not add multi-server, Plex, Emby Connect, Watch Party, or OTA.
- UI locales are limited to English (`en-US`) and Vietnamese (`vi`). Do not add other UI translation files.

## Build & Test Commands

- `npm run check` — runs `*.check.mjs` under `src/` and `scripts/` with `--conditions=browser`.
- `npm run build:tizen` — builds the Tizen bundle to `out/JellyTizen/`.
- `npm run package:tizen` — builds and packages `out/JellyTizen.wgt`.
- Benchmark build: `JELLY_BENCH=1 JELLY_BENCH_ENDPOINT=http://<host>:8787 npm run package:tizen` -> `out/JellyTizen-bench.wgt` (must not overwrite `out/JellyTizen.wgt`).

## Release Gates

Run all three before deploying or committing a release:

1. **Boot check**: `out/JellyTizen/index.html` loads `<script src="$WEBAPIS/webapis/webapis.js"></script>` first; SystemJS script tags have no `nomodule` or `crossorigin`.
2. **Release isolation**: unzipped `out/JellyTizen.wgt` has 0 hits (filenames and contents) for `MoonfinApp`, `moonfin\.org`, `OTA_BOOT`, `-legacy`, `bench`.
3. **Signed vs unsigned payload**: `diff -rq` excluding `author-signature.xml` and `signature1.xml` reports 0 diffs.

## TV Signing & Deploy (`x1carbon` + `apps2samsung-cli`)

- Sign and deploy from a host on the TV's LAN using `apps2samsung-cli`:
  - `apps2samsung-cli sign <wgt> -o <signed> --tv <ip>`
  - `apps2samsung-cli uninstall|install|launch|installed --tv <ip>`
- **Port conflict hazard**: do not run `sdb` daemon alongside `apps2samsung-cli`; `sdb` contends on TV port `26101` and stalls installs at ~55%.
- **Install stall hazard**: `apps2samsung-cli install` can stall in progress output after the TV finishes installing; confirm with `apps2samsung-cli installed --tv <ip>` (`installState=3`) and run `launch` separately.
- **Preserve TV login & settings on updates**: use in-place `apps2samsung-cli install <signed> --tv <ip> -y` without `uninstall`, `--remove-first`, or `--allow-remove` (removing the app wipes Tizen `localStorage`).
- Keep Jellyfin server URLs, credentials, and API keys host-only; never commit them to git (including docs or benchmark reports) or bake them into `.wgt`.

## Testing Policy

- Only add or keep `*.check.mjs` tests for critical logic and behavior. Do not add trivial implementation tests.
