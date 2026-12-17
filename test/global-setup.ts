import { E2E_DB_NAME, withDatabase } from './e2e-database';

/** Creates the e2e database when missing and empties it. */
export default async function globalSetup(): Promise<void> {
  await withDatabase('postgres', async (server) => {
    const found: unknown[] = await server.query(
      'SELECT 1 FROM pg_database WHERE datname = $1',
      [E2E_DB_NAME],
    );
    if (!found.length) await server.query(`CREATE DATABASE "${E2E_DB_NAME}"`);
  });

  await withDatabase(E2E_DB_NAME, async (database) => {
    await database.query('DROP SCHEMA public CASCADE');
    await database.query('CREATE SCHEMA public');
  });
}
