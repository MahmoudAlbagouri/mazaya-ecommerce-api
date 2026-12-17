import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_CONFIG, AppConfig } from '../../config/app.config';
import { SettingsService } from '../../modules/settings/settings.service';
import { UsersService } from '../../modules/users/users.service';

/** What an empty database needs before the store can open. */
@Injectable()
export class InitialDataSeed implements OnApplicationBootstrap {
  private readonly logger = new Logger(InitialDataSeed.name);

  constructor(
    private readonly settings: SettingsService,
    private readonly users: UsersService,
    private readonly config: ConfigService,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    await this.settings.ensureRow();
    await this.ensureAdmin();
  }

  /**
   * The first admin comes from ADMIN_EMAIL / ADMIN_PASSWORD. Only an empty
   * table is filled, so changing .env later never adds a second account.
   */
  private async ensureAdmin(): Promise<void> {
    const { email, password, name } =
      this.config.getOrThrow<AppConfig>(APP_CONFIG).admin;
    if (await this.users.count()) return;
    if (!email || !password) {
      this.logger.warn('No admin yet: set ADMIN_EMAIL and ADMIN_PASSWORD');
      return;
    }
    await this.users.create({ email, password, name });
    this.logger.log('Admin account created');
  }
}
