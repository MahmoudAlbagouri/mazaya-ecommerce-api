import { E2E_DB_NAME } from './e2e-database';

// Runs before AppModule is imported; process.env wins over the .env file.
Object.assign(process.env, {
  NODE_ENV: 'test',
  DB_NAME: E2E_DB_NAME,
  DB_SYNCHRONIZE: 'true',
  SSR_SECRET: 'e2e-storefront-secret',
  ORDER_LINK_SECRET: 'e2e-order-link-secret',
  ADMIN_EMAIL: 'admin@e2e.test',
  ADMIN_PASSWORD: 'e2e-admin-password',
});
