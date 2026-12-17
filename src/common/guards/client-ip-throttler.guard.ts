import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import {
  InjectThrottlerOptions,
  InjectThrottlerStorage,
  ThrottlerGuard,
  type ThrottlerModuleOptions,
  type ThrottlerStorage,
} from '@nestjs/throttler';
import { timingSafeEqual } from 'crypto';
import { Request } from 'express';
import { APP_CONFIG, AppConfig } from '../../config/app.config';

export const SSR_SECRET_HEADER = 'x-storefront-secret';
export const SSR_CLIENT_IP_HEADER = 'x-storefront-client-ip';

/**
 * The storefront renders pages on its own server, so without help every
 * visitor of a server-rendered page shares that server's IP and one rate
 * limit. When the request carries the shared secret, the visitor's address
 * sent next to it is the one that is counted.
 */
export function resolveClientIp(
  req: Pick<Request, 'headers' | 'ip'>,
  secret: string,
): string {
  const ip = req.ip ?? 'unknown';
  if (!secret) return ip;

  const sent = req.headers[SSR_SECRET_HEADER];
  const client = req.headers[SSR_CLIENT_IP_HEADER];
  if (typeof sent !== 'string' || typeof client !== 'string') return ip;

  const expected = Buffer.from(secret);
  const received = Buffer.from(sent);
  const trusted =
    expected.length === received.length && timingSafeEqual(expected, received);
  return trusted && client.trim() ? client.trim().slice(0, 64) : ip;
}

@Injectable()
export class ClientIpThrottlerGuard extends ThrottlerGuard {
  private readonly ssrSecret: string;

  constructor(
    @InjectThrottlerOptions() options: ThrottlerModuleOptions,
    @InjectThrottlerStorage() storage: ThrottlerStorage,
    reflector: Reflector,
    config: ConfigService,
  ) {
    super(options, storage, reflector);
    this.ssrSecret = config.getOrThrow<AppConfig>(APP_CONFIG).ssrSecret;
  }

  protected override getTracker(req: Request): Promise<string> {
    return Promise.resolve(resolveClientIp(req, this.ssrSecret));
  }
}
