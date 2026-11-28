// -----------------------------------------------------------------------------
// Turn the raw answers of the Toyota API into one flat vehicle state, in
// canonical units (km, kPa, km/h, %). Every value is `null` when the API does
// not report it: the integration then simply publishes nothing for it.
//
// Pure functions, no I/O: tested with the payload shapes the Toyota app
// receives (see test/parser.test.js).
// -----------------------------------------------------------------------------

import { isSupportedGeneration } from './client.js';

const KM_PER_MILE = 1.609344;
const KPA_PER_PSI = 6.894757;
const KPA_PER_BAR = 100;

/** Vehicle identity, from one entry of the account vehicle list. */
export function parseVehicleInfo(raw) {
  if (!raw?.vin) {
    return null;
  }
  const model = [raw.modelYear, raw.modelName].filter(Boolean).join(' ').trim();
  return {
    vin: String(raw.vin).toUpperCase(),
    generation: raw.generation ?? null,
    region: raw.region || 'US',
    name: (raw.nickName || '').trim() || model || `Toyota ${String(raw.vin).slice(-6)}`,
    model: model || null,
    subscribed: raw.remoteSubscriptionStatus === 'ACTIVE',
    electric: raw.evVehicle === true,
    supported: isSupportedGeneration(raw.generation),
  };
}

function toNumber(value) {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

// A telemetry value is either a primitive or `{ value, unit }`.
function measure(raw) {
  if (raw && typeof raw === 'object') {
    return { value: toNumber(raw.value), unit: String(raw.unit ?? '').toLowerCase() };
  }
  return { value: toNumber(raw), unit: '' };
}

const round = (value, digits = 1) =>
  value === null ? null : Math.round(value * 10 ** digits) / 10 ** digits;

/** A distance in km, from a value in miles or kilometers. */
export function toKm({ value, unit }) {
  if (value === null) {
    return null;
  }
  return round(/^mi/.test(unit) ? value * KM_PER_MILE : value);
}

/** A pressure in kPa, from a value in psi, bar or kPa. */
export function toKpa({ value, unit }) {
  if (value === null) {
    return null;
  }
  if (unit === 'psi') {
    return round(value * KPA_PER_PSI);
  }
  if (unit === 'bar') {
    return round(value * KPA_PER_BAR);
  }
  return round(value);
}

/** A speed in km/h, from a value in mph or km/h. */
export function toKmh({ value, unit }) {
  if (value === null) {
    return null;
  }
  return round(/^(mph|mi)/.test(unit) ? value * KM_PER_MILE : value);
}

export function emptyState() {
  return {
    odometer: null,
    fuel_level: null,
    range: null,
    speed: null,
    tire_fl: null,
    tire_fr: null,
    tire_rl: null,
    tire_rr: null,
    locked: null,
    doors_open: null,
    windows_open: null,
    trunk_open: null,
    hood_open: null,
    engine_running: null,
    latitude: null,
    longitude: null,
    battery_level: null,
    ev_range: null,
    charging: null,
    charge_time: null,
    last_update: null,
  };
}

function setLocation(state, latitude, longitude) {
  const lat = toNumber(latitude);
  const lon = toNumber(longitude);
  if (lat !== null && lon !== null && !(lat === 0 && lon === 0)) {
    state.latitude = lat;
    state.longitude = lon;
  }
}

function toIso(value) {
  if (!value) {
    return null;
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

/** Odometer, fuel, range, tires, speed, parked location. */
export function applyTelemetry(state, telemetry) {
  if (!telemetry || typeof telemetry !== 'object') {
    return state;
  }
  if (telemetry.odometer !== undefined) {
    state.odometer = toKm(measure(telemetry.odometer));
  }
  if (telemetry.fuelLevel !== undefined) {
    state.fuel_level = measure(telemetry.fuelLevel).value;
  }
  if (telemetry.distanceToEmpty !== undefined) {
    state.range = toKm(measure(telemetry.distanceToEmpty));
  }
  if (telemetry.speed !== undefined) {
    state.speed = toKmh(measure(telemetry.speed));
  }
  const tires = {
    tire_fl: telemetry.flTirePressure,
    tire_fr: telemetry.frTirePressure,
    tire_rl: telemetry.rlTirePressure,
    tire_rr: telemetry.rrTirePressure,
  };
  for (const [key, raw] of Object.entries(tires)) {
    if (raw !== undefined && raw !== null) {
      state[key] = toKpa(measure(raw));
    }
  }
  if (telemetry.vehicleLocation) {
    setLocation(state, telemetry.vehicleLocation.latitude, telemetry.vehicleLocation.longitude);
  }
  // Window telemetry of the newer generations: 1 = open, 2 = closed.
  const windows = ['driverWindow', 'passengerWindow', 'rlWindow', 'rrWindow', 'sunRoof']
    .map((key) => telemetry[key])
    .filter((value) => value === 1 || value === 2);
  if (windows.length > 0 && state.windows_open === null) {
    state.windows_open = windows.some((value) => value === 1);
  }
  state.last_update = toIso(telemetry.lastTimestamp) ?? state.last_update;
  return state;
}

const OPEN_VALUES = ['open', 'opened'];
const KNOWN_VALUES = ['closed', 'open', 'opened', 'locked', 'unlocked'];

/** Doors, locks, windows, trunk, hood and real-time location (Remote Connect). */
export function applyRemoteStatus(state, status) {
  if (!status || typeof status !== 'object') {
    return state;
  }
  setLocation(state, status.latitude, status.longitude);
  const categories = Array.isArray(status.vehicleStatus) ? status.vehicleStatus : [];
  const locks = [];
  const doors = [];
  const windows = [];
  for (const category of categories) {
    for (const section of category?.sections ?? []) {
      const values = (section?.values ?? []).map((entry) =>
        String(entry?.value ?? '').toLowerCase(),
      );
      if (!values.length || !KNOWN_VALUES.includes(values[0])) {
        continue;
      }
      const key = `${category.category} ${section.section}`.toLowerCase();
      const open = OPEN_VALUES.includes(values[0]);
      if (values.length >= 2) {
        locks.push(values[1] === 'locked');
      }
      if (/hatch|trunk|tailgate/.test(key)) {
        state.trunk_open = open;
      } else if (/hood/.test(key)) {
        state.hood_open = open;
      } else if (/window|moonroof|sunroof/.test(key)) {
        windows.push(open);
      } else if (/door/.test(key)) {
        doors.push(open);
      }
    }
  }
  if (locks.length) {
    state.locked = locks.every(Boolean);
  }
  if (doors.length) {
    state.doors_open = doors.some(Boolean);
  }
  if (windows.length) {
    state.windows_open = windows.some(Boolean);
  }
  state.last_update = toIso(status.occurrenceDate) ?? state.last_update;
  return state;
}

/** Remote engine start status. */
export function applyEngineStatus(state, engine) {
  if (engine && engine.status !== undefined && engine.status !== null) {
    state.engine_running = String(engine.status) === '1' || engine.status === true;
  }
  return state;
}

/** Battery, electric range and charge (plug-in hybrids and electric vehicles). */
export function applyElectricStatus(state, electric) {
  const charge = electric?.vehicleInfo?.chargeInfo;
  if (!charge) {
    return state;
  }
  state.battery_level = toNumber(charge.chargeRemainingAmount);
  state.ev_range = toKm({
    value: toNumber(charge.evDistance),
    unit: String(charge.evDistanceUnit ?? '').toLowerCase(),
  });
  // Connector status 5 means "not charging" for the Toyota app.
  const connector = toNumber(charge.connectorStatus);
  if (connector !== null) {
    state.charging = connector !== 5;
  }
  const minutes = toNumber(charge.remainingChargeTime);
  if (minutes !== null) {
    state.charge_time = minutes < 0 ? 0 : minutes;
  }
  return state;
}
