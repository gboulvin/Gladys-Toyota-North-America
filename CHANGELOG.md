# Changelog

All notable changes to this integration are documented in this file. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
uses [semantic versioning](https://semver.org/).

Describe each change under `## [Unreleased]` as you make it. The Release
workflow moves that section under the version it ships, and the section becomes
the notes of the version's GitHub Release.

## [Unreleased]

## [1.0.1] - 2026-12-24

### Fixed

- A Toyota sign-in server that never answers no longer blocks the integration for up to five minutes: every sign-in request now gives up after 15 seconds.

## [1.0.0] - 2026-11-28

### Added

- First version of the Toyota North America integration (United States and
  Canada, cloud), built from the official Gladys JavaScript template.
- Two-step sign-in to the Toyota app account with the verification code Toyota
  sends by email or SMS; the session is kept across restarts.
- One device per vehicle: odometer, fuel level, range, speed and tire
  pressures; with Remote Connect, door lock, remote engine start and hazard
  lights (controllable), doors, windows, trunk and hood; for plug-in hybrids
  and electric vehicles, battery level, electric range, charging and remaining
  charge time. Miles/psi or kilometers/kPa.
- Scene triggers: vehicle locked or unlocked, remote engine started or
  stopped, charging started or stopped, low fuel, low battery.
- Scene actions: send a command (lock, unlock, engine start/stop, hazard
  lights, refresh) and get the status of a vehicle.
- "Toyota vehicle" dashboard widget with live levels, status and quick
  commands.
- Configuration actions: refresh the vehicles now, sign out.
- English, French, German and Spanish texts and documentation.

[Unreleased]: https://github.com/gboulvin/Gladys-Toyota-North-America/compare/v1.0.1...HEAD
[1.0.1]: https://github.com/gboulvin/Gladys-Toyota-North-America/compare/v1.0.0...v1.0.1
[1.0.0]: https://github.com/gboulvin/Gladys-Toyota-North-America/releases/tag/v1.0.0
