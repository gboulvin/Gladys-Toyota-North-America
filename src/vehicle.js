// -----------------------------------------------------------------------------
// One Gladys device per Toyota vehicle.
//
// The device external id is built from the VIN (never from the nickname, which
// the user can rename in the Toyota app). The features depend on what the
// vehicle offers:
//   - every vehicle: odometer, fuel level, range, speed, tire pressures;
//   - Remote Connect subscription: lock, remote engine start, hazard lights,
//     doors, windows, trunk and hood;
//   - plug-in hybrid / electric: battery level, electric range, charging,
//     remaining charge time.
//
// Values arrive in canonical units (km, kPa, km/h, see src/toyota/parser.js)
// and are published in the unit system the user picked.
// -----------------------------------------------------------------------------

import {
  DEVICE_FEATURE_CATEGORIES as C,
  DEVICE_FEATURE_TYPES as T,
  DEVICE_FEATURE_UNITS as U,
  DEVICE_POLL_FREQUENCIES,
} from '@gladysassistant/integration-sdk';
import { UNIT_SYSTEMS } from './config.js';

export const DEVICE_TYPE = 'vehicle';

const KM_PER_MILE = 1.609344;
const KPA_PER_PSI = 6.894757;

// Feature keys: part of the external ids, never renamed.
export const FEATURES = {
  ODOMETER: 'odometer',
  FUEL_LEVEL: 'fuel-level',
  RANGE: 'range',
  SPEED: 'speed',
  TIRE_FL: 'tire-front-left',
  TIRE_FR: 'tire-front-right',
  TIRE_RL: 'tire-rear-left',
  TIRE_RR: 'tire-rear-right',
  LOCK: 'lock',
  ENGINE: 'remote-engine',
  HAZARDS: 'hazard-lights',
  DOORS: 'doors-open',
  WINDOWS: 'windows-open',
  TRUNK: 'trunk',
  HOOD: 'hood',
  BATTERY_LEVEL: 'battery-level',
  EV_RANGE: 'electric-range',
  CHARGING: 'charging',
  CHARGE_TIME: 'charge-time',
};

const metricOr = (config, metric, imperial) =>
  config.unit_system === UNIT_SYSTEMS.METRIC ? metric : imperial;

const distance = (config) => ({
  unit: metricOr(config, U.KM, U.MILE),
  convert: (km) => (config.unit_system === UNIT_SYSTEMS.METRIC ? km : km / KM_PER_MILE),
});

const binary = (value) => (value === null ? null : value ? 1 : 0);
const round = (value) => (value === null ? null : Math.round(value * 10) / 10);

/**
 * The feature catalog: Gladys columns + how to read the value from the state.
 * `when` says which vehicles get the feature.
 */
function featureCatalog(config) {
  const km = distance(config);
  const tire = (name, stateKey) => ({
    name,
    when: 'all',
    category: C.ELECTRICAL_VEHICLE_STATE,
    type: T.ELECTRICAL_VEHICLE_STATE.TIRE_PRESSURE,
    unit: metricOr(config, U.KILO_PASCAL, U.PSI),
    min: 0,
    max: metricOr(config, 600, 90),
    read: (state) =>
      state[stateKey] === null
        ? null
        : round(
            config.unit_system === UNIT_SYSTEMS.METRIC
              ? state[stateKey]
              : state[stateKey] / KPA_PER_PSI,
          ),
  });
  return {
    [FEATURES.ODOMETER]: {
      name: 'Odometer',
      when: 'all',
      category: C.ELECTRICAL_VEHICLE_STATE,
      type: T.ELECTRICAL_VEHICLE_STATE.ODOMETER,
      unit: km.unit,
      min: 0,
      max: 2000000,
      read: (state) => (state.odometer === null ? null : Math.round(km.convert(state.odometer))),
    },
    [FEATURES.FUEL_LEVEL]: {
      name: 'Fuel level',
      when: 'all',
      category: C.LEVEL_SENSOR,
      type: T.LEVEL_SENSOR.LIQUID_LEVEL_PERCENT,
      unit: U.PERCENT,
      min: 0,
      max: 100,
      read: (state) => state.fuel_level,
    },
    [FEATURES.RANGE]: {
      name: 'Range',
      when: 'all',
      category: C.ELECTRICAL_VEHICLE_BATTERY,
      type: T.ELECTRICAL_VEHICLE_BATTERY.BATTERY_RANGE_ESTIMATE,
      unit: km.unit,
      min: 0,
      max: 2000,
      read: (state) => (state.range === null ? null : Math.round(km.convert(state.range))),
    },
    [FEATURES.SPEED]: {
      name: 'Speed',
      when: 'all',
      category: C.ELECTRICAL_VEHICLE_DRIVE,
      type: T.ELECTRICAL_VEHICLE_DRIVE.SPEED,
      unit: metricOr(config, U.KILOMETER_PER_HOUR, U.MILE_PER_HOUR),
      min: 0,
      max: 300,
      read: (state) => (state.speed === null ? null : Math.round(km.convert(state.speed))),
    },
    [FEATURES.TIRE_FL]: tire('Tire pressure front left', 'tire_fl'),
    [FEATURES.TIRE_FR]: tire('Tire pressure front right', 'tire_fr'),
    [FEATURES.TIRE_RL]: tire('Tire pressure rear left', 'tire_rl'),
    [FEATURES.TIRE_RR]: tire('Tire pressure rear right', 'tire_rr'),
    [FEATURES.LOCK]: {
      name: 'Door lock',
      when: 'subscribed',
      category: C.LOCK,
      type: T.LOCK.BINARY,
      min: 0,
      max: 1,
      read_only: false,
      has_feedback: true,
      read: (state) => binary(state.locked),
    },
    [FEATURES.ENGINE]: {
      name: 'Remote engine start',
      when: 'subscribed',
      category: C.SWITCH,
      type: T.SWITCH.BINARY,
      min: 0,
      max: 1,
      read_only: false,
      has_feedback: true,
      read: (state) => binary(state.engine_running),
    },
    [FEATURES.HAZARDS]: {
      name: 'Hazard lights',
      when: 'subscribed',
      category: C.SWITCH,
      type: T.SWITCH.BINARY,
      min: 0,
      max: 1,
      read_only: false,
      // Toyota never reports the hazard lights: the value is the last command.
      has_feedback: false,
      read: () => null,
    },
    [FEATURES.DOORS]: {
      name: 'Doors open',
      when: 'subscribed',
      category: C.ELECTRICAL_VEHICLE_STATE,
      type: T.ELECTRICAL_VEHICLE_STATE.DOOR_OPENED,
      min: 0,
      max: 1,
      read: (state) => binary(state.doors_open),
    },
    [FEATURES.WINDOWS]: {
      name: 'Windows open',
      when: 'subscribed',
      category: C.ELECTRICAL_VEHICLE_STATE,
      type: T.ELECTRICAL_VEHICLE_STATE.WINDOW_OPENED,
      min: 0,
      max: 1,
      read: (state) => binary(state.windows_open),
    },
    // Opening sensors follow the Gladys convention: 1 = closed, 0 = open.
    [FEATURES.TRUNK]: {
      name: 'Trunk',
      when: 'subscribed',
      category: C.OPENING_SENSOR,
      type: T.SENSOR.BINARY,
      min: 0,
      max: 1,
      read: (state) => (state.trunk_open === null ? null : state.trunk_open ? 0 : 1),
    },
    [FEATURES.HOOD]: {
      name: 'Hood',
      when: 'subscribed',
      category: C.OPENING_SENSOR,
      type: T.SENSOR.BINARY,
      min: 0,
      max: 1,
      read: (state) => (state.hood_open === null ? null : state.hood_open ? 0 : 1),
    },
    [FEATURES.BATTERY_LEVEL]: {
      name: 'Battery level',
      when: 'electric',
      category: C.ELECTRICAL_VEHICLE_BATTERY,
      type: T.ELECTRICAL_VEHICLE_BATTERY.BATTERY_LEVEL,
      unit: U.PERCENT,
      min: 0,
      max: 100,
      read: (state) => state.battery_level,
    },
    [FEATURES.EV_RANGE]: {
      name: 'Electric range',
      when: 'electric',
      category: C.ELECTRICAL_VEHICLE_BATTERY,
      type: T.ELECTRICAL_VEHICLE_BATTERY.BATTERY_RANGE_ESTIMATE,
      unit: km.unit,
      min: 0,
      max: 1000,
      read: (state) => (state.ev_range === null ? null : Math.round(km.convert(state.ev_range))),
    },
    [FEATURES.CHARGING]: {
      name: 'Charging',
      when: 'electric',
      category: C.ELECTRICAL_VEHICLE_CHARGE,
      type: T.ELECTRICAL_VEHICLE_CHARGE.CHARGE_ON,
      min: 0,
      max: 1,
      read: (state) => binary(state.charging),
    },
    [FEATURES.CHARGE_TIME]: {
      name: 'Remaining charge time',
      when: 'electric',
      category: C.DURATION,
      type: T.DURATION.INTEGER,
      unit: U.MINUTES,
      min: 0,
      max: 1440,
      read: (state) => state.charge_time,
    },
  };
}

function appliesTo(feature, vehicle) {
  if (feature.when === 'subscribed') {
    return vehicle.subscribed;
  }
  if (feature.when === 'electric') {
    return vehicle.electric;
  }
  return true;
}

export function vehicleIds(gladys, vin) {
  return gladys.externalIds(DEVICE_TYPE, vin);
}

/** The feature keys a vehicle gets. */
export function featureKeys(vehicle, config) {
  const catalog = featureCatalog(config);
  return Object.keys(catalog).filter((key) => appliesTo(catalog[key], vehicle));
}

/** The discovery payload of one vehicle. */
export function buildVehicleDevice(gladys, vehicle, config) {
  const ids = vehicleIds(gladys, vehicle.vin);
  const catalog = featureCatalog(config);
  return {
    name: vehicle.name,
    external_id: ids.device,
    // Gladys polls at most once a minute; the poller of src/vehicles.js
    // applies the slower refresh interval of the configuration.
    should_poll: true,
    poll_frequency: DEVICE_POLL_FREQUENCIES.EVERY_MINUTES,
    params: [
      { name: 'vin', value: vehicle.vin },
      { name: 'model', value: vehicle.model ?? '' },
      { name: 'generation', value: String(vehicle.generation ?? '') },
    ],
    features: featureKeys(vehicle, config).map((key) => {
      const { name, category, type, unit, min, max } = catalog[key];
      return {
        name,
        external_id: ids.feature(key),
        category,
        type,
        ...(unit ? { unit } : {}),
        min,
        max,
        read_only: catalog[key].read_only ?? true,
        has_feedback: catalog[key].has_feedback ?? false,
        keep_history: true,
      };
    }),
  };
}

/** The `publishStates` entries of a vehicle state (known values only). */
export function buildVehicleStates(gladys, vehicle, state, config) {
  const ids = vehicleIds(gladys, vehicle.vin);
  const catalog = featureCatalog(config);
  return featureKeys(vehicle, config)
    .map((key) => ({ key, value: catalog[key].read(state) }))
    .filter(({ value }) => value !== null && value !== undefined && Number.isFinite(Number(value)))
    .map(({ key, value }) => ({
      device_feature_external_id: ids.feature(key),
      state: Number(value),
    }));
}

/** Convert a canonical distance (km) to the unit system, for texts and outputs. */
export function displayDistance(km, config) {
  if (km === null || km === undefined) {
    return null;
  }
  return Math.round(distance(config).convert(km));
}

export function distanceUnitLabel(config) {
  return metricOr(config, 'km', 'mi');
}
