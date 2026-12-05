import 'dotenv/config';
import { bootstrapInitialAdmin } from '../auth/bootstrap-admin';
import { readServerConfig } from '../config';
import { createDatabasePool } from '../db/pool';

async function main(): Promise<void> {
  const config = readServerConfig(process.env);
  const username = process.env.CRM_ADMIN_USERNAME;
  const fullName = process.env.CRM_ADMIN_FULL_NAME;
  const password = process.env.CRM_ADMIN_PASSWORD;
  const email = process.env.CRM_ADMIN_EMAIL;

  if (!username || !fullName || !password) {
    throw new Error(
      'Set CRM_ADMIN_USERNAME, CRM_ADMIN_FULL_NAME and CRM_ADMIN_PASSWORD in the local environment'
    );
  }

  const pool = createDatabasePool(config.databaseUrl);
  try {
    const user = await bootstrapInitialAdmin(pool, {
      username,
      fullName,
      email,
      password,
    });
    console.info(`Created initial CRM-PB administrator "${user.username}" (id: ${user.id})`);
  } finally {
    await pool.end();
  }
}

main().catch((error: unknown) => {
  const message =
    error instanceof Error ? error.message : 'Unknown administrator bootstrap error';
  console.error(message);
  process.exitCode = 1;
});
