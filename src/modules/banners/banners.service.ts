import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CreateBannerDto, UpdateBannerDto } from './dto/banner.dto';
import { Banner } from './entities/banner.entity';

@Injectable()
export class BannersService {
  constructor(
    @InjectRepository(Banner) private readonly repo: Repository<Banner>,
  ) {}

  findAll(activeOnly = false): Promise<Banner[]> {
    return this.repo.find({
      where: activeOnly ? { isActive: true } : {},
      order: { order: 'ASC', createdAt: 'ASC' },
    });
  }

  create(dto: CreateBannerDto): Promise<Banner> {
    return this.repo.save(this.repo.create(dto));
  }

  async update(id: string, dto: UpdateBannerDto): Promise<Banner> {
    const banner = await this.findOne(id);
    for (const [key, value] of Object.entries(dto)) {
      if (value !== undefined)
        (banner as unknown as Record<string, unknown>)[key] = value;
    }
    return this.repo.save(banner);
  }

  async remove(id: string): Promise<{ deleted: true; id: string }> {
    await this.repo.remove(await this.findOne(id));
    return { deleted: true, id };
  }

  private async findOne(id: string): Promise<Banner> {
    const banner = await this.repo.findOneBy({ id });
    if (!banner) throw new NotFoundException();
    return banner;
  }
}
