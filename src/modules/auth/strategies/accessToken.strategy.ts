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
export class AccessTokenStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor(config: ConfigService) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: config.getOrThrow<AuthConfig>(AUTH_CONFIG).accessSecret,
    });
  }

  /** Whatever is returned here becomes `request.user`. */
  validate({ sub, sid }: JwtPayload): AuthUser {
    return { sub, sid };
  }
}
