import { registerAs } from '@nestjs/config';

export interface AuthConfig {
  accessSecret: string;
  refreshSecret: string;
  accessExpiresIn: string;
  /** How long a device stays signed in without being used. */
  sessionDays: number;
  /** Signs the private links customers use to follow their order. */
  orderLinkSecret: string;
}

export const AUTH_CONFIG = 'auth';

export default registerAs(AUTH_CONFIG, (): AuthConfig => ({
  // Presence is guaranteed by env validation; no insecure fallbacks.
  accessSecret: process.env.JWT_ACCESS_SECRET as string,
  refreshSecret: process.env.JWT_REFRESH_SECRET as string,
  accessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN ?? '1h',
  sessionDays: Number(process.env.SESSION_DAYS || 30),
  orderLinkSecret:
    process.env.ORDER_LINK_SECRET?.trim() ||
    (process.env.JWT_ACCESS_SECRET as string),
}));
