import { randomUUID } from 'crypto';
import {
  SSR_CLIENT_IP_HEADER,
  SSR_SECRET_HEADER,
} from '../src/common/guards/client-ip-throttler.guard';
import { Category } from '../src/modules/categories/entities/category.entity';
import { Settings } from '../src/modules/settings/entities/settings.entity';
import { User } from '../src/modules/users/entities/user.entity';
import { E2eApp } from './e2e-app';

describe('Store', () => {
  const e2e = new E2eApp();
  let token: string;

  beforeAll(async () => {
    await e2e.start();
    token = await e2e.admin();
  });
  afterAll(() => e2e.stop());

  const get = (path: string, lang = 'ar') =>
    e2e.call('get', path, { headers: { lang } });

  it('is healthy', async () => {
    const res = await get('/health');
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('ok');
  });

  it('keeps every back-office route behind the login', async () => {
    const id = randomUUID();
    const routes = [
      ['get', '/products/admin/all'],
      ['post', '/products'],
      ['get', `/products/${id}`],
      ['patch', `/products/${id}`],
      ['patch', `/products/${id}/quick`],
      ['delete', `/products/${id}`],
      ['get', '/categories/admin/all'],
      ['post', '/categories'],
      ['patch', `/categories/${id}`],
      ['delete', `/categories/${id}`],
      ['get', '/banners'],
      ['post', '/banners'],
      ['patch', '/settings'],
      ['post', '/media/upload/products'],
      ['get', '/media/list/products'],
      ['delete', '/media/delete/products/x.webp'],
      ['get', '/auth/me'],
      ['patch', '/auth/password'],
      ['post', '/auth/logout'],
    ] as const;
    for (const [method, path] of routes) {
      const res = await e2e.call(method, path);
      expect([path, res.status]).toEqual([path, 401]);
    }
  });

  describe('sign-in', () => {
    it('rejects a wrong password and an unknown email the same way', async () => {
      const attempt = async (email: string, password: string) => {
        const res = await e2e.call('post', '/auth/login', {
          body: { email, password },
        });
        return [res.status, res.body.message];
      };
      const wrong = await attempt('admin@e2e.test', 'nope-nope-nope');
      const unknown = await attempt('nobody@e2e.test', 'nope-nope-nope');
      expect(wrong[0]).toBe(401);
      expect(unknown).toEqual(wrong);
    });

    it('never sends the password hash', async () => {
      const res = await e2e.call('get', '/auth/me', { token });
      expect(res.status).toBe(200);
      expect(res.body.data.email).toBe('admin@e2e.test');
      expect(JSON.stringify(res.body)).not.toContain('argon2');
    });

    it('keeps several devices signed in at once', async () => {
      const pc = await e2e.login();
      const phone = await e2e.login();
      const refresh = (t: string) =>
        e2e.call('post', '/auth/refresh-token', { token: t });

      expect((await refresh(pc.refresh)).status).toBe(200);
      expect((await refresh(phone.refresh)).status).toBe(200);
      // Two tabs refreshing with the same token must both stay signed in.
      const tabs = await Promise.all([
        refresh(pc.refresh),
        refresh(pc.refresh),
      ]);
      expect(tabs.map((r) => r.status)).toEqual([200, 200]);

      await e2e.call('post', '/auth/logout', { token: pc.access });
      expect((await refresh(pc.refresh)).status).toBe(401);
      expect((await refresh(phone.refresh)).status).toBe(200);
    });

    it('does not accept one kind of token in place of the other', async () => {
      const { access, refresh } = await e2e.login();
      expect(
        (await e2e.call('get', '/auth/me', { token: refresh })).status,
      ).toBe(401);
      expect(
        (await e2e.call('post', '/auth/refresh-token', { token: access }))
          .status,
      ).toBe(401);
    });

    it('signs the other devices out after a password change', async () => {
      const here = await e2e.login();
      const elsewhere = await e2e.login();
      const change = (currentPassword: string, newPassword: string) =>
        e2e.call('patch', '/auth/password', {
          token: here.access,
          body: { currentPassword, newPassword },
        });
      const refresh = (t: string) =>
        e2e.call('post', '/auth/refresh-token', { token: t });

      expect((await change('wrong', 'another-password')).status).toBe(400);
      expect((await change('e2e-admin-password', 'short')).status).toBe(400);
      expect(
        (await change('e2e-admin-password', 'another-password')).status,
      ).toBe(200);
      expect((await refresh(elsewhere.refresh)).status).toBe(401);
      expect((await refresh(here.refresh)).status).toBe(200);
      await change('another-password', 'e2e-admin-password');
    });

    it('locks a disabled account out', async () => {
      const { refresh } = await e2e.login();
      const admin = { email: 'admin@e2e.test' };
      await e2e.db.manager.update(User, admin, { isActive: false });
      const login = await e2e.call('post', '/auth/login', {
        body: { email: 'admin@e2e.test', password: 'e2e-admin-password' },
      });
      const renewed = await e2e.call('post', '/auth/refresh-token', {
        token: refresh,
      });
      await e2e.db.manager.update(User, admin, { isActive: true });
      expect(login.status).toBe(401);
      expect(renewed.status).toBe(401);
    });

    it('slows brute force down', async () => {
      const ip = '10.98.0.1';
      const statuses: number[] = [];
      for (let i = 0; i < 12; i += 1) {
        const res = await e2e.call('post', '/auth/login', {
          ip,
          body: { email: 'admin@e2e.test', password: 'guess-guess' },
        });
        statuses.push(res.status);
      }
      expect(statuses.slice(0, 10).every((s) => s === 401)).toBe(true);
      expect(statuses.slice(10)).toEqual([429, 429]);
    });

    it('does not create a second admin when the app restarts', async () => {
      expect(await e2e.db.manager.count(User)).toBe(1);
    });
  });

  describe('rate limit', () => {
    it('counts the visitor the storefront reports, only with the secret', async () => {
      const ip = '10.97.0.1';
      const visit = async (visitor: string, secret: string) =>
        (
          await e2e.call('get', '/settings', {
            ip,
            headers: {
              [SSR_SECRET_HEADER]: secret,
              [SSR_CLIENT_IP_HEADER]: visitor,
            },
          })
        ).status;

      const many = await Promise.all(
        Array.from({ length: 150 }, (_, i) =>
          visit(`10.96.0.${i}`, 'e2e-storefront-secret'),
        ),
      );
      expect(many.every((s) => s === 200)).toBe(true);

      const forged = await Promise.all(
        Array.from({ length: 150 }, (_, i) => visit(`10.95.0.${i}`, 'wrong')),
      );
      expect(forged.filter((s) => s === 429).length).toBe(30);
    });
  });

  describe('settings', () => {
    it('are public to read and validated on write', async () => {
      const patch = (body: object) =>
        e2e.call('patch', '/settings', { token, body });

      const ok = await patch({
        branchNameAr: '  الفرع الرئيسي ',
        phone: '٩٢٠٠ ٠١٢٣٤',
        whatsapp: '+966 50 123 4567',
        mapUrl: 'https://maps.app.goo.gl/abc',
        hoursAr: '',
        minOrder: 20,
      });
      expect(ok.status).toBe(200);
      expect((await get('/settings')).body.data).toMatchObject({
        branchNameAr: 'الفرع الرئيسي',
        phone: '920001234',
        whatsapp: '+966501234567',
        hoursAr: null,
        minOrder: 20,
      });

      expect((await patch({ mapUrl: 'javascript:alert(1)' })).status).toBe(400);
      expect((await patch({ instagram: 'instagram.com/x' })).status).toBe(400);
      expect((await patch({ phone: 'abc12' })).status).toBe(400);
      expect((await patch({ minOrder: -1 })).status).toBe(400);
      expect((await patch({ id: 2 })).status).toBe(400);
      await patch({ minOrder: 0 });
      expect(await e2e.db.manager.count(Settings)).toBe(1);
    });
  });

  describe('catalog', () => {
    let parent: Category;
    let child: Category;

    beforeAll(async () => {
      parent = await e2e.category();
      child = await e2e.category({ parentId: parent.id });
    });

    it('creates, shows, edits and removes a product', async () => {
      const created = await e2e.call('post', '/products', {
        token,
        body: {
          price: 39.99,
          discountPrice: 29.99,
          stock: 5,
          sku: ' ٦٢٨١٠٠٠ ',
          mainImage: 'http://localhost:3008/uploads/products/a.webp',
          gallery: [],
          categoryId: child.id,
          translations: [
            {
              languageCode: 'ar',
              name: 'جل غسيل',
              size: '4.25 كجم',
              brand: 'كادي',
            },
            { languageCode: 'en', name: 'Laundry gel', size: '4.25 kg' },
          ],
        },
      });
      expect(created.status).toBe(201);
      const { id, slug, sku } = created.body.data;
      expect(slug).toBe('laundry-gel');
      expect(sku).toBe('6281000');

      const ar = (await get(`/products/detail/${slug}`)).body.data;
      expect(ar).toMatchObject({
        name: 'جل غسيل',
        size: '4.25 كجم',
        price: 39.99,
        discountPrice: 29.99,
        category: { slug: child.slug },
      });
      expect(ar.mainImage).toMatch(/^http.*\/uploads\/products\/a\.webp$/);
      const en = (await get(`/products/detail/${slug}`, 'en')).body.data;
      expect(en).toMatchObject({ name: 'Laundry gel', brand: null });

      const edited = await e2e.call('patch', `/products/${id}`, {
        token,
        body: { discountPrice: null, price: 35 },
      });
      expect(edited.body.data).toMatchObject({
        price: 35,
        discountPrice: null,
      });

      const quick = await e2e.call('patch', `/products/${id}/quick`, {
        token,
        body: { isActive: false },
      });
      expect(quick.body.data).toMatchObject({ isActive: false, stock: 5 });
      expect((await get(`/products/detail/${slug}`)).status).toBe(404);

      expect(
        (await e2e.call('delete', `/products/${id}`, { token })).status,
      ).toBe(200);
      expect((await e2e.call('get', `/products/${id}`, { token })).status).toBe(
        404,
      );
    });

    it('rejects bad products', async () => {
      const valid = {
        price: 10,
        stock: 1,
        mainImage: 'products/a.webp',
        categoryId: child.id,
        translations: [{ languageCode: 'ar', name: 'منتج' }],
      };
      const post = async (patch: object) =>
        (
          await e2e.call('post', '/products', {
            token,
            body: { ...valid, ...patch },
          })
        ).status;

      expect(await post({ price: -1 })).toBe(400);
      expect(await post({ price: 10.999 })).toBe(400);
      expect(await post({ stock: 1.5 })).toBe(400);
      expect(await post({ categoryId: randomUUID() })).toBe(400);
      expect(await post({ translations: [] })).toBe(400);
      expect(
        await post({ translations: [{ languageCode: 'en', name: 'x' }] }),
      ).toBe(400);
      expect(
        await post({ translations: [{ languageCode: 'fr', name: 'x' }] }),
      ).toBe(400);
      expect(await post({ sku: 'SAME' })).toBe(201);
      expect(await post({ sku: 'SAME' })).toBe(409);
      // Several products without a code are fine.
      expect(await post({ sku: '' })).toBe(201);
      expect(await post({ sku: '' })).toBe(201);
    });

    it('lists a parent category with the products of its children', async () => {
      const inParent = await e2e.product({ categoryId: parent.id });
      const inChild = await e2e.product({ categoryId: child.id });
      const res = await get(`/categories/${parent.slug}?limit=100`);
      const ids = res.body.data.data.map((p: { id: string }) => p.id);
      expect(ids).toEqual(expect.arrayContaining([inParent.id, inChild.id]));
      expect(res.body.data.category.children).toHaveLength(1);

      const sub = await get(`/categories/${child.slug}?limit=100`);
      const subIds = sub.body.data.data.map((p: { id: string }) => p.id);
      expect(subIds).toContain(inChild.id);
      expect(subIds).not.toContain(inParent.id);
      expect(sub.body.data.category.parent.slug).toBe(parent.slug);
    });

    it('hides a hidden category with its children', async () => {
      const top = await e2e.category({ isActive: false });
      const sub = await e2e.category({ parentId: top.id });
      const tree = (await get('/categories')).body.data as { id: string }[];
      expect(tree.map((c) => c.id)).not.toContain(top.id);
      expect((await get(`/categories/${sub.slug}`)).status).toBe(404);
    });

    it('keeps the products of a deleted category', async () => {
      const category = await e2e.category();
      const product = await e2e.product({ categoryId: category.id });
      const res = await e2e.call('delete', `/categories/${category.id}`, {
        token,
      });
      expect(res.status).toBe(200);
      const kept = await get(`/products/detail/${product.slug}`);
      expect(kept.body.data.category).toBeNull();
    });

    it('does not let the tree go deeper than two levels or bite its tail', async () => {
      const move = async (id: string, parentId: string) =>
        (
          await e2e.call('patch', `/categories/${id}`, {
            token,
            body: { parentId },
          })
        ).status;
      const other = await e2e.category();
      expect(await move(other.id, child.id)).toBe(400);
      expect(await move(parent.id, other.id)).toBe(400);
      expect(await move(other.id, other.id)).toBe(400);
      expect(await move(other.id, parent.id)).toBe(200);
    });

    it('finds products however they are typed', async () => {
      const name = 'مُطهّر الأرضيات برائحة العود';
      const product = await e2e.product({
        sku: 'SKU-7788',
        translations: [
          { languageCode: 'ar', name, size: '3 لتر', brand: 'كادي كلين' },
          { languageCode: 'en', name: 'Oud floor cleaner' },
        ] as never,
      });
      const finds = async (term: string) => {
        const res = await get(
          `/products?limit=100&searchTerm=${encodeURIComponent(term)}`,
        );
        return res.body.data.data.some(
          (p: { id: string }) => p.id === product.id,
        );
      };
      expect(await finds('مطهر ارضيات')).toBe(true);
      expect(await finds('العود مطهر')).toBe(true);
      expect(await finds('كادي')).toBe(true);
      expect(await finds('٣ لتر عود')).toBe(true);
      expect(await finds('sku-7788')).toBe(true);
      expect(await finds('OUD FLOOR')).toBe(true);
      expect(await finds('مطهر ياسمين')).toBe(false);
      expect(await finds("' OR 1=1 --")).toBe(false);
      expect(await finds('%')).toBe(false);

      const suggest = await get(
        `/products/suggest?q=${encodeURIComponent('مطهر الارضيات')}`,
      );
      expect(suggest.body.data.products[0].id).toBe(product.id);
    });

    it('sorts by price really paid and puts sold-out products last', async () => {
      const category = await e2e.category();
      const make = (patch: object) =>
        e2e.product({ categoryId: category.id, ...patch });
      const cheapSoldOut = await make({ price: 1, stock: 0 });
      const discounted = await make({ price: 100, discountPrice: 10 });
      const middle = await make({ price: 50 });
      const order = async (sort: string) =>
        (
          await get(`/categories/${category.slug}?sortBy=${sort}`)
        ).body.data.data.map((p: { id: string }) => p.id);
      expect(await order('price_asc')).toEqual([
        discounted.id,
        middle.id,
        cheapSoldOut.id,
      ]);
      expect(await order('price_desc')).toEqual([
        middle.id,
        discounted.id,
        cheapSoldOut.id,
      ]);

      const offers = await get(
        `/products?offers=true&categoryId=${category.id}`,
      );
      expect(offers.body.data.data.map((p: { id: string }) => p.id)).toEqual([
        discounted.id,
      ]);
    });

    it('pages without repeating or skipping', async () => {
      const category = await e2e.category();
      const createdAt = new Date();
      for (let i = 0; i < 7; i += 1) {
        await e2e.product({ categoryId: category.id, createdAt });
      }
      const seen: string[] = [];
      for (const page of [1, 2, 3]) {
        const res = await get(
          `/categories/${category.slug}?limit=3&page=${page}`,
        );
        seen.push(...res.body.data.data.map((p: { id: string }) => p.id));
      }
      expect(seen).toHaveLength(7);
      expect(new Set(seen).size).toBe(7);
    });

    it('builds the home page by itself', async () => {
      const category = await e2e.category({ showInHome: true });
      const hidden = await e2e.category({ showInHome: false });
      const empty = await e2e.category({ showInHome: true });
      const product = await e2e.product({
        categoryId: category.id,
        price: 10,
        discountPrice: 1,
      });
      await e2e.product({ categoryId: hidden.id });
      await e2e.call('post', '/banners', {
        token,
        body: { image: 'banners/a.webp', titleAr: 'عرض', link: '/offers' },
      });
      await e2e.call('post', '/banners', {
        token,
        body: { image: 'banners/b.webp', titleAr: 'مخفي', isActive: false },
      });

      const home = (await get('/home')).body.data;
      const rows = home.rows.map(
        (r: { category: { id: string } }) => r.category.id,
      );
      expect(rows).toContain(category.id);
      expect(rows).not.toContain(hidden.id);
      expect(rows).not.toContain(empty.id);
      expect(home.offers.map((p: { id: string }) => p.id)).toContain(
        product.id,
      );
      expect(home.banners.map((b: { titleAr: string }) => b.titleAr)).toEqual([
        'عرض',
      ]);
    });

    it('rejects banner links that run code', async () => {
      const post = async (link: string) =>
        (
          await e2e.call('post', '/banners', {
            token,
            body: {
              image: 'banners/a.webp',
              titleAr: 'x',
              link,
              isActive: false,
            },
          })
        ).status;
      expect(await post('javascript:alert(1)')).toBe(400);
      expect(await post('//evil.test')).toBe(400);
      expect(await post('/category/x')).toBe(201);
      expect(await post('https://example.com/x')).toBe(201);
    });
  });

  describe('cart', () => {
    const quote = (items: object[]) =>
      e2e.call('post', '/cart/quote', { body: { items } });

    it('prices a browser cart', async () => {
      const product = await e2e.product({ price: 12.99, discountPrice: 9.99 });
      const res = await quote([{ productId: product.id, quantity: 3 }]);
      expect(res.body.data).toMatchObject({
        total: 29.97,
        originalTotal: 38.97,
        savings: 9,
        totalQuantity: 3,
        adjusted: [],
      });
      expect(res.body.data.lines[0]).toMatchObject({
        available: 10,
        size: '3 لتر',
      });
      expect(await e2e.stockOf(product)).toBe(10);
    });

    it('lowers what the shelf cannot give and says so', async () => {
      const few = await e2e.product({ stock: 2 });
      const gone = await e2e.product({ stock: 0 });
      const hidden = await e2e.product({ isActive: false });
      const res = await quote(
        [few, gone, hidden].map((p) => ({ productId: p.id, quantity: 5 })),
      );
      expect(res.body.data.lines).toHaveLength(1);
      expect(res.body.data.lines[0].quantity).toBe(2);
      expect(
        res.body.data.adjusted.map((a: { productId: string; to: number }) => [
          a.productId,
          a.to,
        ]),
      ).toEqual([
        [few.id, 2],
        [gone.id, 0],
        [hidden.id, 0],
      ]);
    });

    it('accepts an empty cart and rejects nonsense', async () => {
      expect((await quote([])).body.data).toMatchObject({
        total: 0,
        lines: [],
      });
      expect((await quote([{ productId: 'x', quantity: 1 }])).status).toBe(400);
      expect(
        (await quote([{ productId: randomUUID(), quantity: 0 }])).status,
      ).toBe(400);
      expect(
        (await quote([{ productId: randomUUID(), quantity: 999 }])).status,
      ).toBe(400);
    });
  });

  describe('uploads', () => {
    const png = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
      'base64',
    );

    it('stores images and deletes them', async () => {
      const res = await e2e
        .call('post', '/media/upload/general', { token })
        .attach('files', png, { filename: 'a.png', contentType: 'image/png' });
      expect(res.status).toBe(201);
      const { filename } = res.body.data[0];
      expect(filename).toMatch(/^general\/.+\.png$/);
      const gone = await e2e.call('delete', `/media/delete/${filename}`, {
        token,
      });
      expect(gone.status).toBe(200);
    });

    it('rejects other files and other folders', async () => {
      const upload = (folder: string, contentType: string) =>
        e2e
          .call('post', `/media/upload/${folder}`, { token })
          .attach('files', png, { filename: 'a.bin', contentType });
      expect((await upload('general', 'text/html')).status).toBe(400);
      expect((await upload('general', 'image/svg+xml')).status).toBe(400);
      expect((await upload('secrets', 'image/png')).status).toBe(400);
    });
  });
});
