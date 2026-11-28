// -----------------------------------------------------------------------------
// SDK handlers: every event Gladys sends, routed to the integration. Kept out
// of index.js so the tests register them on the SDK's fake Gladys.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { SCENE_ACTIONS } from './scenes.js';
import { WIDGETS } from './widgets.js';

const logger = createLogger({ name: 'handlers' });

// Manifest `actions` (buttons of the Configuration screen).
export const ACTIONS = {
  send_code: (toyota) => toyota.sendCode(),
  verify_code: (toyota, fields) => toyota.verifyCode(fields.code),
  refresh: (toyota) => toyota.refreshAll(),
  sign_out: (toyota) => toyota.signOut(),
};

/**
 * @param {import('@gladysassistant/integration-sdk').GladysIntegration} gladys
 * @param {import('./integration.js').ToyotaIntegration} toyota
 */
export function registerHandlers(gladys, toyota) {
  gladys.onScanRequest(async () => {
    if (toyota.auth.isLoggedIn()) {
      await toyota.loadVehicles().catch((err) => toyota.handleError(err, 'scan'));
    }
    await toyota.publishDevices();
  });

  gladys.onSetValue(async (device, feature, value) => {
    logger.info(`onSetValue <- ${feature.external_id} = ${value}`);
    await toyota.setValue(device, feature, value);
  });

  gladys.onPoll(async (device) => {
    if (!(await toyota.pollDevice(device))) {
      logger.debug(`onPoll skipped (not due) for ${device.external_id}`);
    }
  });

  for (const [key, handler] of Object.entries(ACTIONS)) {
    gladys.onAction(key, (fields = {}) => handler(toyota, fields));
  }

  for (const [key, handler] of Object.entries(SCENE_ACTIONS)) {
    gladys.onSceneAction(key, (fields) => handler(toyota, { fields }));
  }

  for (const [key, widget] of Object.entries(WIDGETS)) {
    gladys.onWidgetGet(key, (request) => widget.get(toyota, request));
    gladys.onWidgetAction(key, (actionKey, params, { settings } = {}) =>
      widget.action(toyota, { actionKey, params, settings }),
    );
  }

  gladys.onConfigUpdated(async (config) => {
    logger.info('onConfigUpdated -> new configuration received');
    const previous = toyota.config;
    toyota.setConfig(config);
    // The unit system changes the units of the features: re-publish them.
    if (previous.unit_system !== toyota.config.unit_system) {
      await toyota.publishDevices();
    }
    toyota.refreshWidget();
  });

  gladys.on('connected', async () => {
    try {
      await toyota.start(await gladys.getConfig());
      toyota.refreshWidget();
    } catch (err) {
      logger.error('Post-connection initialization failed', err);
    }
  });
}
