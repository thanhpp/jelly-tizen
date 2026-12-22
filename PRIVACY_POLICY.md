# Privacy Policy

**JellyTizen**
Last updated: December 22, 2026

## Overview

JellyTizen is a personal, single-endpoint Jellyfin client for Samsung Tizen TVs maintained by **thanhpp**, who is in charge of this fork.

JellyTizen is a fork of [Moonfin-Client/Smart-TV](https://github.com/Moonfin-Client/Smart-TV). It is not affiliated with or endorsed by Moonfin.

JellyTizen has no accounts of its own, no ads, no analytics, no tracking, no push relay, no external web service, and no Plex, Emby, Silo, Roku, mobile, or game features. Your media, account, and watch history live on your Jellyfin server.

## What JellyTizen Doesn't Do

- No selling or sharing your data, and no advertisements
- No analytics, telemetry, or usage tracking
- No push notification relay or hosted web service
- No crash reports, media metadata, watch history, or searches sent to the maintainer

## Data Stored on Your TV

JellyTizen stores the following in the app's private storage (`localStorage` on Tizen):

- **Jellyfin server URL** — The single Jellyfin server endpoint you configure
- **Sign-in token** — Your session token for that Jellyfin server
- **Settings** — Playback, display, subtitle, and customization preferences
- **Cached artwork and recent searches** — Used to make browsing faster
- **Optional diagnostic logs** — Recent log lines while Diagnostic Logging is turned on

Uninstalling the app removes this local data from the TV.

## Network Traffic

JellyTizen connects directly to the Jellyfin server you configure. What you browse, play, and search goes to your server, along with a device name and ID, the app version, and playback progress. Your Jellyfin server administrator controls what the server logs and retains.

JellyTizen uses HTTPS when your server supports it, and also permits plain HTTP for local home-network servers.

Optional third-party services are contacted only when explicitly configured or used by you:

- **Jellyfin server plugins** — Features such as remote subtitle search run through your own Jellyfin server and any plugins configured there.
- **Jellyseerr / Seerr & TMDB** — Contacted only if you configure Seerr or use discovery features that load artwork or metadata from TMDB (`image.tmdb.org` / `api.themoviedb.org`).
- **YouTube & SponsorBlock** — Contacted only if you play a trailer or enable trailer previews (`www.youtube.com`, and `sponsor.ajay.app` using a short hash prefix of the video ID).
- **Google Fonts** — Contacted only if you choose a downloadable subtitle font (`fonts.gstatic.com`).

When any external service is contacted directly by the TV, that service can see your device's IP address and handles the request under its own privacy policy.

## Diagnostics & Logging

Diagnostic Logging is **off by default** and can be toggled under Settings > About > Diagnostics & Logging. When enabled, recent log lines are stored locally on the TV and are only sent to your own Jellyfin server if you explicitly choose to send a report. Reports are never sent to the maintainer.

## Responsibility & Contact

**thanhpp** maintains and is in charge of the JellyTizen fork (`https://github.com/thanhpp/jelly-tizen`). JellyTizen does not operate any backend servers or collect personal data on its own; whoever operates your Jellyfin server is responsible for data stored on that server.

For questions, privacy concerns, or bug reports, open an issue at:
https://github.com/thanhpp/jelly-tizen/issues

## Changes to This Policy

Updates to this policy will be posted in this repository with a new date.

## Open Source

JellyTizen is open-source software licensed under the Mozilla Public License 2.0 (see [LICENSE](LICENSE)), with some parts under the Apache 2.0 license:

- **JellyTizen (this fork):** https://github.com/thanhpp/jelly-tizen
- **Upstream project (Moonfin-Client/Smart-TV):** https://github.com/Moonfin-Client/Smart-TV
