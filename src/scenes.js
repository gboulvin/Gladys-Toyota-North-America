// -----------------------------------------------------------------------------
// Scene actions (manifest `scene_actions`, Gladys 5.1+).
//
//   - remote_command: lock / unlock, start / stop the engine, hazard lights,
//     or ask the vehicle to upload a fresh status;
//   - get_status: read the last known state of a vehicle, so the following
//     actions of the scene can use it ({{...}} variables) or gate on it.
//
// `fields` arrive RESOLVED by the core (the `device` field is the chosen
// device external_id). A vehicle without Remote Connect is an output
// (`success: false`), not a failure: a scene action is never a condition.
// The scene triggers are fired by src/integration.js (fireTriggers).
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { COMMAND_KEYS } from './integration.js';
import { displayDistance } from './vehicle.js';

const logger = createLogger({ name: 'scenes' });

export const REFRESH_COMMAND = 'refresh';

function vehicleOf(toyota, deviceExternalId) {
  const entry = toyota.findVehicle(deviceExternalId);
  if (!entry) {
    throw new Error(`Unknown vehicle ${deviceExternalId}: refresh the vehicle list`);
  }
  return entry;
}

// Unknown values are left out: the core turns a declared output it does not
// receive into an empty value.
const known = (outputs) =>
  Object.fromEntries(
    Object.entries(outputs).filter(([, value]) => value !== null && value !== undefined),
  );

export const SCENE_ACTIONS = {
  async remote_command(toyota, { fields }) {
    const entry = vehicleOf(toyota, fields.device);
    logger.info(`Scene action remote_command ${fields.command} <- …${entry.info.vin.slice(-4)}`);
    if (fields.command === REFRESH_COMMAND) {
      await toyota.refreshVehicle(entry, { wake: true });
      return { success: true };
    }
    if (!COMMAND_KEYS.includes(fields.command)) {
      throw new Error(`Unknown command "${fields.command}"`);
    }
    return { success: await toyota.runCommand(entry, fields.command) };
  },

  async get_status(toyota, { fields }) {
    const entry = vehicleOf(toyota, fields.device);
    if (fields.refresh === true) {
      await toyota.refreshVehicle(entry, { wake: false });
    }
    const { state } = entry;
    const config = toyota.config;
    return known({
      vehicle: entry.info.name,
      locked: state.locked,
      engine_running: state.engine_running,
      doors_open: state.doors_open,
      windows_open: state.windows_open,
      fuel_level: state.fuel_level,
      battery_level: state.battery_level,
      charging: state.charging,
      range: displayDistance(state.range, config),
      odometer: displayDistance(state.odometer, config),
      latitude: state.latitude,
      longitude: state.longitude,
    });
  },
};
