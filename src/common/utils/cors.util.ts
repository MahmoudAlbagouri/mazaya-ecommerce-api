import type { AppConfig } from '../../config/app.config';

/** This machine, on any port. */
export const LOOPBACK_ORIGIN =
  /^https?:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::\d{1,5})?$/;

/**
 * Which websites may call the API from a browser. Production: exactly the
 * CORS_ORIGINS list. Development also accepts this machine on any port, because
 * Nuxt silently moves to another port when its own is taken, and every call
 * from the browser would then be refused.
 */
export function allowedOrigins({
  corsOrigins,
  isProduction,
}: Pick<AppConfig, 'corsOrigins' | 'isProduction'>):
  true | (string | RegExp)[] {
  if (corsOrigins === true || isProduction) return corsOrigins;
  return [...corsOrigins, LOOPBACK_ORIGIN];
}
