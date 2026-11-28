// -----------------------------------------------------------------------------
// Entry point of the Toyota North America integration for Gladys Assistant.
//
// Role of this file: wire the SDK to the integration (src/integration.js). It
// holds no Toyota logic, it only:
//   1. instantiates the SDK (connection, auth, reconnection: handled for you);
//   2. registers the event handlers BEFORE connect();
//   3. connects.
//
// Environment variables provided by the Gladys supervisor to the container:
// GLADYS_HOST_API_URL, GLADYS_INTEGRATION_TOKEN, GLADYS_INTEGRATION_SELECTOR.
// -----------------------------------------------------------------------------

import { GladysIntegration, logger } from '@gladysassistant/integration-sdk';
import { ToyotaIntegration } from './src/integration.js';
import { registerHandlers } from './src/handlers.js';

const gladys = new GladysIntegration();
const toyota = new ToyotaIntegration(gladys);

registerHandlers(gladys, toyota);

gladys.handleShutdown((signal) => {
  logger.info(`Received ${signal} -> graceful shutdown`);
  toyota.stop();
});

logger.info('Starting the Toyota North America integration...');
gladys.connect().catch((err) => {
  logger.error('Initial connection failed', err);
  process.exit(1);
});
