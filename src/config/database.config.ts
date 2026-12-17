import { registerAs } from '@nestjs/config';
import { TypeOrmModuleOptions } from '@nestjs/typeorm';

export const DATABASE_CONFIG = 'database';

export default registerAs(DATABASE_CONFIG, (): TypeOrmModuleOptions => {
  const isProduction = process.env.NODE_ENV === 'production';
  // Schema sync stays on by default to keep existing deployments working;
  // set DB_SYNCHRONIZE=false once migrations are in place.
  const synchronize = (process.env.DB_SYNCHRONIZE ?? 'true') === 'true';

  return {
    type: 'postgres',
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT ?? 5432),
    username: process.env.DB_USERNAME,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    autoLoadEntities: true,
    synchronize,
    logging: process.env.DB_LOGGING === 'true' ? ['query', 'error'] : ['error'],
    extra: {
      max: isProduction ? 20 : 10,
      // Fail a request instead of waiting forever when the pool is exhausted.
      connectionTimeoutMillis: 10_000,
    },
  };
});
