// -----------------------------------------------------------------------------
// Entry point of the DasWetter integration for Gladys Assistant.
//
// SDK wiring only: the handlers are registered by src/app.js BEFORE
// connect(). Environment variables provided by the Gladys supervisor and read
// by the SDK: GLADYS_HOST_API_URL, GLADYS_INTEGRATION_TOKEN,
// GLADYS_INTEGRATION_SELECTOR. DATA_DIR (default /data, the only writable
// volume) holds the location and symbol cache.
// -----------------------------------------------------------------------------

import { GladysIntegration, logger } from '@gladysassistant/integration-sdk';
import { createApp } from './src/app.js';
import { createStore } from './src/store.js';

const gladys = new GladysIntegration();
const app = createApp(gladys, { store: createStore() });

// The SDK disconnects cleanly and exits with code 0 on SIGTERM/SIGINT.
gladys.handleShutdown((signal) => {
  logger.info(`Received ${signal} -> graceful shutdown`);
  app.stop();
});

logger.info('Starting the DasWetter integration...');
gladys.connect().catch((err) => {
  logger.error('Initial connection failed', err);
  process.exit(1);
});
