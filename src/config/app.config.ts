import { registerAs } from '@nestjs/config';

export interface AppConfig {
  env: string;
  isProduction: boolean;
  port: number;
  /** `true` reflects any origin (development default). */
  corsOrigins: string[] | true;
  /** Shared with the storefront server so it can report each visitor's IP ('' = off). */
  ssrSecret: string;
  uploads: {
    dir: string;
    baseUrl: string;
    maxSizeBytes: number;
  };
  admin: {
    email?: string;
    password?: string;
    name: string;
  };
}

const parseOrigins = (raw?: string): string[] | true => {
  const list = (raw ?? '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  return list.length ? list : true;
};

export const APP_CONFIG = 'app';

/** Days and "today" follow the branch, whatever the server's clock says. */
export const STORE_TIME_ZONE = 'Asia/Riyadh';

export default registerAs(APP_CONFIG, (): AppConfig => {
  const env = process.env.NODE_ENV ?? 'development';
  const port = Number(process.env.PORT ?? 3008);

  return {
    env,
    isProduction: env === 'production',
    port,
    corsOrigins: parseOrigins(process.env.CORS_ORIGINS),
    ssrSecret: process.env.SSR_SECRET?.trim() ?? '',
    uploads: {
      dir: 'uploads',
      baseUrl: (
        process.env.UPLOAD_BASE_URL?.trim() ||
        `http://localhost:${port}/uploads`
      ).replace(/\/$/, ''),
      maxSizeBytes: Number(process.env.UPLOAD_MAX_SIZE_MB ?? 5) * 1024 * 1024,
    },
    admin: {
      email: process.env.ADMIN_EMAIL?.trim().toLowerCase() || undefined,
      password: process.env.ADMIN_PASSWORD || undefined,
      name: process.env.ADMIN_NAME?.trim() || 'مدير المتجر',
    },
  };
});
