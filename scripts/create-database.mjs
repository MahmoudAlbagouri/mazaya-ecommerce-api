// Creates DB_NAME from .env when it does not exist. Tables come from the API's first boot.
import 'dotenv/config';
import pg from 'pg';

const { DB_HOST, DB_PORT, DB_USERNAME, DB_PASSWORD, DB_NAME } = process.env;
if (!DB_NAME) throw new Error('DB_NAME is not set in .env');

const client = new pg.Client({
  host: DB_HOST,
  port: Number(DB_PORT ?? 5432),
  user: DB_USERNAME,
  password: DB_PASSWORD,
  database: 'postgres',
});
await client.connect();
try {
  const found = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [DB_NAME]);
  if (found.rowCount) console.log(`Database "${DB_NAME}" already exists.`);
  else {
    await client.query(`CREATE DATABASE ${client.escapeIdentifier(DB_NAME)} ENCODING 'UTF8' TEMPLATE template0`);
    console.log(`Database "${DB_NAME}" created.`);
  }
} finally {
  await client.end();
}
