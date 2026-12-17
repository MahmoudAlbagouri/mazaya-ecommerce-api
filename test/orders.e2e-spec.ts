import { randomUUID } from 'crypto';
import { ORDER_LIMITS } from '../src/modules/cart/cart-lines';
import {
  Order,
  OrderStatus,
} from '../src/modules/orders/entities/order.entity';
import { Product } from '../src/modules/products/entities/product.entity';
import { E2eApp, newPhone } from './e2e-app';

describe('Orders', () => {
  const e2e = new E2eApp();
  let token: string;

  beforeAll(async () => {
    await e2e.start();
    token = await e2e.admin();
  });
  afterAll(() => e2e.stop());

  const setStatus = (id: string, status: OrderStatus) =>
    e2e.call('patch', `/orders/admin/${id}/status`, {
      token,
      body: { status },
    });

  describe('placing', () => {
    it('needs nothing but a mobile number and takes the stock', async () => {
      const product = await e2e.product({ price: 39.99, discountPrice: 29.99 });
      const res = await e2e.order(product, 3, { phone: '٠٥٠ ١٢٣ ٤٥٦٧' });

      expect(res.status).toBe(201);
      const { order, token: link } = res.body.data;
      expect(order).toMatchObject({
        status: 'new',
        phone: '+966501234567',
        total: 89.97,
        savings: 30,
        canCancel: true,
      });
      expect(order.number).toMatch(/^\d{6}$/);
      expect(order.items).toHaveLength(1);
      expect(order.items[0]).toMatchObject({
        quantity: 3,
        unitPrice: 29.99,
        size: '3 لتر',
        slug: product.slug,
      });
      expect(link).toBeTruthy();
      expect(await e2e.stockOf(product)).toBe(7);
      expect(JSON.stringify(res.body)).not.toContain('idempotencyKey');
    });

    it('adds up repeated lines', async () => {
      const product = await e2e.product();
      const line = { productId: product.id, quantity: 2 };
      const res = await e2e.order(product, 1, { items: [line, line] });
      expect(res.body.data.order.items).toHaveLength(1);
      expect(res.body.data.order.total).toBe(400);
      expect(await e2e.stockOf(product)).toBe(6);
    });

    it('never trusts a price from the client', async () => {
      const product = await e2e.product();
      const res = await e2e.order(product, 1, {
        items: [{ productId: product.id, quantity: 1, price: 1 }],
      });
      expect(res.status).toBe(400);
      expect(await e2e.stockOf(product)).toBe(10);
    });

    it.each(['', '123', '+201012345678', '0112345678', null])(
      'rejects the phone %p with a readable message',
      async (phone) => {
        const res = await e2e.order(await e2e.product(), 1, { phone });
        expect(res.status).toBe(400);
        expect(res.body.errors.phone[0]).toContain('05XXXXXXXX');
      },
    );

    it('rejects bots that fill the hidden field', async () => {
      const product = await e2e.product();
      const res = await e2e.order(product, 1, { contactNote: 'buy now' });
      expect(res.status).toBe(400);
      expect(await e2e.stockOf(product)).toBe(10);
    });

    it('says how many are left', async () => {
      const product = await e2e.product({ stock: 2 });
      const res = await e2e.order(product, 3);
      expect(res.status).toBe(400);
      expect(res.body.message).toContain('2');
      expect(await e2e.stockOf(product)).toBe(2);
    });

    it('rejects sold out and hidden products', async () => {
      const soldOut = await e2e.order(await e2e.product({ stock: 0 }));
      expect(soldOut.status).toBe(400);
      expect(soldOut.body.message).toContain('نفدت');
      const hidden = await e2e.order(await e2e.product({ isActive: false }));
      expect(hidden.status).toBe(400);
      const unknown = await e2e.order({ id: randomUUID() } as Product);
      expect(unknown.status).toBe(400);
    });

    it('takes nothing when one line of several fails', async () => {
      const good = await e2e.product();
      const bad = await e2e.product({ stock: 1 });
      const res = await e2e.order(good, 1, {
        items: [
          { productId: good.id, quantity: 2 },
          { productId: bad.id, quantity: 2 },
        ],
      });
      expect(res.status).toBe(400);
      expect(await e2e.stockOf(good)).toBe(10);
      expect(await e2e.stockOf(bad)).toBe(1);
    });

    it('bounds the size of an order', async () => {
      const product = await e2e.product({ stock: 1000 });
      const perLine = await e2e.order(product, ORDER_LIMITS.perLine + 1);
      expect(perLine.status).toBe(400);
      const half = { productId: product.id, quantity: ORDER_LIMITS.perLine };
      const merged = await e2e.order(product, 1, { items: [half, half] });
      expect(merged.status).toBe(400);
      expect(await e2e.stockOf(product)).toBe(1000);
    });

    it('rejects an empty cart', async () => {
      const res = await e2e.order(await e2e.product(), 1, { items: [] });
      expect(res.status).toBe(400);
    });

    it('answers in English when asked to', async () => {
      const product = await e2e.product({ stock: 0 });
      const res = await e2e.call('post', '/orders', {
        headers: { lang: 'en' },
        body: {
          phone: newPhone(),
          items: [{ productId: product.id, quantity: 1 }],
        },
      });
      expect(res.body.message).toContain('sold out');
    });
  });

  describe('store settings', () => {
    afterEach(() => e2e.settings({ acceptingOrders: true, minOrder: 0 }));

    it('refuses orders while closed', async () => {
      await e2e.settings({ acceptingOrders: false });
      const product = await e2e.product();
      expect((await e2e.order(product)).status).toBe(409);
      expect(await e2e.stockOf(product)).toBe(10);
    });

    it('enforces the minimum on what is really paid', async () => {
      await e2e.settings({ minOrder: 90 });
      const product = await e2e.product({ price: 100, discountPrice: 80 });
      expect((await e2e.order(product, 1)).status).toBe(400);
      expect((await e2e.order(product, 2)).status).toBe(201);
    });
  });

  describe('retries and concurrency', () => {
    it('returns the first order when the same request arrives again', async () => {
      const product = await e2e.product();
      const body = { phone: newPhone(), idempotencyKey: randomUUID() };
      const first = await e2e.order(product, 1, body);
      const again = await e2e.order(product, 1, body);
      expect(again.status).toBe(201);
      expect(again.body.data).toEqual(first.body.data);
      expect(await e2e.stockOf(product)).toBe(9);
    });

    it('creates one order from simultaneous double clicks', async () => {
      const product = await e2e.product();
      const body = { phone: newPhone(), idempotencyKey: randomUUID() };
      const results = await Promise.all(
        Array.from({ length: 6 }, () => e2e.order(product, 1, body)),
      );
      const ids = new Set(results.map((r) => r.body.data.order.id));
      expect(ids.size).toBe(1);
      expect(await e2e.stockOf(product)).toBe(9);
    });

    it('never shows an order to another number that guessed its key', async () => {
      const product = await e2e.product();
      const idempotencyKey = randomUUID();
      await e2e.order(product, 1, { idempotencyKey });
      const other = await e2e.order(product, 1, { idempotencyKey });
      expect(other.status).toBe(404);
    });

    it('never sells more than there is, and never freezes', async () => {
      const product = await e2e.product({ stock: 8 });
      const results = await Promise.all(
        Array.from({ length: 40 }, () => e2e.order(product)),
      );
      const sold = results.filter((r) => r.status === 201).length;
      expect(sold).toBe(8);
      expect(results.every((r) => [201, 400].includes(r.status))).toBe(true);
      expect(await e2e.stockOf(product)).toBe(0);
    });

    it('does not deadlock when carts list products in opposite orders', async () => {
      const a = await e2e.product({ stock: 100 });
      const b = await e2e.product({ stock: 100 });
      const line = (p: Product) => ({ productId: p.id, quantity: 1 });
      const results = await Promise.all(
        Array.from({ length: 20 }, (_, i) =>
          e2e.order(a, 1, {
            items: i % 2 ? [line(a), line(b)] : [line(b), line(a)],
          }),
        ),
      );
      expect(results.every((r) => r.status === 201)).toBe(true);
      expect(await e2e.stockOf(a)).toBe(80);
      expect(await e2e.stockOf(b)).toBe(80);
    });

    it('gives every order its own number', async () => {
      const product = await e2e.product({ stock: 100 });
      const results = await Promise.all(
        Array.from({ length: 30 }, () => e2e.order(product)),
      );
      const numbers = results.map((r) => r.body.data.order.number);
      expect(new Set(numbers).size).toBe(30);
    });
  });

  describe('one number', () => {
    it('may keep a few uncollected orders, in any spelling', async () => {
      const product = await e2e.product({ stock: 100 });
      const phone = newPhone();
      const spellings = [phone, `+966${phone.slice(1)}`, phone.slice(1)];
      for (const spelling of spellings) {
        const res = await e2e.order(product, 1, { phone: spelling });
        expect(res.status).toBe(201);
      }
      const extra = await e2e.order(product, 1, {
        phone: `00966${phone.slice(1)}`,
      });
      expect(extra.status).toBe(429);
      expect(await e2e.stockOf(product)).toBe(97);
    });

    it('cannot pass the limit by ordering at the same moment', async () => {
      const product = await e2e.product({ stock: 100 });
      const phone = newPhone();
      const results = await Promise.all(
        Array.from({ length: 10 }, () => e2e.order(product, 1, { phone })),
      );
      expect(results.filter((r) => r.status === 201)).toHaveLength(
        ORDER_LIMITS.openPerPhone,
      );
    });

    it('may order again after collecting', async () => {
      const product = await e2e.product({ stock: 100 });
      const phone = newPhone();
      let id = '';
      for (let i = 0; i < ORDER_LIMITS.openPerPhone; i += 1) {
        id = (await e2e.order(product, 1, { phone })).body.data.order.id;
      }
      expect((await e2e.order(product, 1, { phone })).status).toBe(429);
      await setStatus(id, OrderStatus.COMPLETED);
      expect((await e2e.order(product, 1, { phone })).status).toBe(201);
    });
  });

  describe('following an order', () => {
    const place = async (phone = newPhone()) => {
      const product = await e2e.product();
      const res = await e2e.order(product, 2, { phone });
      const { order, token: link } = res.body.data;
      return {
        product,
        phone,
        order,
        link: { orderId: order.id, token: link },
      };
    };

    it('opens with the private link', async () => {
      const { order, link } = await place();
      const res = await e2e.call('post', '/orders/track', { body: link });
      expect(res.status).toBe(200);
      expect(res.body.data.number).toBe(order.number);
    });

    it('stays closed with a wrong or missing token', async () => {
      const { link } = await place();
      const other = await place();
      for (const token of ['x', other.link.token, '']) {
        const res = await e2e.call('post', '/orders/track', {
          body: { ...link, token },
        });
        expect([400, 404]).toContain(res.status);
      }
    });

    it('expires', async () => {
      const { link } = await place();
      await e2e.db.manager.update(Order, link.orderId, {
        createdAt: new Date(Date.now() - 91 * 86_400_000),
      });
      const res = await e2e.call('post', '/orders/track', { body: link });
      expect(res.status).toBe(403);
    });

    it('is found by number and mobile, but cannot be cancelled that way', async () => {
      const { order, phone } = await place();
      const res = await e2e.call('post', '/orders/lookup', {
        body: { number: `#${order.number}`, phone: `+966 ${phone.slice(1)}` },
      });
      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({ id: order.id, canCancel: false });
      expect(JSON.stringify(res.body)).not.toContain('token');
    });

    it('is not found with another mobile', async () => {
      const { order } = await place();
      const res = await e2e.call('post', '/orders/lookup', {
        body: { number: order.number, phone: newPhone() },
      });
      expect(res.status).toBe(404);
    });

    it('limits guessing', async () => {
      const ip = '10.99.0.1';
      const body = { number: '123456', phone: newPhone() };
      const statuses: number[] = [];
      for (let i = 0; i < 12; i += 1) {
        statuses.push(
          (await e2e.call('post', '/orders/lookup', { ip, body })).status,
        );
      }
      expect(statuses.filter((s) => s === 429)).toHaveLength(2);
    });

    it('lets the customer cancel a new order, once', async () => {
      const { product, link } = await place();
      expect(await e2e.stockOf(product)).toBe(8);
      const results = await Promise.all(
        Array.from({ length: 5 }, () =>
          e2e.call('post', '/orders/cancel', { body: link }),
        ),
      );
      expect(results.filter((r) => r.status === 200)).toHaveLength(1);
      expect(await e2e.stockOf(product)).toBe(10);
      const row = await e2e.db.manager.findOneByOrFail(Order, {
        id: link.orderId,
      });
      expect(row).toMatchObject({
        status: 'cancelled',
        cancelledBy: 'customer',
      });
    });

    it.each([OrderStatus.PREPARING, OrderStatus.READY, OrderStatus.COMPLETED])(
      'does not let the customer cancel once it is %s',
      async (status) => {
        const { product, link } = await place();
        await setStatus(link.orderId, status);
        const res = await e2e.call('post', '/orders/cancel', { body: link });
        expect(res.status).toBe(400);
        expect(await e2e.stockOf(product)).toBe(8);
      },
    );

    it('keeps what was bought when the product changes or disappears', async () => {
      const { product, link, order } = await place();
      const path = `/products/${product.id}`;
      await e2e.call('patch', path, {
        token,
        body: { price: 1, translations: [{ languageCode: 'ar', name: 'آخر' }] },
      });
      await e2e.call('delete', path, { token });
      const res = await e2e.call('post', '/orders/track', { body: link });
      expect(res.body.data).toMatchObject({ total: 200 });
      expect(res.body.data.items[0]).toMatchObject({
        name: order.items[0].name,
        unitPrice: 100,
        slug: null,
      });
    });
  });

  describe('the branch', () => {
    it('is closed to visitors', async () => {
      for (const path of [
        '/orders/admin/all',
        '/orders/admin/pulse',
        `/orders/admin/${randomUUID()}`,
        '/dashboard/stats',
      ]) {
        expect((await e2e.call('get', path)).status).toBe(401);
      }
      const order = await e2e.order(await e2e.product());
      const res = await e2e.call(
        'patch',
        `/orders/admin/${order.body.data.order.id}/status`,
        { body: { status: 'completed' } },
      );
      expect(res.status).toBe(401);
    });

    it('moves an order to ready and collected, and back after a wrong tap', async () => {
      const { id } = (await e2e.order(await e2e.product())).body.data.order;
      const ready = await setStatus(id, OrderStatus.READY);
      expect(ready.body.data.readyAt).toBeTruthy();
      const done = await setStatus(id, OrderStatus.COMPLETED);
      expect(done.body.data).toMatchObject({
        status: 'completed',
        readyAt: ready.body.data.readyAt,
      });
      const back = await setStatus(id, OrderStatus.PREPARING);
      expect(back.body.data).toMatchObject({
        status: 'preparing',
        readyAt: null,
        completedAt: null,
      });
    });

    it('returns the stock once when it cancels, and never reopens', async () => {
      const product = await e2e.product();
      const { id } = (await e2e.order(product, 4)).body.data.order;
      expect(await e2e.stockOf(product)).toBe(6);
      await Promise.all(
        Array.from({ length: 5 }, () => setStatus(id, OrderStatus.CANCELLED)),
      );
      expect(await e2e.stockOf(product)).toBe(10);
      expect((await setStatus(id, OrderStatus.NEW)).status).toBe(400);
      expect(await e2e.stockOf(product)).toBe(10);
    });

    it('cannot cancel together with the customer', async () => {
      const product = await e2e.product();
      const { order, token: link } = (await e2e.order(product, 4)).body.data;
      await Promise.all([
        e2e.call('post', '/orders/cancel', {
          body: { orderId: order.id, token: link },
        }),
        setStatus(order.id, OrderStatus.CANCELLED),
      ]);
      expect(await e2e.stockOf(product)).toBe(10);
    });

    it('finds orders by number, by mobile and by status', async () => {
      const phone = newPhone();
      const product = await e2e.product();
      const { order } = (await e2e.order(product, 1, { phone })).body.data;
      const find = async (query: string) =>
        (
          await e2e.call('get', `/orders/admin/all?limit=100&${query}`, {
            token,
          })
        ).body.data.data.map((o: Order) => o.id) as string[];

      expect(await find(`search=${order.number}`)).toEqual([order.id]);
      expect(await find(`search=${phone}`)).toEqual([order.id]);
      expect(await find(`search=%2B966${phone.slice(1)}`)).toEqual([order.id]);
      expect(await find(`search=${phone}&status=ready`)).toEqual([]);
      expect(await find(`search=${phone}&status=open`)).toEqual([order.id]);
      await setStatus(order.id, OrderStatus.COMPLETED);
      expect(await find(`search=${phone}&status=open`)).toEqual([]);
    });

    it('counts what is waiting', async () => {
      const pulse = async () =>
        (await e2e.call('get', '/orders/admin/pulse', { token })).body.data;
      const before = await pulse();
      const { id } = (await e2e.order(await e2e.product())).body.data.order;
      expect((await pulse()).new).toBe(before.new + 1);
      await setStatus(id, OrderStatus.READY);
      const after = await pulse();
      expect(after.new).toBe(before.new);
      expect(after.ready).toBe(before.ready + 1);
    });

    it('sums up the day without cancelled orders', async () => {
      const today = async () =>
        (await e2e.call('get', '/dashboard/stats', { token })).body.data.today;
      const before = await today();
      const { id } = (await e2e.order(await e2e.product(), 2)).body.data.order;
      expect((await today()).revenue).toBeCloseTo(before.revenue + 200, 2);
      await setStatus(id, OrderStatus.CANCELLED);
      expect(await today()).toEqual(before);
    });
  });
});
