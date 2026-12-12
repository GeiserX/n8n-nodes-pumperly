# Changelog

All notable changes to this project are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/).

## [0.2.1] - 2026-12-12

This is the first npm release of the 0.2.0 changes below. The v0.2.0 tag never reached npm, because the stored npm token had expired.

### Changed

- Releases publish through npm trusted publishing (GitHub OIDC) with provenance, so no npm token is stored in the repository. A re-run skips a version that is already on npm.

### Included from 0.2.0

- **Get Stations Along Route** now works: the route geometry is sent as GeoJSON instead of a string.
- Malformed route coordinates stop the node instead of planning a route to the wrong place; geocode bias values of 0 are sent.
- **Pumperly Trigger** fires on the first real update and only for newer data; **Fetch Test Event** returns sample data.
- The node passes the n8n community-package scanner and can be used as an AI Agent tool.
- Area and route searches output `truncated` when the server cut the result at its cap.
- **Get Nearest** returns up to 50 stations by default (was 5).

## [0.2.0] - 2026-12-12

### Fixed

- **Get Stations Along Route** now works. The route geometry is sent as a GeoJSON object instead of a string, which the API rejected with HTTP 400. A geometry that is not a LineString stops the node with a clear error.
- Route coordinates must be two numbers in range. A typo such as `1,` used to become `[1, 0]` and plan a route to the wrong place; it now stops the node and names the bad value.
- Geocode bias values of 0 (the equator or the Greenwich meridian) are sent. Only the 0,0 default means "no bias".
- **Pumperly Trigger** fires on the first real update after a country started with no data, never fires again for an older or repeated snapshot, and no longer replays a country when you add it to the filter. Malformed `/api/stats` entries stop the poll with an error.
- **Fetch Test Event** on the trigger returns the latest update as sample data.

### Added

- The Pumperly node can be used as a tool by the n8n AI Agent.
- **Get by Area** and **Get Stations Along Route** output `truncated: true` when the server cut the result at its cap (20,000 and 5,000 stations). Needs Pumperly 1.24.0 or newer to report it.
- `npm run lint` runs the n8n community-package scanner, and CI runs it on every change.
- README usage examples and result limits.

### Changed

- **Get Nearest** returns up to 50 stations by default (was 5), following n8n's convention for Limit. Set Limit to 5 to keep the old behaviour.
- The Stats resource is labelled **Statistic**, and resources are sorted by name. Saved workflows are not affected.
- The credential no longer declares an empty authentication block, and it has an icon.
- The README states the MIT license that the package ships with.

## [0.1.1] - 2026-03-31

- First releases on npm (0.1.0 and 0.1.1); see the git history.
