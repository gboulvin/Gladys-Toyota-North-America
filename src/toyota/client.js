// -----------------------------------------------------------------------------
// Toyota North America connected services API (the API of the Toyota app).
//
// Two vehicle generations speak two dialects:
//   - "17CYPLUS", "21MM", "24MM" (2018+ multimedia): the `global` endpoints,
//     commands as plain strings ("door-lock");
//   - "17CY" (2017-2019 Entune): the `legacy` endpoints, commands as a code and
//     a value ({ code: "DL", value: 1 }).
// Older generations (PRE17CY, GR86) have no connected services: skipped.
//
// The remote endpoints (locks, doors, engine, commands) require the "Remote
// Connect" subscription; telemetry (odometer, fuel, tires) does not.
// -----------------------------------------------------------------------------

import { ToyotaAuthError } from './auth.js';

export const API_GATEWAY = 'https://onecdn.telematicsct.com/oneapi/';
// Public keys of the Toyota app, the same for every user.
const API_KEY = 'pypIHG015k4ABHWbcI4G0a94F7cC0JDo1OynpAsG';
const APP_VERSION = '3.4.0';
const USER_AGENT = 'ToyotaOneApp/3.10.0 (com.toyota.oneapp; build:3100; Android 14) okhttp/4.12.0';
const REQUEST_TIMEOUT_MS = 30 * 1000;

export const GENERATIONS = {
  PLUS: ['17CYPLUS', '21MM', '24MM'],
  LEGACY: ['17CY'],
};

// Commands understood by the integration, mapped to both dialects.
export const COMMANDS = {
  lock: { plus: 'door-lock', legacy: { code: 'DL', value: 1 } },
  unlock: { plus: 'door-unlock', legacy: { code: 'DL', value: 2 } },
  engine_start: { plus: 'engine-start', legacy: { code: 'RES', value: 1 } },
  engine_stop: { plus: 'engine-stop', legacy: { code: 'RES', value: 2 } },
  hazards_on: { plus: 'hazard-on', legacy: { code: 'HZ', value: 1 } },
  hazards_off: { plus: 'hazard-off', legacy: { code: 'HZ', value: 2 } },
};

export class ToyotaApiError extends Error {
  constructor(message, status) {
    super(message);
    this.name = 'ToyotaApiError';
    this.status = status;
  }
}

export function isSupportedGeneration(generation) {
  return GENERATIONS.PLUS.includes(generation) || GENERATIONS.LEGACY.includes(generation);
}

export function isLegacy(generation) {
  return GENERATIONS.LEGACY.includes(generation);
}

export class ToyotaClient {
  /**
   * @param {import('./auth.js').ToyotaAuth} auth
   * @param {{ fetch?: typeof fetch }} [options]
   */
  constructor(auth, { fetch: fetchImpl = globalThis.fetch } = {}) {
    this.auth = auth;
    this.fetch = fetchImpl;
  }

  async request(method, endpoint, { headers = {}, body } = {}) {
    const response = await this.fetch(new URL(endpoint, API_GATEWAY), {
      method,
      headers: {
        Authorization: `Bearer ${await this.auth.getAccessToken()}`,
        'X-API-KEY': API_KEY,
        'X-GUID': this.auth.getGuid(),
        'X-CHANNEL': 'ONEAPP',
        'X-BRAND': 'T',
        'X-APPVERSION': APP_VERSION,
        'X-LOCALE': 'en-US',
        'User-Agent': USER_AGENT,
        Accept: 'application/json',
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...headers,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (response.status === 401) {
      throw new ToyotaAuthError('Toyota refused the session, sign in again', 'session_expired');
    }
    if (!response.ok) {
      throw new ToyotaApiError(
        `Toyota API ${method} ${endpoint}: HTTP ${response.status}`,
        response.status,
      );
    }
    const text = await response.text();
    if (!text) {
      return null;
    }
    const json = JSON.parse(text);
    return json && typeof json === 'object' && 'payload' in json ? json.payload : json;
  }

  vehicleHeaders(vehicle) {
    return { VIN: vehicle.vin, 'x-region': vehicle.region || 'US' };
  }

  /** The vehicles of the account (raw list of the API). */
  async getVehicles() {
    const list = await this.request('GET', 'v2/vehicle/guid');
    return Array.isArray(list) ? list : [];
  }

  async getTelemetry(vehicle) {
    return this.request('GET', 'v2/telemetry', {
      headers: {
        ...this.vehicleHeaders(vehicle),
        GENERATION: isLegacy(vehicle.generation) ? '17CY' : '17CYPLUS',
      },
    });
  }

  async getRemoteStatus(vehicle) {
    const endpoint = isLegacy(vehicle.generation)
      ? 'v2/legacy/remote/status'
      : 'v1/global/remote/status';
    return this.request('GET', endpoint, { headers: this.vehicleHeaders(vehicle) });
  }

  async getEngineStatus(vehicle) {
    const endpoint = isLegacy(vehicle.generation)
      ? 'v1/legacy/remote/engine-status'
      : 'v1/global/remote/engine-status';
    return this.request('GET', endpoint, { headers: this.vehicleHeaders(vehicle) });
  }

  async getElectricStatus(vehicle) {
    return this.request('GET', 'v2/electric/status', { headers: this.vehicleHeaders(vehicle) });
  }

  /** Ask the vehicle to upload a fresh status (it answers within ~a minute). */
  async requestRefresh(vehicle) {
    const legacy = isLegacy(vehicle.generation);
    return this.request(
      'POST',
      legacy ? 'v1/legacy/remote/refresh-status' : 'v1/global/remote/refresh-status',
      {
        headers: this.vehicleHeaders(vehicle),
        body: {
          guid: this.auth.getGuid(),
          deviceId: this.auth.getDeviceId(),
          vin: vehicle.vin,
          ...(legacy ? { deviceType: 'Android' } : {}),
        },
      },
    );
  }

  /** Send a remote command, `command` being a key of COMMANDS. */
  async sendCommand(vehicle, command) {
    const mapping = COMMANDS[command];
    if (!mapping) {
      throw new ToyotaApiError(`Unknown command "${command}"`);
    }
    if (isLegacy(vehicle.generation)) {
      return this.request('POST', 'v1/legacy/remote/command', {
        headers: this.vehicleHeaders(vehicle),
        body: {
          command: mapping.legacy,
          guid: this.auth.getGuid(),
          deviceId: this.auth.getDeviceId(),
          deviceType: 'Android',
          vin: vehicle.vin,
        },
      });
    }
    return this.request('POST', 'v1/global/remote/command', {
      headers: this.vehicleHeaders(vehicle),
      body: { command: mapping.plus },
    });
  }
}
