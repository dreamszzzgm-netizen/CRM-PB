import { createRequire } from 'node:module';
import type { Express } from 'express';

const require = createRequire(import.meta.url);
const express = require('express') as typeof import('express');

export interface AppDependencies {
  checkDatabase: () => Promise<void>;
}

/**
 * Creates the HTTP application without opening a network listener.
 * Dependencies are injected so route behavior can be tested without a real database.
 */
export function createApp({ checkDatabase }: AppDependencies): Express {
  const app = express();

  app.disable('x-powered-by');
  app.get('/api/health', async (_request, response) => {
    try {
      await checkDatabase();
      response.status(200).json({
        status: 'ok',
        database: 'ready',
      });
    } catch {
      response.status(503).json({
        status: 'error',
        database: 'unavailable',
      });
    }
  });

  return app;
}
