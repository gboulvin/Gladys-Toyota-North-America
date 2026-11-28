import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  applyElectricStatus,
  applyEngineStatus,
  applyRemoteStatus,
  applyTelemetry,
  emptyState,
  parseVehicleInfo,
  toKm,
  toKmh,
  toKpa,
} from '../src/toyota/parser.js';
import { remoteStatus, telemetry } from './helpers/fakeToyota.js';

test('parseVehicleInfo keeps the identity and the capabilities', () => {
  const info = parseVehicleInfo({
    vin: 'jtm123',
    generation: '17CYPLUS',
    remoteSubscriptionStatus: 'ACTIVE',
    evVehicle: true,
    modelName: 'Prius Prime',
    modelYear: '2024',
    region: 'CA',
  });
  assert.deepEqual(info, {
    vin: 'JTM123',
    generation: '17CYPLUS',
    region: 'CA',
    name: '2024 Prius Prime',
    model: '2024 Prius Prime',
    subscribed: true,
    electric: true,
    supported: true,
  });
  assert.equal(parseVehicleInfo({ vin: 'X', generation: 'PRE17CY' }).supported, false);
  assert.equal(parseVehicleInfo({ vin: 'X', nickName: ' Bob ' }).name, 'Bob');
  assert.equal(parseVehicleInfo({}), null);
});

test('units are converted to km, kPa and km/h', () => {
  assert.equal(toKm({ value: 100, unit: 'mi' }), 160.9);
  assert.equal(toKm({ value: 100, unit: 'km' }), 100);
  assert.equal(toKpa({ value: 35, unit: 'psi' }), 241.3);
  assert.equal(toKpa({ value: 2.4, unit: 'bar' }), 240);
  assert.equal(toKpa({ value: 240, unit: 'kpa' }), 240);
  assert.equal(toKmh({ value: 60, unit: 'mph' }), 96.6);
  assert.equal(toKm({ value: null, unit: 'mi' }), null);
});

test('telemetry gives the odometer, fuel, range, tires and position', () => {
  const state = applyTelemetry(emptyState(), telemetry());
  assert.equal(state.odometer, 16093.4);
  assert.equal(state.fuel_level, 50);
  assert.equal(state.range, 321.9);
  assert.equal(state.speed, 0);
  assert.equal(state.tire_fl, 241.3);
  assert.equal(state.tire_rr, 234.4);
  assert.equal(state.latitude, 40.7128);
  assert.equal(state.last_update, '2026-11-28T10:00:00.000Z');
});

test('telemetry windows (1 open, 2 closed) are read when no remote status says otherwise', () => {
  assert.equal(applyTelemetry(emptyState(), { driverWindow: 2, sunRoof: 1 }).windows_open, true);
  assert.equal(applyTelemetry(emptyState(), { driverWindow: 2 }).windows_open, false);
});

test('the remote status gives locks, doors, windows, trunk and hood', () => {
  const closed = applyRemoteStatus(emptyState(), remoteStatus());
  assert.equal(closed.locked, true);
  assert.equal(closed.doors_open, false);
  assert.equal(closed.windows_open, false);
  assert.equal(closed.trunk_open, false);
  assert.equal(closed.hood_open, false);
  assert.equal(closed.latitude, 40.75);

  const open = applyRemoteStatus(
    emptyState(),
    remoteStatus({ locked: false, doorOpen: true, windowOpen: true }),
  );
  assert.equal(open.locked, false);
  assert.equal(open.doors_open, true);
  assert.equal(open.windows_open, true);
});

test('one unlocked door makes the vehicle unlocked', () => {
  const status = remoteStatus();
  status.vehicleStatus[1].sections[0].values[1].value = 'Unlocked';
  assert.equal(applyRemoteStatus(emptyState(), status).locked, false);
});

test('unknown values and empty payloads change nothing', () => {
  const state = applyRemoteStatus(emptyState(), {
    vehicleStatus: [
      { category: 'Other', sections: [{ section: 'Hood', values: [{ value: '--' }] }] },
    ],
  });
  assert.equal(state.hood_open, null);
  assert.deepEqual(applyTelemetry(emptyState(), null), emptyState());
  assert.deepEqual(applyElectricStatus(emptyState(), {}), emptyState());
  assert.deepEqual(applyRemoteStatus(emptyState(), { latitude: 0, longitude: 0 }), emptyState());
});

test('the engine status and the electric status', () => {
  assert.equal(applyEngineStatus(emptyState(), { status: '1' }).engine_running, true);
  assert.equal(applyEngineStatus(emptyState(), { status: '0' }).engine_running, false);
  const ev = applyElectricStatus(emptyState(), {
    vehicleInfo: {
      chargeInfo: {
        chargeRemainingAmount: 42,
        evDistance: 20,
        evDistanceUnit: 'mi',
        connectorStatus: 2,
        remainingChargeTime: 95,
      },
    },
  });
  assert.equal(ev.battery_level, 42);
  assert.equal(ev.ev_range, 32.2);
  assert.equal(ev.charging, true);
  assert.equal(ev.charge_time, 95);
});
