# jelly-tizen

jelly-tizen is a personal Jellyfin-only fork of [Moonfin-Client/Smart-TV](https://github.com/Moonfin-Client/Smart-TV), maintained by **thanhpp** (in charge of this fork).

## What is jelly-tizen?

This fork targets only the Samsung QLED Q8FAAKXXV (2025), running software version 2103 (Tizen 9.0+). It does not support webOS, Fire TV, Xbox, legacy Tizen, or non-Jellyfin servers.

UI translations are limited to English (`en-US`) and Vietnamese (`vi`). Media audio and subtitle language selection remains unaffected.

## Building

Use a current Node.js LTS release (22.15 or newer) and npm.

```sh
npm ci
npm run package:tizen
```

The command writes the unsigned package `out/JellyTizen.wgt`. Sign, install and launch it with your own Samsung certificate tooling, because a Samsung certificate only covers the TVs registered on it.

## Attribution

jelly-tizen is derived from [Moonfin-Client/Smart-TV](https://github.com/Moonfin-Client/Smart-TV). Moonfin is the name of the upstream project. jelly-tizen is not affiliated with it or endorsed by it.

## License & Privacy

This Source Code Form is subject to the terms of the Mozilla Public License, v. 2.0. If a copy of the MPL was not distributed with this file, You can obtain one at https://mozilla.org/MPL/2.0/.

If you distribute a `.wgt` built from this repository, the source code that matches it is available at https://github.com/thanhpp/jelly-tizen.

This project is licensed under the MPL 2.0 license. Some parts incorporate content licensed under the Apache 2.0 license. All images are taken from and licensed under the same license as https://github.com/jellyfin/jellyfin-ux. See [LICENSE](LICENSE) and [PRIVACY_POLICY.md](PRIVACY_POLICY.md) for details.
