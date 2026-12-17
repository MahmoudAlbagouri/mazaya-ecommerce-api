import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { I18nService } from 'nestjs-i18n';
import { Brackets, DataSource, Repository } from 'typeorm';
import { buildPaginationMeta } from '../../common/dto/pagination.dto';
import { Paginated } from '../../common/interfaces/api-response.interface';
import { STORE_TIME_ZONE } from '../../config/app.config';
import { round2 } from '../products/pricing';
import { AdminOrdersQueryDto, UpdateOrderStatusDto } from './dto/order.dto';
import {
  CancelledBy,
  OPEN_STATUSES,
  Order,
  OrderStatus,
} from './entities/order.entity';
import { InventoryService } from './inventory.service';

const DAYS = 14;
/** Local calendar day of an order, whatever time zone the server runs in. */
const ORDER_DAY = `date_trunc('day', "o"."createdAt" AT TIME ZONE :tz)`;
const TODAY = `date_trunc('day', now() AT TIME ZONE :tz)`;

/** What the dashboard checks every few seconds. */
export interface OrdersPulse {
  new: number;
  preparing: number;
  ready: number;
  latestAt: Date | null;
}

/** Orders as the branch sees them. */
@Injectable()
export class AdminOrdersService {
  constructor(
    @InjectRepository(Order) private readonly repo: Repository<Order>,
    private readonly dataSource: DataSource,
    private readonly inventory: InventoryService,
    private readonly i18n: I18nService,
  ) {}

  async list(query: AdminOrdersQueryDto): Promise<Paginated<Order>> {
    const { page, limit, status, search } = query;
    const qb = this.repo
      .createQueryBuilder('o')
      .leftJoinAndSelect('o.items', 'item')
      .orderBy('o.createdAt', 'DESC')
      .addOrderBy('item.id', 'ASC')
      .skip((page - 1) * limit)
      .take(limit);

    if (status === 'open')
      qb.andWhere('o.status IN (:...open)', { open: OPEN_STATUSES });
    else if (status) qb.andWhere('o.status = :status', { status });
    if (search) {
      // Digits only (see the DTO); a local 05… matches the stored +9665….
      const phone = search.replace(/^(?:00966|966|0)/, '') || search;
      qb.andWhere(
        new Brackets((b) =>
          b
            .where('o.number LIKE :number', { number: `%${search}%` })
            .orWhere('o.phone LIKE :phone', { phone: `%${phone}%` }),
        ),
      );
    }

    const [data, total] = await qb.getManyAndCount();
    return { data, meta: buildPaginationMeta(total, page, limit, data.length) };
  }

  async findOne(id: string): Promise<Order> {
    const order = await this.repo.findOne({
      where: { id },
      relations: { items: { product: true } },
      order: { items: { id: 'ASC' } },
    });
    if (!order) throw new NotFoundException(this.i18n.t('order.NOT_FOUND'));
    return order;
  }

  /**
   * Any step of the way may be corrected (a wrong tap happens), except that a
   * cancelled order stays cancelled: its pieces are already back on the shelf.
   */
  async updateStatus(
    id: string,
    { status }: UpdateOrderStatusDto,
  ): Promise<Order> {
    const order = await this.findOne(id);
    await this.dataSource.transaction(async (manager) => {
      // Re-read under a lock: the customer may be cancelling right now.
      const current = await this.inventory.lockOrder(manager, id);
      if (current === status) return;
      if (current === OrderStatus.CANCELLED)
        throw new BadRequestException(this.i18n.t('order.CANNOT_REOPEN'));
      if (status === OrderStatus.CANCELLED) {
        await this.inventory.cancel(manager, order, CancelledBy.STORE);
        return;
      }

      const now = new Date();
      const isReady =
        status === OrderStatus.READY || status === OrderStatus.COMPLETED;
      await manager.update(Order, id, {
        status,
        readyAt: isReady ? (order.readyAt ?? now) : null,
        completedAt: status === OrderStatus.COMPLETED ? now : null,
      });
    });
    return this.findOne(id);
  }

  async pulse(): Promise<OrdersPulse> {
    const row = await this.repo
      .createQueryBuilder('o')
      .select(`COUNT(*) FILTER (WHERE o.status = 'new')`, 'new')
      .addSelect(`COUNT(*) FILTER (WHERE o.status = 'preparing')`, 'preparing')
      .addSelect(`COUNT(*) FILTER (WHERE o.status = 'ready')`, 'ready')
      .addSelect(`MAX(o.createdAt) FILTER (WHERE o.status = 'new')`, 'latestAt')
      .where('o.status IN (:...open)', { open: OPEN_STATUSES })
      .getRawOne<{
        new: string;
        preparing: string;
        ready: string;
        latestAt: Date | null;
      }>();
    return {
      new: Number(row?.new ?? 0),
      preparing: Number(row?.preparing ?? 0),
      ready: Number(row?.ready ?? 0),
      latestAt: row?.latestAt ?? null,
    };
  }

  /** Sales numbers of the dashboard. Cancelled orders never count. */
  async stats() {
    const tz = STORE_TIME_ZONE;
    const sold = () =>
      this.repo
        .createQueryBuilder('o')
        .where('o.status != :cancelled', { cancelled: OrderStatus.CANCELLED })
        .setParameter('tz', tz);

    const [today, days, recent] = await Promise.all([
      sold()
        .select('COUNT(*)', 'orders')
        .addSelect('COALESCE(SUM(o.total), 0)', 'revenue')
        .andWhere(`${ORDER_DAY} = ${TODAY}`)
        .getRawOne<{ orders: string; revenue: string }>(),
      sold()
        .select(`to_char(${ORDER_DAY}, 'YYYY-MM-DD')`, 'day')
        .addSelect('COUNT(*)', 'orders')
        .addSelect('COALESCE(SUM(o.total), 0)', 'revenue')
        .andWhere(`${ORDER_DAY} > ${TODAY} - make_interval(days => ${DAYS})`)
        .groupBy('day')
        .orderBy('day', 'ASC')
        .getRawMany<{ day: string; orders: string; revenue: string }>(),
      this.repo.find({
        relations: { items: true },
        order: { createdAt: 'DESC' },
        take: 6,
      }),
    ]);

    return {
      today: {
        orders: Number(today?.orders ?? 0),
        revenue: round2(Number(today?.revenue ?? 0)),
      },
      days: days.map((d) => ({
        day: d.day,
        orders: Number(d.orders),
        revenue: round2(Number(d.revenue)),
      })),
      recentOrders: recent,
    };
  }
}
