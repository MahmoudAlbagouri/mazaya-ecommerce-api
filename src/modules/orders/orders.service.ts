import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomInt } from 'crypto';
import { I18nService } from 'nestjs-i18n';
import { DataSource, EntityManager, In } from 'typeorm';
import { advisoryLock } from '../../common/utils/lock.util';
import {
  currentLang,
  pickTranslation,
} from '../../common/utils/translation.util';
import {
  brokenLimit,
  mergeLines,
  ORDER_LIMITS,
  RequestedLine,
} from '../cart/cart-lines';
import { Product } from '../products/entities/product.entity';
import { resolvePricing, round2 } from '../products/pricing';
import { SettingsService } from '../settings/settings.service';
import { OrderLinkDto, OrderLookupDto, PlaceOrderDto } from './dto/order.dto';
import { OrderItem } from './entities/order-item.entity';
import {
  CancelledBy,
  OPEN_STATUSES,
  Order,
  OrderStatus,
} from './entities/order.entity';
import { InventoryService } from './inventory.service';
import { OrderLinkService } from './order-link.service';
import { findShortage } from './stock';

/** What a customer may see about an order. */
export interface OrderView {
  id: string;
  number: string;
  status: OrderStatus;
  phone: string;
  total: number;
  savings: number;
  createdAt: Date;
  readyAt: Date | null;
  completedAt: Date | null;
  cancelledAt: Date | null;
  items: {
    id: number;
    name: string;
    size: string | null;
    image: string | null;
    quantity: number;
    unitPrice: number;
    /** `null` when the product left the store. */
    slug: string | null;
  }[];
  canCancel: boolean;
}

/**
 * Orders as customers see them. Prices and stock are always computed here,
 * inside one transaction, so clients cannot influence totals and concurrent
 * buyers cannot oversell.
 *
 * Every transaction takes its locks in the same order (idempotency key ->
 * phone -> order row -> products), so two of them can wait for each other but
 * never deadlock. Inside a transaction every query uses its `manager`: asking
 * the pool for a second connection can freeze the API under load.
 */
@Injectable()
export class OrdersService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly inventory: InventoryService,
    private readonly settings: SettingsService,
    private readonly links: OrderLinkService,
    private readonly i18n: I18nService,
  ) {}

  async place(
    dto: PlaceOrderDto,
  ): Promise<{ order: OrderView; token: string }> {
    const lines = this.checkedLines(dto);
    const orderId = await this.dataSource.transaction(
      async (manager) =>
        (await this.findReplay(manager, dto)) ??
        (await this.create(manager, dto, lines)),
    );
    return {
      order: this.toView(await this.load(orderId), true),
      token: this.links.sign(orderId),
    };
  }

  /** The order behind a private link. */
  async track(dto: OrderLinkDto): Promise<OrderView> {
    return this.toView(await this.openLink(dto), true);
  }

  /** Order number + mobile: enough to follow it, not to cancel it. */
  async lookup({ number, phone }: OrderLookupDto): Promise<OrderView> {
    const found = await this.dataSource.manager.findOneBy(Order, {
      number,
      phone,
    });
    if (!found) throw this.notFound();
    return this.toView(await this.load(found.id), false);
  }

  /** A customer may change their mind until the branch starts preparing. */
  async cancel(dto: OrderLinkDto): Promise<OrderView> {
    const order = await this.openLink(dto);
    await this.dataSource.transaction(async (manager) => {
      // Re-read under a lock: the branch may be touching it right now.
      const status = await this.inventory.lockOrder(manager, order.id);
      if (status !== OrderStatus.NEW)
        throw new BadRequestException(this.i18n.t('order.CANNOT_CANCEL'));
      await this.inventory.cancel(manager, order, CancelledBy.CUSTOMER);
    });
    return this.toView(await this.load(order.id), true);
  }

  // ---------------------------------------------------------------------
  // Internals
  // ---------------------------------------------------------------------

  private checkedLines(dto: PlaceOrderDto): RequestedLine[] {
    const lines = mergeLines(dto.items);
    const limit = brokenLimit(lines);
    if (limit) {
      throw new BadRequestException(
        this.i18n.t(`order.LIMIT_${limit.toUpperCase()}`, {
          args: { max: ORDER_LIMITS[limit] },
        }),
      );
    }
    return lines;
  }

  /**
   * The order an earlier attempt with the same key already created. Attempts
   * running at the same moment wait for each other here.
   */
  private async findReplay(
    manager: EntityManager,
    { idempotencyKey, phone }: PlaceOrderDto,
  ): Promise<string | null> {
    if (!idempotencyKey) return null;
    await advisoryLock(manager, `order:${idempotencyKey}`);
    const earlier = await manager.findOneBy(Order, { idempotencyKey });
    // A key only ever answers the number it was used with.
    if (earlier && earlier.phone !== phone) throw this.notFound();
    return earlier?.id ?? null;
  }

  private async create(
    manager: EntityManager,
    { phone, idempotencyKey }: PlaceOrderDto,
    requested: RequestedLine[],
  ): Promise<string> {
    const settings = await this.settings.get(manager);
    if (!settings.acceptingOrders)
      throw new ConflictException(this.i18n.t('order.CLOSED'));
    await this.assertPhoneMayOrder(manager, phone);
    const lines = await this.priceLines(manager, requested);

    const total = round2(lines.reduce((sum, l) => sum + l.total, 0));
    if (total < settings.minOrder) {
      throw new BadRequestException(
        this.i18n.t('order.BELOW_MINIMUM', {
          args: { min: settings.minOrder },
        }),
      );
    }
    const regular = lines.reduce(
      (sum, l) => sum + l.pricing.unitPrice * l.quantity,
      0,
    );

    const order = await manager.save(
      manager.create(Order, {
        number: await this.newNumber(manager),
        phone,
        language: currentLang(),
        idempotencyKey: idempotencyKey ?? null,
        total,
        savings: round2(regular - total),
        items: lines.map(({ product, quantity, pricing, translation }) =>
          manager.create(OrderItem, {
            product: { id: product.id },
            name: translation?.name ?? product.slug,
            size: translation?.size ?? null,
            sku: product.sku,
            image: product.mainImage,
            quantity,
            unitPrice: pricing.effectivePrice,
            regularPrice: pricing.unitPrice,
          }),
        ),
      }),
    );
    await this.inventory.take(
      manager,
      lines.map((l) => ({ productId: l.product.id, quantity: l.quantity })),
    );
    return order.id;
  }

  /** Locks the products, then checks and prices every line. */
  private async priceLines(manager: EntityManager, requested: RequestedLine[]) {
    const ids = requested.map((l) => l.productId);
    await this.inventory.lockProducts(manager, ids);
    const products = await manager.find(Product, {
      where: { id: In(ids), isActive: true },
      relations: { translations: true },
    });
    const byId = new Map(products.map((p) => [p.id, p]));
    const lang = currentLang();

    const lines = requested.map(({ productId, quantity }) => {
      const product = byId.get(productId);
      if (!product)
        throw new BadRequestException(this.i18n.t('order.PRODUCT_UNAVAILABLE'));
      const pricing = resolvePricing(product);
      return {
        product,
        quantity,
        pricing,
        total: round2(pricing.effectivePrice * quantity),
        translation: pickTranslation(product.translations, lang),
      };
    });

    const shortage = findShortage(lines);
    if (shortage) {
      const name =
        shortage.line.translation?.name ?? shortage.line.product.slug;
      throw new BadRequestException(
        shortage.available
          ? this.i18n.t('order.OUT_OF_STOCK', {
              args: { name, available: shortage.available },
            })
          : this.i18n.t('order.SOLD_OUT', { args: { name } }),
      );
    }
    return lines;
  }

  /** Orders nobody comes for would otherwise drain the shelves. */
  private async assertPhoneMayOrder(
    manager: EntityManager,
    phone: string,
  ): Promise<void> {
    await advisoryLock(manager, `order-phone:${phone}`);
    const open = await manager.countBy(Order, {
      phone,
      status: In(OPEN_STATUSES),
    });
    if (open >= ORDER_LIMITS.openPerPhone) {
      throw new HttpException(
        this.i18n.t('order.TOO_MANY_OPEN', { args: { max: open } }),
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  /** Short enough to say at the counter, random so it reveals no sales figures. */
  private async newNumber(manager: EntityManager): Promise<string> {
    for (let attempt = 0; ; attempt += 1) {
      // Longer numbers in the (far) day six digits are crowded.
      const digits = attempt < 20 ? 6 : 8;
      const number = String(randomInt(10 ** (digits - 1), 10 ** digits));
      if (!(await manager.existsBy(Order, { number }))) return number;
    }
  }

  private async openLink(dto: OrderLinkDto): Promise<Order> {
    if (!this.links.verify(dto.orderId, dto.token)) throw this.notFound();
    const order = await this.load(dto.orderId);
    const age = Date.now() - order.createdAt.getTime();
    if (age > ORDER_LIMITS.linkDays * 86_400_000)
      throw new ForbiddenException(this.i18n.t('order.LINK_EXPIRED'));
    return order;
  }

  private async load(id: string): Promise<Order> {
    const order = await this.dataSource.manager.findOne(Order, {
      where: { id },
      relations: { items: { product: true } },
      order: { items: { id: 'ASC' } },
    });
    if (!order) throw this.notFound();
    return order;
  }

  private notFound(): NotFoundException {
    return new NotFoundException(this.i18n.t('order.NOT_FOUND'));
  }

  private toView(order: Order, ownsLink: boolean): OrderView {
    return {
      id: order.id,
      number: order.number,
      status: order.status,
      phone: order.phone,
      total: order.total,
      savings: order.savings,
      createdAt: order.createdAt,
      readyAt: order.readyAt,
      completedAt: order.completedAt,
      cancelledAt: order.cancelledAt,
      items: order.items.map((item) => ({
        id: item.id,
        name: item.name,
        size: item.size,
        image: item.image,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        slug: item.product?.isActive ? item.product.slug : null,
      })),
      canCancel: ownsLink && order.status === OrderStatus.NEW,
    };
  }
}
