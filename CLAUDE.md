# CLAUDE.md

Project rules for coding assistants (Claude Code reads this file) and for human
contributors.

## What this is

A Gladys Assistant **external integration** for **Toyota North America**
vehicles: a Node.js service (Node 22+, ESM, no build step) that runs in its own
sandboxed Docker container, talks to Gladys through
[`@gladysassistant/integration-sdk`](https://github.com/GladysAssistant/integration-sdk-js)
(its only runtime dependency) and to the Toyota app cloud API with the global
`fetch`. It started from the official JavaScript template. Cloud only, United
States and Canada only.

## Commands

```bash
npm install
npm test                                  # node --test, the built-in runner
node --test test/integration.test.js      # one file
node --test --test-name-pattern "lock"    # tests whose name matches
npm run lint                              # ESLint
npm run format:check                      # Prettier, as the CI runs it
npm run format                            # Prettier, fix in place
npx github:GladysAssistant/integration-store .   # store admission checks
```

The CI (`.github/workflows/ci.yml`) runs `format:check`, `lint` and `test` on
Node 22 and 24, and builds the Docker image: run the three commands before
pushing.

## Architecture

```
index.js               SDK bootstrap only
src/handlers.js        every SDK handler, routed to the integration (testable)
src/integration.js     ToyotaIntegration: session, vehicles, poll, commands, scene triggers
src/vehicle.js         device payload + feature catalog + unit conversion
src/scenes.js          scene actions (manifest `scene_actions`)
src/widgets.js         dashboard widget (manifest `widgets`)
src/i18n.js            runtime messages, en / fr / de / es
src/config.js          DEFAULT_CONFIG (mirrors the manifest defaults) + normalization
src/session.js         the Toyota session file in /data
src/toyota/            auth (ForgeRock + OAuth2), API client, payload parser
test/helpers/          fake Toyota server served through an injected fetch
```

## Rules

- **External ids are forever.** Devices are keyed on the VIN
  (`gladys.externalIds('vehicle', vin)`), features on the keys of `FEATURES` in
  `src/vehicle.js`. Never rename a feature key, a manifest `config_schema`
  key, an action, a scene trigger/action key, a widget key or an output key:
  scenes, dashboards and history are stored on them.
- **Every feature carries `name`, `min`, `max`, `read_only` and
  `has_feedback`**: Gladys stores them NOT NULL. The fake Gladys of the SDK
  refuses a payload missing one, `test/integration.test.js` checks them.
- **Secrets.** The password lives in the `secret` config field; the session
  (tokens) only in `/data/toyota-session.json` (mode 0600). Never log a
  password, a verification code, a token, a full VIN (log the last 4
  characters) or a position. The password is only ever sent to the Toyota
  sign-in endpoint (a test checks it).
- **No loop.** A state change caused by a command sent from Gladys never fires
  a scene trigger (`applyState(..., { fireEvents: false })`).
- **Toyota rate limits.** Keep the 5-minute minimum refresh interval; Gladys
  polls every minute and `pollDevice` skips the polls in between.
- **The container rootfs is read-only.** Write only under `/data`.
- **Versions belong to the Release workflow** (Actions → Release). Never edit
  `version` in `package.json` or in the manifest, nor the `docker_image` tag,
  by hand. `test/manifest.test.js` checks they agree.
- **Changelog.** Every user-visible change adds a line under `## [Unreleased]`
  in `CHANGELOG.md` (`### Added`, `Changed`, `Fixed`, `Removed`, `Security`).
  Never write a version heading: the Release workflow moves the section.
- **Four languages.** Every user-facing text is in English, French, German and
  Spanish: manifest texts (`label`, `description`, `placeholder`), runtime
  messages (`src/i18n.js`), widget texts and `docs/{en,fr,de,es}.md`, kept in
  sync. `test/manifest.test.js` fails on a missing language.
- **Manifest.** Declaring `countries` / `keywords` requires
  `gladys_version >= 5.3.0`; the catalog `description` holds 10 to 100
  characters per language; widget labels 3 to 30. The tests tie the manifest
  to the code (actions, scene actions, triggers, widgets, defaults).
- **Tests never touch the network**: inject `createFakeToyota().fetch`.
- **Style.** Prettier formats, ESLint catches mistakes. Comments explain why,
  in English.
