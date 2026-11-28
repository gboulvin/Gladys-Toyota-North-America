import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { validateWidgetContent } from '@gladysassistant/integration-sdk';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { ToyotaIntegration, VEHICLE_WIDGET } from '../src/integration.js';
import { registerHandlers } from '../src/handlers.js';
import { buildVehicleContent } from '../src/widgets.js';
import { CODE, EV_VIN, VIN, createFakeToyota } from './helpers/fakeToyota.js';

const manifest = JSON.parse(
  await readFile(new URL('../gladys-assistant-integration.json', import.meta.url), 'utf8'),
);
const declared = (list, key) =>
  manifest[list].find((entry) => entry.key === key)[
    list === 'scene_actions' ? 'outputs' : 'variables'
  ];

async function setup(vehicles) {
  const server = createFakeToyota({ vehicles });
  const gladys = createFakeGladys({ config: { username: 'jane@example.com', password: 'secret' } });
  const toyota = new ToyotaIntegration(gladys, {
    fetch: server.fetch,
    followUpMs: 0,
    loadSession: async () => null,
    saveSession: async () => {},
  });
  registerHandlers(gladys, toyota);
  await gladys.connect();
  await gladys.fake.action('send_code', {});
  await gladys.fake.action('verify_code', { code: CODE });
  for (const device of gladys.fake.discoveredDevices) {
    await gladys.fake.poll(device);
  }
  return { server, gladys, toyota, device: gladys.externalIds('vehicle', VIN).device };
}

test('remote_command sends the command and returns the declared output', async () => {
  const { gladys, server, device } = await setup();
  const ack = await gladys.fake.sceneAction('remote_command', { device, command: 'lock' });
  assert.deepEqual(ack, { success: true, data: { outputs: { success: true } } });
  assert.equal(server.commands.at(-1).body.command, 'door-lock');

  const refresh = await gladys.fake.sceneAction('remote_command', { device, command: 'refresh' });
  assert.equal(refresh.data.outputs.success, true);
  assert.ok(server.requests.some((r) => r.url.endsWith('remote/refresh-status')));
});

test('remote_command on a vehicle without Remote Connect is an output, not a failure', async () => {
  const { gladys, server, device } = await setup([
    { vin: VIN, generation: '21MM', remoteSubscriptionStatus: 'INACTIVE' },
  ]);
  const ack = await gladys.fake.sceneAction('remote_command', { device, command: 'unlock' });
  assert.deepEqual(ack.data.outputs, { success: false });
  assert.equal(server.commands.length, 0);
});

test('remote_command on an unknown vehicle fails the action', async () => {
  const { gladys } = await setup();
  const ack = await gladys.fake.sceneAction('remote_command', {
    device: 'ext:test-integration:vehicle:NOPE',
    command: 'lock',
  });
  assert.equal(ack.success, false);
});

test('get_status only returns declared outputs, in the configured units', async () => {
  const { gladys, device } = await setup();
  const ack = await gladys.fake.sceneAction('get_status', { device, refresh: true });
  const outputs = ack.data.outputs;
  const keys = declared('scene_actions', 'get_status').map((o) => o.key);
  for (const [key, value] of Object.entries(outputs)) {
    assert.ok(keys.includes(key), `output ${key} is not declared`);
    assert.ok(value === null || typeof value !== 'object', `${key} must be a scalar`);
  }
  assert.equal(outputs.vehicle, 'Family RAV4');
  assert.equal(outputs.locked, true);
  assert.equal(outputs.fuel_level, 50);
  assert.equal(outputs.odometer, 10000, 'miles, as configured');
  assert.equal(outputs.latitude, 40.75);
});

test('scene event data only carries declared keys', async () => {
  const { gladys, server, toyota } = await setup();
  server.remote[VIN].vehicleStatus[0].sections[0].values[1].value = 'Unlocked';
  server.engine[VIN] = { status: '1' };
  server.telemetry[VIN].fuelLevel = 5;
  toyota.lastReads.clear();
  await gladys.fake.poll(gladys.fake.discoveredDevices[0]);
  assert.equal(gladys.fake.sceneEvents.length, 3);
  for (const { key, data } of gladys.fake.sceneEvents) {
    const trigger = manifest.scene_triggers.find((entry) => entry.key === key);
    const keys = [...trigger.fields, ...trigger.variables].map((entry) => entry.key);
    for (const [name, value] of Object.entries(data)) {
      assert.ok(keys.includes(name), `${key}: data.${name} is not declared`);
      assert.ok(value === null || typeof value !== 'object');
    }
    const states = trigger.fields.find((field) => field.key === 'state')?.options;
    if (states) {
      assert.ok(
        states.some((option) => option.value === data.state),
        `${key}: ${data.state}`,
      );
    }
  }
});

test('the widget content is rendered exactly as sent, for every kind of vehicle', async () => {
  const { toyota } = await setup([
    { vin: VIN, generation: '21MM', remoteSubscriptionStatus: 'ACTIVE', nickName: 'RAV4' },
    { vin: EV_VIN, generation: '24MM', remoteSubscriptionStatus: 'ACTIVE', evVehicle: true },
    { vin: 'JTMNOSUB000000003', generation: '17CYPLUS' },
  ]);
  for (const entry of toyota.vehicles.values()) {
    for (const language of ['en', 'fr', 'de', 'es']) {
      assert.deepEqual(validateWidgetContent(buildVehicleContent(toyota, entry, language)), []);
    }
  }
});

test('the widget tiles are bound to published features', async () => {
  const { gladys, device } = await setup();
  const featureIds = new Set(gladys.fake.discoveredDevices[0].features.map((f) => f.external_id));
  const ack = await gladys.fake.widgetGet(VEHICLE_WIDGET, { settings: { device } });
  const tiles = ack.data.content.components.filter((c) => c.device_feature);
  assert.ok(tiles.length >= 3);
  for (const tile of tiles) {
    assert.ok(featureIds.has(tile.device_feature), tile.device_feature);
  }
  const buttons = ack.data.content.components.filter((c) => c.type === 'button');
  assert.ok(
    buttons.some((b) => b.link?.url.startsWith('https://')),
    'a map link',
  );
});

test('the widget buttons send their command to the vehicle of the settings', async () => {
  const { gladys, server, device } = await setup();
  const ack = await gladys.fake.widgetGet(VEHICLE_WIDGET, { settings: { device } });
  const actions = ack.data.content.components.filter((c) => c.action).map((c) => c.action.key);
  assert.deepEqual(actions, ['unlock', 'engine_start'], 'locked and stopped');
  for (const actionKey of actions) {
    const result = await gladys.fake.widgetAction(
      VEHICLE_WIDGET,
      actionKey,
      {},
      { settings: { device } },
    );
    assert.equal(result.success, true, actionKey);
    assert.ok(result.data.message.en.length <= 200);
  }
  assert.deepEqual(
    server.commands.map((c) => c.body.command),
    ['door-unlock', 'engine-start'],
  );
  const unknown = await gladys.fake.widgetAction(
    VEHICLE_WIDGET,
    'boom',
    {},
    { settings: { device } },
  );
  assert.equal(unknown.success, false);
});

test('a widget without a vehicle asks to pick one', async () => {
  const { gladys } = await setup();
  const ack = await gladys.fake.widgetGet(VEHICLE_WIDGET, { settings: {} });
  assert.deepEqual(validateWidgetContent(ack.data.content), []);
  assert.equal(ack.data.content.components[0].type, 'text');
});

test('a new vehicle state nudges the widget', async () => {
  const { gladys } = await setup();
  assert.ok(gladys.fake.widgetRefreshes.includes(VEHICLE_WIDGET));
});
