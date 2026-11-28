# Toyota North America — Gladys Assistant integration

External integration for [Gladys Assistant](https://gladysassistant.com) that
controls and monitors Toyota vehicles through the connected services of the
**Toyota app** (United States and Canada).

- **Transport:** cloud (Toyota servers, no local connection to the vehicle).
- **Countries:** United States (`US`) and Canada (`CA`) only.
- **Languages:** English, French, German, Spanish (manifest, messages, docs).
- **Requires:** Gladys Assistant ≥ 5.3.0.

Built from the official
[JavaScript integration template](https://github.com/GladysAssistant/integration-template-js)
and the [`@gladysassistant/integration-sdk`](https://github.com/GladysAssistant/integration-sdk-js).
The Toyota API calls follow the reverse-engineered protocol of the Home
Assistant integration [widewing/ha-toyota-na](https://github.com/widewing/ha-toyota-na)
(thanks to its authors); this is an independent project, not affiliated with
or endorsed by Toyota.

## Features

| Surface          | What                                                                                                                                                                                               |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Device (per VIN) | Odometer, fuel level, range, speed, 4 tire pressures; with Remote Connect: lock, remote engine start, hazard lights, doors, windows, trunk, hood; EV: battery, electric range, charging, time left |
| Scene triggers   | `lock_changed`, `engine_changed`, `charging_changed`, `low_fuel`, `low_battery`                                                                                                                    |
| Scene actions    | `remote_command` (lock, unlock, engine start/stop, hazards on/off, refresh), `get_status` (state as outputs)                                                                                       |
| Dashboard widget | `vehicle`: live fuel/battery, range and odometer tiles, lock/doors/windows/engine/charge status, lock/unlock, start/stop and map buttons                                                           |
| Configuration    | Two-step sign-in with the verification code Toyota sends (`send_code`, `verify_code`), `refresh`, `sign_out`                                                                                       |

User documentation: [`docs/en.md`](docs/en.md), [`docs/fr.md`](docs/fr.md),
[`docs/de.md`](docs/de.md), [`docs/es.md`](docs/es.md).

## How the sign-in works

The Toyota account uses a ForgeRock sign-in tree that asks a one-time code sent
by email or SMS. Gladys has no interactive multi-step form, so the integration
splits it into two Configuration buttons: step 1 posts the saved credentials
and stops at the code prompt; step 2 resumes with the code and gets the OAuth2
tokens. Only the session (tokens + a random device id) is saved, in
`/data/toyota-session.json` (mode `0600`); the refresh token keeps it alive
across restarts.

## Project structure

```
index.js                     SDK bootstrap (no Toyota logic)
src/handlers.js              SDK handlers -> integration (actions, poll, set value, scenes, widgets)
src/integration.js           session, vehicle list, polling, commands, scene triggers
src/vehicle.js               Gladys device + features of a vehicle, unit conversion
src/scenes.js                scene actions (remote_command, get_status)
src/widgets.js               dashboard widget (vehicle)
src/i18n.js                  runtime messages in en / fr / de / es
src/config.js                config defaults + normalization
src/session.js               session persistence in /data
src/toyota/auth.js           ForgeRock sign-in + OAuth2 tokens
src/toyota/client.js         Toyota API (17CYPLUS / 21MM / 24MM and legacy 17CY)
src/toyota/parser.js         raw API payloads -> one flat state, canonical units
test/                        node --test, fake Gladys (SDK) + fake Toyota server (no network)
docs/{en,fr,de,es}.md        user documentation, re-hosted by Gladys
```

## Development

```bash
npm install
npm test               # node --test
npm run lint           # ESLint
npm run format:check   # Prettier
```

Run it against a Gladys instance:

```bash
GLADYS_HOST_API_URL="http://localhost:1443" \
GLADYS_INTEGRATION_TOKEN="<token>" \
GLADYS_INTEGRATION_SELECTOR="toyota-north-america" \
TOYOTA_DATA_DIR=./data \
LOG_LEVEL=debug \
npm start
```

`TOYOTA_DATA_DIR` moves the session file out of `/data` for a local run.

## Release

Describe the changes under `## [Unreleased]` in [`CHANGELOG.md`](CHANGELOG.md),
then **Actions → Release → Run workflow** (`patch`, `minor` or `major`). The
workflow bumps `package.json` and the manifest, rolls the changelog, tags,
builds the multi-arch image to `ghcr.io/gboulvin/gladys-toyota-north-america`
and publishes the GitHub Release. The GHCR package must be **public** so that
Gladys can pull it anonymously.

## License

Apache-2.0
