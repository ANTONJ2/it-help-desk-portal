import { createApp } from './app.js';
import { loadConfig } from './config/env.js';
import { loadServiceNowSettings } from './config/servicenow.js';
import { createPool } from './db/pool.js';
import { createServiceNowClient } from './servicenow/client.js';
import { createCommentApi } from './servicenow/commentApi.js';
import { createIncidentApi } from './servicenow/incidentApi.js';
import { createLogger } from './utils/logger.js';

const config = loadConfig();
const logger = createLogger(config.logLevel);
const db = createPool(config.databaseUrl, logger);
const { commentsPath, ...connection } = loadServiceNowSettings();
const serviceNow = createServiceNowClient({ ...connection, logger });
const app = createApp({
  config,
  db,
  logger,
  incidents: createIncidentApi(serviceNow),
  comments: createCommentApi(serviceNow, commentsPath),
});

const server = app.listen(config.port, (err) => {
  if (err) {
    logger.fatal({ err }, 'Could not start the server');
    process.exit(1);
  }
  logger.info(`IT Help Desk Portal is running at http://localhost:${config.port}`);
});

/** Finishes current requests, then closes database connections. */
function shutDown() {
  logger.info('Shutting down');
  server.close(async () => {
    await db.end();
    process.exit(0);
  });
}

process.on('SIGINT', shutDown);
process.on('SIGTERM', shutDown);
