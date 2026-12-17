// For a forgotten password: node scripts/reset-admin-password.mjs <email> <new password>
// Signs that admin out of every device.
import 'dotenv/config';
import argon2 from 'argon2';
import pg from 'pg';

const [, , email, password] = process.argv;
if (!email || !password || password.length < 8) {
  console.error('Usage: npm run admin:password -- <email> <new password (8+ characters)>');
  process.exit(1);
}

const client = new pg.Client({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT ?? 5432),
  user: process.env.DB_USERNAME,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
});
await client.connect();
try {
  const { rows } = await client.query(
    'UPDATE users SET password = $2 WHERE email = $1 RETURNING id',
    [email.trim().toLowerCase(), await argon2.hash(password)],
  );
  if (!rows.length) {
    console.error('No admin with this email.');
    process.exitCode = 1;
  } else {
    await client.query('DELETE FROM sessions WHERE "userId" = $1', [rows[0].id]);
    console.log('Password changed.');
  }
} finally {
  await client.end();
}
