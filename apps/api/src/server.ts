import { loadConfig } from './config/env.js';
import { logger } from './config/logger.js';
import { createDatabaseClient } from './db/client.js';
import { buildApplication } from './app.js';

async function main(): Promise<void> {
  const config = loadConfig();
  logger.setLevel(config.logLevel);

  const db = await createDatabaseClient(config);
  const built = buildApplication(config, db);
  await built.redis.connect();
  built.commentaryService.startRecoverySweep();

  await new Promise<void>((resolve) => {
    built.server.listen(config.port, '0.0.0.0', () => {
      logger.info('Krikbuzz Live API & WebSocket Hub listening', {
        scope: 'server',
        port: config.port,
        env: config.nodeEnv,
        dbMode: db.mode,
        authMode: built.authService.mode,
        busMode: built.redis.busMode,
      });
      resolve();
    });
  });

  if (config.simulatorAutoStart) {
    try {
      await built.simulatorService.start('demo', config.simulatorBallIntervalMs);
    } catch (err) {
      logger.error('Failed to auto-start demo match simulator', { scope: 'server', error: err });
    }
  }

  let shuttingDown = false;
  const shutdown = async (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info('Graceful shutdown initiated', { scope: 'server', signal });
    try {
      await built.close();
      await db.close();
      process.exit(0);
    } catch (err) {
      logger.error('Error during shutdown', { scope: 'server', error: err });
      process.exit(1);
    }
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

main().catch((err) => {
  logger.error('Fatal startup error', { scope: 'server', error: err });
  process.exit(1);
});
