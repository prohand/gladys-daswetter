# Changelog

All notable changes to this integration are documented in this file. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
uses [semantic versioning](https://semver.org/).

Describe each change under `## [Unreleased]` as you make it. The Release
workflow moves that section under the version it ships, and the section becomes
the notes of the version's GitHub Release.

## [Unreleased]

## [1.1.2] - 2026-12-27

### Fixed

- Memory growth: the date formatters are now reused instead of being created again for every date, which could fill the memory of the container over time.

## [1.1.1] - 2026-12-22

- Maintenance release, no functional change.

## [1.1.0] - 2026-12-13

### Added

- First version of the DasWetter integration, created from the Gladys JavaScript template.
- DasWetter.com (Meteored API) weather provider for Gladys: current weather, next 24 hours and
  5 days, in the unit system of the user, for the dashboard weather widget, the assistant and
  the weather scenes.
- Configuration: API key, city, optional postal code and region, refresh interval; a "Test the
  connection" button shows the place found and the requests spent today.
- Forecast cache under the free plan quota (50 requests a day): the place and the weather symbol
  texts are remembered in `/data`, the last good forecast is served when the API fails.
- Scene trigger "Weather expected": rain, snow, a thunderstorm or frost forecast within the next
  hours.
- Scene actions "Get the DasWetter forecast" (one day, today to 4 days ahead) and "Refresh the
  DasWetter forecast".
- Dashboard widget "DasWetter forecast": current values, next hours chart, next 5 days.
- Texts in English, French, German and Spanish.

### Changed

- `@gladysassistant/integration-sdk` checked at its latest version, 0.16.1.

### Removed

- The example code of the template (demo devices, Open-Meteo weather station, demo scene
  trigger, scene action and widget).

[Unreleased]: https://github.com/prohand/gladys-daswetter/compare/v1.1.2...HEAD
[1.1.2]: https://github.com/prohand/gladys-daswetter/compare/v1.1.1...v1.1.2
[1.1.1]: https://github.com/prohand/gladys-daswetter/compare/v1.1.0...v1.1.1
[1.1.0]: https://github.com/prohand/gladys-daswetter/releases/tag/v1.1.0
