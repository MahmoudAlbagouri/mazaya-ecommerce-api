import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import {
  AuthUser,
  JwtPayload,
} from '../../../common/interfaces/jwt-payload.interface';
import { AUTH_CONFIG, AuthConfig } from '../../../config/auth.config';

@Injectable()
export class RefreshTokenStrategy extends PassportStrategy(
  Strategy,
  'jwt-refresh',
) {
  constructor(config: ConfigService) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      secretOrKey: config.getOrThrow<AuthConfig>(AUTH_CONFIG).refreshSecret,
    });
  }

  validate({ sub, sid }: JwtPayload): AuthUser {
    return { sub, sid };
  }
}
