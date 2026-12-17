import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { UpdateSettingsDto } from './dto/update-settings.dto';
import { Settings, SETTINGS_ID } from './entities/settings.entity';

@Injectable()
export class SettingsService {
  constructor(
    @InjectRepository(Settings) private readonly repo: Repository<Settings>,
  ) {}

  async ensureRow(): Promise<void> {
    await this.repo
      .createQueryBuilder()
      .insert()
      .values({ id: SETTINGS_ID })
      .orIgnore()
      .execute();
  }

  get(manager: EntityManager = this.repo.manager): Promise<Settings> {
    return manager.findOneByOrFail(Settings, { id: SETTINGS_ID });
  }

  async update(dto: UpdateSettingsDto): Promise<Settings> {
    const settings = await this.get();
    for (const [key, value] of Object.entries(dto)) {
      if (value !== undefined)
        (settings as unknown as Record<string, unknown>)[key] = value;
    }
    await this.repo.save(settings);
    return this.get();
  }
}
