import { config } from 'dotenv';
import { join } from 'path';
import { DataSource } from 'typeorm';

config({ path: join(__dirname, '..', '.env'), quiet: true });

/** The suite wipes this database on every run, so it can never be the real one. */
export const E2E_DB_NAME = process.env.E2E_DB_NAME ?? 'mazaya_e2e';

if (!/e2e|test/i.test(E2E_DB_NAME)) {
  throw new Error(
    `Refusing to run: E2E_DB_NAME "${E2E_DB_NAME}" must contain "e2e" or "test"`,
  );
}

/** Runs `work` on a bare connection (no entities, no schema sync). */
export async function withDatabase(
  database: string,
  work: (db: DataSource) => Promise<void>,
): Promise<void> {
  const db = new DataSource({
    type: 'postgres',
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT ?? 5432),
    username: process.env.DB_USERNAME,
    password: process.env.DB_PASSWORD,
    database,
  });
  await db.initialize();
  try {
    await work(db);
  } finally {
    await db.destroy();
  }
}
