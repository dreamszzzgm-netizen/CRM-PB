import 'dotenv/config';
import { createApp } from './app';
import { AuthService } from './auth/auth-service';
import { readServerConfig } from './config';
import { assertDatabaseReady, createDatabasePool } from './db/pool';
import { IntakeService } from './services/intake-service';
import { PrivateFileStorage } from './services/file-storage';

const config = readServerConfig(process.env);
const pool = createDatabasePool(config.databaseUrl);
const authService = new AuthService(pool);
const fileStorage = new PrivateFileStorage(
  process.env.FILE_STORAGE_DIR?.trim() || './var/private-files'
);
const intakeService = new IntakeService(pool, fileStorage);

const app = createApp({
  checkDatabase: () => assertDatabaseReady(pool),
  authService,
  intakeService,
  sessionCookieSecure: process.env.NODE_ENV === 'production',
});

const server = app.listen(config.port, '0.0.0.0', () => {
  console.info(`CRM-PB API listening on port ${config.port}`);
});

let isShuttingDown = false;

const shutdown = (signal: NodeJS.Signals) => {
  if (isShuttingDown) return;
  isShuttingDown = true;

  console.info(`Received ${signal}; closing CRM-PB API`);
  server.close((error) => {
    void pool.end().finally(() => {
      if (error) {
        console.error('Failed to close HTTP server cleanly', error);
        process.exitCode = 1;
      }
    });
  });
};

server.on('error', (error) => {
  console.error('CRM-PB API failed to start', error);
  void pool.end().finally(() => {
    process.exitCode = 1;
  });
});

process.once('SIGINT', () => shutdown('SIGINT'));
process.once('SIGTERM', () => shutdown('SIGTERM'));
