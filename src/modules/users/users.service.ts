import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import * as argon2 from 'argon2';
import { Repository } from 'typeorm';
import { User } from './entities/user.entity';

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User) private readonly repo: Repository<User>,
  ) {}

  count(): Promise<number> {
    return this.repo.count();
  }

  async create(data: {
    name: string;
    email: string;
    password: string;
  }): Promise<User> {
    return this.repo.save(
      this.repo.create({
        ...data,
        password: await argon2.hash(data.password),
      }),
    );
  }

  findById(id: string): Promise<User | null> {
    return this.repo.findOneBy({ id });
  }

  /** With the password hash, for checking it. */
  findWithPassword(
    where: { email: string } | { id: string },
  ): Promise<User | null> {
    return this.repo
      .createQueryBuilder('user')
      .addSelect('user.password')
      .where(where)
      .getOne();
  }

  async setPassword(id: string, password: string): Promise<void> {
    await this.repo.update(id, { password: await argon2.hash(password) });
  }
}
