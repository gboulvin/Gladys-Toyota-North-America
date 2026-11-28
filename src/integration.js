// -----------------------------------------------------------------------------
// The Toyota integration: account session, vehicle list, polling, commands,
// scene triggers. index.js wires it to the SDK; everything here takes the
// `gladys` client as a dependency so the tests run it against the SDK's fake
// Gladys, with a fake `fetch` (no network in the tests).
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { normalizeConfig } from './config.js';
import { t } from './i18n.js';
import { loadSession, saveSession } from './session.js';
import { ToyotaAuth, ToyotaAuthError } from './toyota/auth.js';
import { ToyotaClient } from './toyota/client.js';
import {
  applyElectricStatus,
  applyEngineStatus,
  applyRemoteStatus,
  applyTelemetry,
  emptyState,
  parseVehicleInfo,
} from './toyota/parser.js';
import {
  FEATURES,
  buildVehicleDevice,
  buildVehicleStates,
  displayDistance,
  vehicleIds,
} from './vehicle.js';

const logger = createLogger({ name: 'toyota' });

// Scene trigger keys, as declared in the manifest `scene_triggers` (forever).
export const TRIGGERS = {
  LOCK_CHANGED: 'lock_changed',
  ENGINE_CHANGED: 'engine_changed',
  CHARGING_CHANGED: 'charging_changed',
  LOW_FUEL: 'low_fuel',
  LOW_BATTERY: 'low_battery',
};

// Widget key, as declared in the manifest `widgets`.
export const VEHICLE_WIDGET = 'vehicle';

// Commands accepted from Gladys (lock switch, scenes, widget).
export const COMMAND_KEYS = [
  'lock',
  'unlock',
  'engine_start',
  'engine_stop',
  'hazards_on',
  'hazards_off',
];

// After a command, the vehicle needs some time to report its new state.
const DEFAULT_FOLLOW_UP_MS = 45 * 1000;
// Gladys' poll ticks drift by a few milliseconds: half a minute of tolerance.
const POLL_TOLERANCE_MS = 30 * 1000;

const VIN_PATTERN = /:vehicle:([A-Z0-9]+)/i;

export class ToyotaIntegration {
  /**
   * @param {import('@gladysassistant/integration-sdk').GladysIntegration} gladys
   * @param {object} [options]
   * @param {typeof fetch} [options.fetch] injectable for the tests
   * @param {number} [options.followUpMs] delay of the re-read after a command (0: none)
   * @param {(session: object|null) => Promise<void>} [options.saveSession]
   * @param {() => Promise<object|null>} [options.loadSession]
   */
  constructor(gladys, options = {}) {
    this.gladys = gladys;
    this.fetch = options.fetch ?? globalThis.fetch;
    this.followUpMs = options.followUpMs ?? DEFAULT_FOLLOW_UP_MS;
    this.persistSession = options.saveSession ?? saveSession;
    this.readSession = options.loadSession ?? loadSession;
    this.config = normalizeConfig();
    this.vehicles = new Map(); // vin -> { info, state, hazards }
    this.lastReads = new Map(); // vin -> timestamp of the last read
    this.timers = new Set();
    this.auth = this.createAuth(null);
    this.client = new ToyotaClient(this.auth, { fetch: this.fetch });
  }

  createAuth(session) {
    return new ToyotaAuth({
      fetch: this.fetch,
      session,
      onSession: (next) => this.persistSession(next),
    });
  }

  setConfig(config) {
    this.config = normalizeConfig(config);
  }

  /** (Re)load the saved session and the vehicle list. Never throws. */
  async start(config) {
    this.setConfig(config);
    if (!this.auth.isLoggedIn()) {
      const session = await this.readSession();
      if (session) {
        this.auth = this.createAuth(session);
        this.client = new ToyotaClient(this.auth, { fetch: this.fetch });
      }
    }
    if (!this.auth.isLoggedIn()) {
      await this.reportStatus(false, t('not_logged_in'));
      return;
    }
    try {
      await this.loadVehicles();
      await this.publishDevices();
      await this.reportStatus(true);
    } catch (err) {
      await this.handleError(err, 'start');
    }
  }

  stop() {
    for (const timer of this.timers) {
      clearTimeout(timer);
    }
    this.timers.clear();
  }

  async reportStatus(connected, message) {
    await this.gladys.setConnectionStatus(connected, message).catch(() => {});
  }

  /** Map an error to the connection status. Returns the user message. */
  async handleError(err, context) {
    if (err instanceof ToyotaAuthError) {
      logger.warn(`${context}: ${err.message}`);
      const message = t(err.code);
      if (['session_expired', 'not_logged_in'].includes(err.code)) {
        await this.reportStatus(false, message);
      }
      return message;
    }
    logger.error(`${context} failed`, err);
    return t('api_unreachable');
  }

  // --- Account ---------------------------------------------------------------

  async sendCode() {
    if (!this.config.username || !this.config.password) {
      return t('missing_credentials');
    }
    this.auth = this.createAuth(null);
    this.client = new ToyotaClient(this.auth, { fetch: this.fetch });
    try {
      const { codeRequired } = await this.auth.startLogin(
        this.config.username,
        this.config.password,
      );
      if (codeRequired) {
        logger.info('Verification code requested');
        return t('code_sent');
      }
      return this.afterSignIn();
    } catch (err) {
      return this.handleError(err, 'sign-in');
    }
  }

  async verifyCode(code) {
    try {
      await this.auth.verifyCode(code);
      return this.afterSignIn();
    } catch (err) {
      return this.handleError(err, 'verification');
    }
  }

  async afterSignIn() {
    logger.info('Signed in to the Toyota account');
    await this.loadVehicles();
    await this.publishDevices();
    await this.reportStatus(true);
    this.refreshWidget();
    return t('signed_in', { count: this.vehicles.size });
  }

  async signOut() {
    this.stop();
    await this.auth.logout();
    this.vehicles.clear();
    this.lastReads.clear();
    await this.publishDevices();
    await this.reportStatus(false, t('not_logged_in'));
    return t('signed_out');
  }

  // --- Vehicles --------------------------------------------------------------

  async loadVehicles() {
    const list = await this.client.getVehicles();
    const next = new Map();
    for (const raw of list) {
      const info = parseVehicleInfo(raw);
      if (!info) {
        continue;
      }
      if (!info.supported) {
        logger.info(
          `Vehicle …${info.vin.slice(-4)} skipped: generation ${info.generation} has no connected services`,
        );
        continue;
      }
      const previous = this.vehicles.get(info.vin);
      next.set(info.vin, {
        info,
        state: previous?.state ?? emptyState(),
        hazards: previous?.hazards ?? 0,
      });
    }
    this.vehicles = next;
    logger.info(`${next.size} vehicle(s) on the Toyota account`);
  }

  buildDiscoveredDevices() {
    return [...this.vehicles.values()].map(({ info }) =>
      buildVehicleDevice(this.gladys, info, this.config),
    );
  }

  async publishDevices() {
    await this.gladys.publishDiscoveredDevices(this.buildDiscoveredDevices());
  }

  /** The vehicle entry owning a device or feature external id. */
  findVehicle(externalId) {
    const match = VIN_PATTERN.exec(String(externalId ?? ''));
    if (!match) {
      return null;
    }
    const entry = this.vehicles.get(match[1].toUpperCase());
    if (!entry) {
      return null;
    }
    const deviceId = vehicleIds(this.gladys, entry.info.vin).device;
    const id = String(externalId);
    return id === deviceId || id.startsWith(`${deviceId}:`) ? entry : null;
  }

  /**
   * onPoll: read the vehicle at the interval of the configuration (Gladys
   * polls every minute). Resolves `true` when the vehicle was read.
   */
  async pollDevice(device) {
    const entry = this.findVehicle(device.external_id);
    if (!entry || !this.auth.isLoggedIn()) {
      return false;
    }
    const last = this.lastReads.get(entry.info.vin);
    if (
      last !== undefined &&
      Date.now() - last < this.config.poll_frequency * 1000 - POLL_TOLERANCE_MS
    ) {
      return false;
    }
    this.lastReads.set(entry.info.vin, Date.now());
    try {
      await this.refreshVehicle(entry);
      await this.reportStatus(true);
    } catch (err) {
      await this.handleError(err, `poll …${entry.info.vin.slice(-4)}`);
    }
    return true;
  }

  /** Read every endpoint the vehicle supports, then publish and fire events. */
  async refreshVehicle(entry, { wake = false } = {}) {
    const { info } = entry;
    if (wake && info.subscribed) {
      await this.client.requestRefresh(info).catch((err) => {
        logger.debug(`Refresh request failed: ${err.message}`);
      });
    }
    const reads = [
      ['telemetry', this.client.getTelemetry(info)],
      ['remote', info.subscribed ? this.client.getRemoteStatus(info) : null],
      ['engine', info.subscribed ? this.client.getEngineStatus(info) : null],
      ['electric', info.electric ? this.client.getElectricStatus(info) : null],
    ];
    const results = await Promise.allSettled(reads.map(([, promise]) => promise));
    const data = {};
    let failures = 0;
    results.forEach((result, index) => {
      const [name] = reads[index];
      if (result.status === 'fulfilled') {
        data[name] = result.value;
      } else {
        failures += 1;
        // A session refused by Toyota stops here: every read would fail.
        if (result.reason instanceof ToyotaAuthError) {
          throw result.reason;
        }
        logger.debug(`${name} read failed for …${info.vin.slice(-4)}: ${result.reason?.message}`);
      }
    });
    if (failures === reads.filter(([, promise]) => promise).length) {
      throw results.find((result) => result.status === 'rejected').reason;
    }
    // Start from the previous state: a read that failed keeps its values.
    const state = { ...entry.state };
    applyTelemetry(state, data.telemetry);
    applyRemoteStatus(state, data.remote);
    applyEngineStatus(state, data.engine);
    applyElectricStatus(state, data.electric);
    await this.applyState(entry, state);
    return state;
  }

  /** Store a new state, fire the scene triggers it implies, publish it. */
  async applyState(entry, state, { fireEvents = true } = {}) {
    const previous = entry.state;
    entry.state = state;
    if (fireEvents) {
      await this.fireTriggers(entry, previous, state);
    }
    const states = buildVehicleStates(this.gladys, entry.info, state, this.config);
    if (states.length > 0) {
      await this.gladys.publishChangedStates(states, { heartbeat: 6 * 60 * 60 * 1000 });
    }
    this.refreshWidget();
  }

  async fireTriggers(entry, previous, state) {
    const device = vehicleIds(this.gladys, entry.info.vin).device;
    const vehicle = entry.info.name;
    const events = [];
    const flipped = (key) =>
      previous[key] !== null && state[key] !== null && previous[key] !== state[key];
    if (flipped('locked')) {
      events.push([
        TRIGGERS.LOCK_CHANGED,
        { device, state: state.locked ? 'locked' : 'unlocked', vehicle },
      ]);
    }
    if (flipped('engine_running')) {
      events.push([
        TRIGGERS.ENGINE_CHANGED,
        { device, state: state.engine_running ? 'started' : 'stopped', vehicle },
      ]);
    }
    if (flipped('charging')) {
      events.push([
        TRIGGERS.CHARGING_CHANGED,
        {
          device,
          state: state.charging ? 'started' : 'stopped',
          battery_level: state.battery_level,
          vehicle,
        },
      ]);
    }
    const threshold = this.config.low_level_threshold;
    const crossedBelow = (key) =>
      previous[key] !== null &&
      state[key] !== null &&
      previous[key] >= threshold &&
      state[key] < threshold;
    if (crossedBelow('fuel_level')) {
      events.push([
        TRIGGERS.LOW_FUEL,
        {
          device,
          fuel_level: state.fuel_level,
          range: displayDistance(state.range, this.config),
          vehicle,
        },
      ]);
    }
    if (crossedBelow('battery_level')) {
      events.push([
        TRIGGERS.LOW_BATTERY,
        {
          device,
          battery_level: state.battery_level,
          range: displayDistance(state.ev_range, this.config),
          vehicle,
        },
      ]);
    }
    for (const [key, data] of events) {
      logger.info(`Scene event ${key} for …${entry.info.vin.slice(-4)}`);
      await this.gladys.publishSceneEvent(key, data).catch((err) => {
        logger.warn(`Scene event ${key} refused: ${err.message}`);
      });
    }
  }

  async refreshAll() {
    if (!this.auth.isLoggedIn()) {
      return t('not_logged_in');
    }
    try {
      await this.loadVehicles();
      await this.publishDevices();
      for (const entry of this.vehicles.values()) {
        await this.refreshVehicle(entry, { wake: true });
        this.lastReads.set(entry.info.vin, Date.now());
      }
      await this.reportStatus(true);
      return t('refreshed', { count: this.vehicles.size });
    } catch (err) {
      return this.handleError(err, 'refresh');
    }
  }

  // --- Commands --------------------------------------------------------------

  /**
   * Send a remote command. Resolves `false` when the vehicle cannot receive
   * it (no Remote Connect subscription); throws on an API failure.
   *
   * The state the command implies is published right away, WITHOUT firing the
   * scene triggers (a scene bound to "vehicle locked" that locks the vehicle
   * would loop), then the vehicle is re-read once it had time to report.
   */
  async runCommand(entry, command) {
    if (!COMMAND_KEYS.includes(command)) {
      throw new Error(`Unknown command "${command}"`);
    }
    if (!entry.info.subscribed) {
      return false;
    }
    logger.info(`Command ${command} -> …${entry.info.vin.slice(-4)}`);
    await this.client.sendCommand(entry.info, command);
    const state = { ...entry.state };
    if (command === 'lock' || command === 'unlock') {
      state.locked = command === 'lock';
    } else if (command === 'engine_start' || command === 'engine_stop') {
      state.engine_running = command === 'engine_start';
    } else {
      entry.hazards = command === 'hazards_on' ? 1 : 0;
      await this.gladys.publishState(
        vehicleIds(this.gladys, entry.info.vin).feature(FEATURES.HAZARDS),
        entry.hazards,
      );
    }
    await this.applyState(entry, state, { fireEvents: false });
    this.scheduleFollowUp(entry);
    return true;
  }

  scheduleFollowUp(entry) {
    if (!this.followUpMs) {
      return;
    }
    const timer = setTimeout(async () => {
      this.timers.delete(timer);
      try {
        // The command is done: its outcome is already the stored state, so
        // the re-read only fires events for changes it did not cause.
        await this.refreshVehicle(entry, { wake: true });
      } catch (err) {
        await this.handleError(err, 'follow-up refresh');
      }
    }, this.followUpMs);
    timer.unref?.();
    this.timers.add(timer);
  }

  /** onSetValue: the lock, the remote engine start and the hazard lights. */
  async setValue(device, feature, value) {
    const entry = this.findVehicle(device.external_id);
    if (!entry) {
      throw new Error(`Unknown vehicle ${device.external_id}`);
    }
    const ids = vehicleIds(this.gladys, entry.info.vin);
    const on = Number(value) === 1;
    const commands = {
      [ids.feature(FEATURES.LOCK)]: on ? 'lock' : 'unlock',
      [ids.feature(FEATURES.ENGINE)]: on ? 'engine_start' : 'engine_stop',
      [ids.feature(FEATURES.HAZARDS)]: on ? 'hazards_on' : 'hazards_off',
    };
    const command = commands[feature.external_id];
    if (!command) {
      throw new Error(`Feature ${feature.external_id} is read-only`);
    }
    if (!(await this.runCommand(entry, command))) {
      throw new Error(t('no_subscription').en);
    }
  }

  refreshWidget() {
    try {
      this.gladys.requestWidgetRefresh(VEHICLE_WIDGET);
    } catch (err) {
      logger.debug(`Widget refresh nudge dropped: ${err.message}`);
    }
  }
}
