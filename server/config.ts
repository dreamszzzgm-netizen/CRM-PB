export interface ServerConfig {
  port: number;
  databaseUrl: string;
}

export function readServerConfig(
  env: NodeJS.ProcessEnv
): ServerConfig {
  const rawPort = env.API_PORT?.trim() || '3001';
  const port = Number(rawPort);

  if (!Number.isInteger(port) || port < 1 || port > 65_535) {
    throw new Error('API_PORT must be an integer between 1 and 65535');
  }

  const databaseUrl = env.DATABASE_URL?.trim();
  if (!databaseUrl) {
    throw new Error('DATABASE_URL is required');
  }

  return {
    port,
    databaseUrl,
  };
}
