# Contributing to jelly-tizen

jelly-tizen is a personal, single-endpoint Jellyfin client for Samsung Tizen TVs (targeting the Samsung QLED Q8FAAKXXV, Tizen 9.0+). **thanhpp** maintains this fork of [Moonfin-Client/Smart-TV](https://github.com/Moonfin-Client/Smart-TV).

## Before you start

- Search the [issues](https://github.com/thanhpp/jelly-tizen/issues) and [discussions](https://github.com/thanhpp/jelly-tizen/discussions) first.
- Open an issue at [github.com/thanhpp/jelly-tizen/issues](https://github.com/thanhpp/jelly-tizen/issues) before building anything significant, so the approach can be discussed first. Bug fixes and small improvements can go straight to a pull request.
- Features that would help all upstream users are worth proposing to [Moonfin-Client/Smart-TV](https://github.com/Moonfin-Client/Smart-TV) as well.

## Setting up

A current Node.js LTS release (22.15 or newer) with npm is the only prerequisite for building.

```bash
git clone https://github.com/thanhpp/jelly-tizen.git
cd jelly-tizen
npm install
npm run check
npm run package:tizen     # Samsung .wgt -> out/JellyTizen.wgt
```

`npm run dev` starts a browser dev server for quick iteration, though focus behavior, performance, and video playback do not fully match the TV.

## Making changes

- Match the surrounding code.
- Keep platform code out of shared code. Shared code must not call `tizen.*` or `webapis.*` directly; native API calls belong in `src/platform/tizen/` reached through `services/platformModule.js`.
- The app draws its UI on a WebGL canvas; new themed UI reads colors from `theme()` in `src/ui/theme.js`.
- Run `npm run check` and verify `npm run build:tizen` before opening a pull request.
- Test on a real Samsung Tizen TV when possible and state the model and OS version in the pull request.
- Keep each pull request focused on one change.
- For English string additions, update `public/resources/strings.json`. Translations are maintained directly in this repository via pull requests at [github.com/thanhpp/jelly-tizen](https://github.com/thanhpp/jelly-tizen).

## Reporting bugs

Open an issue at [github.com/thanhpp/jelly-tizen/issues](https://github.com/thanhpp/jelly-tizen/issues) with:

- The JellyTizen version, TV model, and Tizen version
- Your Jellyfin server version
- Steps to reproduce and a photo or video if the issue is visual
- For playback issues: media details from the player info button and a diagnostic log (enable Settings > About > Diagnostics & Logging, reproduce the issue, and send the report to your Jellyfin server)

## Pull requests

1. Fork [github.com/thanhpp/jelly-tizen](https://github.com/thanhpp/jelly-tizen) and create a branch from `main`.
2. Make your change, run `npm run check`, and test on a TV where applicable.
3. Open a pull request against `main` describing the change and how it was tested.

## Using AI tools

Using an AI assistant to help write a change is fine. Note it in the pull request description, make sure you understand the code, and verify it works before submitting.

## License

jelly-tizen is licensed under the MPL 2.0, with some parts under the Apache 2.0 license. By opening a pull request you agree that your contribution is licensed the same way. See [LICENSE](LICENSE).
