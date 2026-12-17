import {
  BadRequestException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import * as argon2 from 'argon2';
import { I18nService } from 'nestjs-i18n';
import { LessThan, Not, Repository } from 'typeorm';
import {
  AuthUser,
  JwtPayload,
} from '../../common/interfaces/jwt-payload.interface';
import { AUTH_CONFIG, AuthConfig } from '../../config/auth.config';
import { User } from '../users/entities/user.entity';
import { UsersService } from '../users/users.service';
import { ChangePasswordDto, SignInDto } from './dto/auth.dto';
import { Session } from './entities/session.entity';

export interface AuthResult {
  access_token: string;
  refresh_token: string;
  user: User;
}

@Injectable()
export class AuthService {
  private readonly config: AuthConfig;
  /** Checked when the email is unknown, so both failures take the same time. */
  private readonly decoyHash = argon2.hash('no such account');

  constructor(
    @InjectRepository(Session)
    private readonly sessions: Repository<Session>,
    private readonly users: UsersService,
    private readonly jwt: JwtService,
    private readonly i18n: I18nService,
    config: ConfigService,
  ) {
    this.config = config.getOrThrow<AuthConfig>(AUTH_CONFIG);
  }

  async signIn(dto: SignInDto): Promise<AuthResult> {
    const user = await this.users.findWithPassword({ email: dto.email });
    const matches = await argon2
      .verify(user?.password ?? (await this.decoyHash), dto.password)
      .catch(() => false);
    if (!user?.isActive || !matches) {
      throw new UnauthorizedException(this.i18n.t('user.INVALID_CREDENTIALS'));
    }

    await this.sessions.delete({ expiresAt: LessThan(new Date()) });
    const session = await this.sessions.save(
      this.sessions.create({ userId: user.id, expiresAt: this.expiry() }),
    );
    return this.issue(user, session.id);
  }

  /** New tokens for a device that is still signed in. */
  async refresh({ sub, sid }: JwtPayload): Promise<AuthResult> {
    const [user, session] = await Promise.all([
      this.users.findById(sub),
      this.sessions.findOneBy({ id: sid, userId: sub }),
    ]);
    if (!user?.isActive || !session || session.expiresAt < new Date()) {
      throw new UnauthorizedException(this.i18n.t('user.SESSION_EXPIRED'));
    }
    await this.sessions.update(sid, { expiresAt: this.expiry() });
    return this.issue(user, sid);
  }

  async signOut({ sid }: AuthUser): Promise<{ loggedOut: true }> {
    await this.sessions.delete({ id: sid });
    return { loggedOut: true };
  }

  async me({ sub }: AuthUser): Promise<User> {
    const user = await this.users.findById(sub);
    if (!user)
      throw new UnauthorizedException(this.i18n.t('user.SESSION_EXPIRED'));
    return user;
  }

  /** Every other device is signed out: the password may have leaked. */
  async changePassword(
    { sub, sid }: AuthUser,
    dto: ChangePasswordDto,
  ): Promise<{ changed: true }> {
    const user = await this.users.findWithPassword({ id: sub });
    const matches =
      !!user &&
      (await argon2
        .verify(user.password, dto.currentPassword)
        .catch(() => false));
    if (!matches) {
      throw new BadRequestException(
        this.i18n.t('user.CURRENT_PASSWORD_INVALID'),
      );
    }
    await this.users.setPassword(sub, dto.newPassword);
    await this.sessions.delete({ userId: sub, id: Not(sid) });
    return { changed: true };
  }

  private expiry(): Date {
    return new Date(Date.now() + this.config.sessionDays * 86_400_000);
  }

  private async issue(user: User, sid: string): Promise<AuthResult> {
    const payload: JwtPayload = { sub: user.id, sid };
    const sign = (secret: string, expiresIn: string) =>
      this.jwt.signAsync({ ...payload }, {
        secret,
        expiresIn,
      } as Parameters<JwtService['signAsync']>[1]);

    const [access_token, refresh_token] = await Promise.all([
      sign(this.config.accessSecret, this.config.accessExpiresIn),
      sign(this.config.refreshSecret, `${this.config.sessionDays}d`),
    ]);
    return { access_token, refresh_token, user };
  }
}
