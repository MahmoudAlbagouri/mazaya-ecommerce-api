import { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'crypto';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { Category } from '../src/modules/categories/entities/category.entity';
import { Product } from '../src/modules/products/entities/product.entity';
import { Settings } from '../src/modules/settings/entities/settings.entity';

interface CallOptions {
  token?: string;
  body?: object;
  ip?: string;
  headers?: Record<string, string>;
}

let counter = 0;
/** Unique, valid Saudi mobile. */
export const newPhone = () => `05${String(10_000_000 + (counter += 1))}`;
/** A fresh IP per call keeps rate limits out of the way of unrelated tests. */
const newIp = () => {
  counter += 1;
  return `10.${(counter >> 16) & 255}.${(counter >> 8) & 255}.${counter & 255}`;
};

/** The real application on the e2e database. */
export class E2eApp {
  app: NestExpressApplication;
  db: DataSource;

  async start(): Promise<void> {
    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    this.app = module.createNestApplication<NestExpressApplication>();
    configureApp(this.app);
    await this.app.listen(0);
    this.db = this.app.get(DataSource);
  }

  stop(): Promise<void> {
    return this.app.close();
  }

  call(
    method: 'get' | 'post' | 'patch' | 'delete',
    path: string,
    { token, body, ip = newIp(), headers = {} }: CallOptions = {},
  ) {
    let req = request(this.app.getHttpServer())
      [method](path)
      .set('X-Forwarded-For', ip)
      .set('lang', 'ar')
      .set(headers);
    if (token) req = req.set('Authorization', `Bearer ${token}`);
    return body ? req.send(body) : req;
  }

  // --- Fixtures ---

  category(overrides: Partial<Category> = {}): Promise<Category> {
    const slug = `c-${randomUUID()}`;
    return this.db.manager.save(
      this.db.manager.create(Category, {
        slug,
        translations: [{ languageCode: 'ar', name: `قسم ${slug}` }],
        ...overrides,
      }),
    );
  }

  product(overrides: Partial<Product> = {}): Promise<Product> {
    const slug = `p-${randomUUID()}`;
    return this.db.manager.save(
      this.db.manager.create(Product, {
        slug,
        price: 100,
        stock: 10,
        mainImage: 'products/x.webp',
        translations: [
          { languageCode: 'ar', name: `منتج ${slug}`, size: '3 لتر' },
          { languageCode: 'en', name: `Product ${slug}`, size: '3 L' },
        ],
        ...overrides,
      }),
    );
  }

  settings(patch: Partial<Settings>) {
    return this.db.manager.update(Settings, { id: 1 }, patch);
  }

  async login(
    password = 'e2e-admin-password',
  ): Promise<{ access: string; refresh: string }> {
    const res = await this.call('post', '/auth/login', {
      body: { email: 'admin@e2e.test', password },
    });
    expect(res.status).toBe(200);
    return {
      access: res.body.data.access_token as string,
      refresh: res.body.data.refresh_token as string,
    };
  }

  async admin(): Promise<string> {
    return (await this.login()).access;
  }

  /** Orders `quantity` of a product with a fresh number (or the given one). */
  order(product: Product, quantity = 1, overrides: object = {}) {
    return this.call('post', '/orders', {
      body: {
        phone: newPhone(),
        items: [{ productId: product.id, quantity }],
        ...overrides,
      },
    });
  }

  async stockOf(product: Product): Promise<number> {
    const row = await this.db.manager.findOneByOrFail(Product, {
      id: product.id,
    });
    return row.stock;
  }
}
