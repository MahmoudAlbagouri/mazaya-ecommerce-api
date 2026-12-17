import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac, timingSafeEqual } from 'crypto';
import { AUTH_CONFIG, AuthConfig } from '../../config/auth.config';

/**
 * Proof that someone placed an order: an HMAC of its id. Nothing is stored, so
 * a database leak reveals no tokens and a retried order gets the same one.
 */
@Injectable()
export class OrderLinkService {
  private readonly secret: string;

  constructor(config: ConfigService) {
    this.secret = config.getOrThrow<AuthConfig>(AUTH_CONFIG).orderLinkSecret;
  }

  sign(orderId: string): string {
    return this.digest(orderId).toString('base64url');
  }

  verify(orderId: string, token: string): boolean {
    const expected = this.digest(orderId);
    const received = Buffer.from(token, 'base64url');
    return (
      expected.length === received.length && timingSafeEqual(expected, received)
    );
  }

  private digest(orderId: string): Buffer {
    // The prefix keeps these MACs apart from anything else signed with the key.
    return createHmac('sha256', this.secret)
      .update(`order-link:${orderId}`)
      .digest();
  }
}
