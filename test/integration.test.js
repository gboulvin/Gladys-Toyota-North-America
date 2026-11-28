import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { ToyotaIntegration, TRIGGERS } from '../src/integration.js';
import { registerHandlers } from '../src/handlers.js';
import { FEATURES } from '../src/vehicle.js';
import {
  CODE,
  EV_VIN,
  VIN,
  createFakeToyota,
  remoteStatus,
  telemetry,
} from './helpers/fakeToyota.js';

const CONFIG = { username: 'jane@example.com', password: 'secret' };

/** A Gladys + Toyota pair, signed in, with the handlers registered. */
async function setup({ config = CONFIG, vehicles, signIn = true } = {}) {
  const server = createFakeToyota({ vehicles });
  const saved = [];
  const gladys = createFakeGladys({ config });
  const toyota = new ToyotaIntegration(gladys, {
    fetch: server.fetch,
    followUpMs: 0,
    loadSession: async () => saved.at(-1) ?? null,
    saveSession: async (session) => saved.push(session),
  });
  registerHandlers(gladys, toyota);
  await gladys.connect();
  if (signIn) {
    await gladys.fake.action('send_code', {});
    await gladys.fake.action('verify_code', { code: CODE });
  }
  const ids = gladys.externalIds('vehicle', VIN);
  return { server, gladys, toyota, saved, ids };
}

test('without a session, the integration says it is not signed in', async () => {
  const { gladys } = await setup({ signIn: false });
  assert.equal(gladys.fake.connectionStatus.connected, false);
  assert.deepEqual(gladys.fake.discoveredDevices, []);
});

test('the two sign-in actions answer in the user language and publish the vehicles', async () => {
  const { gladys, saved } = await setup({ signIn: false });
  const step1 = await gladys.fake.action('send_code', {});
  assert.equal(step1.success, true);
  assert.match(step1.data.message.en, /verification code/);
  assert.ok(
    step1.data.message.fr && step1.data.message.de && step1.data.message.es,
    'four languages',
  );

  const step2 = await gladys.fake.action('verify_code', { code: CODE });
  assert.match(step2.data.message.en, /1 vehicle/);
  assert.equal(gladys.fake.connectionStatus.connected, true);
  assert.equal(gladys.fake.discoveredDevices.length, 1);
  assert.equal(gladys.fake.discoveredDevices[0].name, 'Family RAV4');
  assert.equal(saved.at(-1).refresh_token, 'refresh-1', 'the session is persisted');
});

test('step 1 without credentials asks to fill them in', async () => {
  const { gladys } = await setup({ config: {}, signIn: false });
  const answer = await gladys.fake.action('send_code', {});
  assert.match(answer.data.message.en, /email and password/);
});

test('a wrong code is reported, not thrown', async () => {
  const { gladys } = await setup({ signIn: false });
  await gladys.fake.action('send_code', {});
  const answer = await gladys.fake.action('verify_code', { code: '999999' });
  assert.equal(answer.success, true);
  assert.match(answer.data.message.en, /refused/);
});

test('a restart reuses the saved session', async () => {
  const { toyota } = await setup();
  const gladys = createFakeGladys({ config: CONFIG });
  const restarted = new ToyotaIntegration(gladys, {
    fetch: toyota.fetch,
    loadSession: async () => toyota.auth.session,
    saveSession: async () => {},
  });
  await restarted.start(CONFIG);
  assert.equal(restarted.vehicles.size, 1);
  assert.ok(gladys.fake.connectionStatus.connected);
});

test('the vehicle device is accepted by Gladys, with the subscription features', async () => {
  const { gladys, ids } = await setup();
  const [device] = gladys.fake.discoveredDevices;
  assert.equal(device.external_id, ids.device);
  const keys = device.features.map((f) => f.external_id.slice(ids.device.length + 1));
  for (const key of [FEATURES.LOCK, FEATURES.ENGINE, FEATURES.HAZARDS, FEATURES.ODOMETER]) {
    assert.ok(keys.includes(key), `missing feature ${key}`);
  }
  assert.ok(!keys.includes(FEATURES.BATTERY_LEVEL), 'no battery on a gas vehicle');
  for (const feature of device.features) {
    for (const column of ['name', 'min', 'max', 'read_only', 'has_feedback']) {
      assert.notEqual(feature[column], undefined, `${feature.external_id}.${column}`);
    }
    assert.ok(feature.min <= feature.max);
  }
  assert.equal(device.features.find((f) => f.external_id === ids.feature('odometer')).unit, 'mile');
});

test('a vehicle without Remote Connect only gets the telemetry features', async () => {
  const { gladys, ids } = await setup({
    vehicles: [{ vin: VIN, generation: '17CYPLUS', remoteSubscriptionStatus: 'EXPIRED' }],
  });
  const keys = gladys.fake.discoveredDevices[0].features.map((f) => f.external_id);
  assert.ok(!keys.includes(ids.feature(FEATURES.LOCK)));
  assert.ok(keys.includes(ids.feature(FEATURES.FUEL_LEVEL)));
});

test('vehicles of an unsupported generation are skipped', async () => {
  const { gladys } = await setup({ vehicles: [{ vin: VIN, generation: 'PRE17CY' }] });
  assert.deepEqual(gladys.fake.discoveredDevices, []);
});

test('a poll publishes the states in the unit system of the configuration', async () => {
  const { gladys, ids } = await setup();
  const [device] = gladys.fake.discoveredDevices;
  assert.deepEqual(await gladys.fake.poll(device), { success: true });
  assert.equal(gladys.fake.lastState(ids.feature('odometer')), 10000);
  assert.equal(gladys.fake.lastState(ids.feature('fuel-level')), 50);
  assert.equal(gladys.fake.lastState(ids.feature('range')), 200);
  assert.equal(gladys.fake.lastState(ids.feature('tire-front-left')), 35);
  assert.equal(gladys.fake.lastState(ids.feature('lock')), 1);
  assert.equal(gladys.fake.lastState(ids.feature('doors-open')), 0);
  assert.equal(gladys.fake.lastState(ids.feature('trunk')), 1, 'opening sensor: 1 = closed');
  assert.equal(gladys.fake.lastState(ids.feature('remote-engine')), 0);
});

test('metric units: km and kPa', async () => {
  const { gladys, ids } = await setup({ config: { ...CONFIG, unit_system: 'metric' } });
  const [device] = gladys.fake.discoveredDevices;
  assert.equal(device.features.find((f) => f.external_id === ids.feature('odometer')).unit, 'km');
  await gladys.fake.poll(device);
  assert.equal(gladys.fake.lastState(ids.feature('odometer')), 16093);
  assert.equal(gladys.fake.lastState(ids.feature('tire-front-left')), 241.3);
});

test('polls follow the refresh interval of the configuration', async () => {
  const { gladys, server } = await setup();
  const [device] = gladys.fake.discoveredDevices;
  await gladys.fake.poll(device);
  const reads = server.requests.length;
  await gladys.fake.poll(device);
  assert.equal(server.requests.length, reads, 'the second poll within 10 minutes is skipped');
});

test('a lock change fires lock_changed with the new state', async () => {
  const { gladys, server, toyota, ids } = await setup();
  const [device] = gladys.fake.discoveredDevices;
  await gladys.fake.poll(device);
  assert.equal(gladys.fake.sceneEvents.length, 0, 'the first read is the baseline');

  server.remote[VIN] = remoteStatus({ locked: false });
  toyota.lastReads.clear();
  await gladys.fake.poll(device);
  assert.deepEqual(gladys.fake.sceneEvents, [
    {
      key: TRIGGERS.LOCK_CHANGED,
      data: { device: ids.device, state: 'unlocked', vehicle: 'Family RAV4' },
    },
  ]);
});

test('the fuel level going under the threshold fires low_fuel once', async () => {
  const { gladys, server, toyota } = await setup();
  const [device] = gladys.fake.discoveredDevices;
  await gladys.fake.poll(device);
  server.telemetry[VIN] = telemetry({ fuelLevel: 10, distanceToEmpty: { value: 40, unit: 'mi' } });
  toyota.lastReads.clear();
  await gladys.fake.poll(device);
  toyota.lastReads.clear();
  await gladys.fake.poll(device);
  const events = gladys.fake.sceneEvents.filter((e) => e.key === TRIGGERS.LOW_FUEL);
  assert.equal(events.length, 1);
  assert.equal(events[0].data.fuel_level, 10);
  assert.equal(events[0].data.range, 40);
});

test('the lock feature sends the command and publishes the new state without an event', async () => {
  const { gladys, server, ids } = await setup();
  const [device] = gladys.fake.discoveredDevices;
  await gladys.fake.poll(device);
  const lock = device.features.find((f) => f.external_id === ids.feature('lock'));

  assert.deepEqual(await gladys.fake.setValue(device, lock, 0), { success: true });
  assert.deepEqual(server.commands.at(-1), {
    vin: VIN,
    path: 'v1/global/remote/command',
    body: { command: 'door-unlock' },
  });
  assert.equal(gladys.fake.lastState(ids.feature('lock')), 0);
  assert.equal(gladys.fake.sceneEvents.length, 0, 'no event for our own command (no loop)');
});

test('hazard lights and remote start reach the vehicle', async () => {
  const { gladys, server, ids } = await setup();
  const [device] = gladys.fake.discoveredDevices;
  const feature = (key) => device.features.find((f) => f.external_id === ids.feature(key));
  await gladys.fake.setValue(device, feature('hazard-lights'), 1);
  await gladys.fake.setValue(device, feature('remote-engine'), 1);
  assert.deepEqual(
    server.commands.map((c) => c.body.command),
    ['hazard-on', 'engine-start'],
  );
  assert.equal(gladys.fake.lastState(ids.feature('hazard-lights')), 1);
  const readOnly = await gladys.fake.setValue(device, feature('odometer'), 1);
  assert.equal(readOnly.success, false);
});

test('the legacy generation sends code/value commands', async () => {
  const { gladys, server, ids } = await setup({
    vehicles: [{ vin: VIN, generation: '17CY', remoteSubscriptionStatus: 'ACTIVE' }],
  });
  const [device] = gladys.fake.discoveredDevices;
  const lock = device.features.find((f) => f.external_id === ids.feature('lock'));
  await gladys.fake.setValue(device, lock, 1);
  assert.equal(server.commands.at(-1).path, 'v1/legacy/remote/command');
  assert.deepEqual(server.commands.at(-1).body.command, { code: 'DL', value: 1 });
});

test('an electric vehicle publishes its battery and fires charging_changed', async () => {
  const { gladys, server, toyota } = await setup({
    vehicles: [
      { vin: EV_VIN, generation: '24MM', remoteSubscriptionStatus: 'ACTIVE', evVehicle: true },
    ],
  });
  const ids = gladys.externalIds('vehicle', EV_VIN);
  const [device] = gladys.fake.discoveredDevices;
  await gladys.fake.poll(device);
  assert.equal(gladys.fake.lastState(ids.feature('battery-level')), 80);
  assert.equal(gladys.fake.lastState(ids.feature('charging')), 0);

  server.electric[EV_VIN].vehicleInfo.chargeInfo.connectorStatus = 2;
  toyota.lastReads.clear();
  await gladys.fake.poll(device);
  const [event] = gladys.fake.sceneEvents;
  assert.equal(event.key, TRIGGERS.CHARGING_CHANGED);
  assert.equal(event.data.state, 'started');
  assert.equal(event.data.battery_level, 80);
});

test('Toyota being down marks nothing as signed out', async () => {
  const { gladys, server } = await setup();
  server.failApi = true;
  const [device] = gladys.fake.discoveredDevices;
  assert.deepEqual(await gladys.fake.poll(device), { success: true });
  assert.equal(gladys.fake.connectionStatus.connected, true);
});

test('an expired session is reported in the Configuration screen', async () => {
  const { gladys, server, toyota } = await setup();
  toyota.auth.session.expires_at = 0;
  server.rejectTokenRefresh = true;
  await gladys.fake.poll(gladys.fake.discoveredDevices[0]);
  assert.equal(gladys.fake.connectionStatus.connected, false);
  assert.match(gladys.fake.connectionStatus.message.en, /expired/);
});

test('refresh and sign out', async () => {
  const { gladys, saved } = await setup();
  const refreshed = await gladys.fake.action('refresh', {});
  assert.match(refreshed.data.message.en, /1 vehicle/);
  const out = await gladys.fake.action('sign_out', {});
  assert.match(out.data.message.en, /Signed out/);
  assert.equal(saved.at(-1), null, 'the saved session is deleted');
  assert.deepEqual(gladys.fake.discoveredDevices, []);
  assert.equal(gladys.fake.connectionStatus.connected, false);
});
