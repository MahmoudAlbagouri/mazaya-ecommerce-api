import { Injectable } from '@nestjs/common';
import { EntityManager } from 'typeorm';
import { Product } from '../products/entities/product.entity';
import { CancelledBy, Order, OrderStatus } from './entities/order.entity';

/** Moves pieces between the shelf and orders. Always inside a transaction. */
@Injectable()
export class InventoryService {
  /** `SELECT ... FOR UPDATE` in id order, so two orders never deadlock. */
  async lockProducts(manager: EntityManager, ids: string[]): Promise<void> {
    if (!ids.length) return;
    await manager
      .createQueryBuilder(Product, 'p')
      .setLock('pessimistic_write')
      .where('p.id IN (:...ids)', { ids: [...new Set(ids)] })
      .orderBy('p.id', 'ASC')
      .getMany();
  }

  /**
   * Current status of an order, locked until the transaction ends: two
   * cancellations at once must not both return the stock.
   */
  async lockOrder(
    manager: EntityManager,
    orderId: string,
  ): Promise<OrderStatus | null> {
    const row = await manager
      .createQueryBuilder(Order, 'o')
      .select(['o.id', 'o.status'])
      .setLock('pessimistic_write')
      .where('o.id = :orderId', { orderId })
      .getOne();
    return row?.status ?? null;
  }

  /** Call with the products locked. */
  async take(
    manager: EntityManager,
    lines: { productId: string; quantity: number }[],
  ): Promise<void> {
    for (const { productId, quantity } of lines) {
      await manager.decrement(Product, { id: productId }, 'stock', quantity);
    }
  }

  /** Cancels the order and puts its pieces back. Call with the order locked. */
  async cancel(
    manager: EntityManager,
    order: Order,
    by: CancelledBy,
  ): Promise<void> {
    const items = order.items.filter((item) => item.product);
    await this.lockProducts(
      manager,
      items.map((item) => item.product!.id),
    );
    for (const item of items) {
      await manager.increment(
        Product,
        { id: item.product!.id },
        'stock',
        item.quantity,
      );
    }
    await manager.update(Order, order.id, {
      status: OrderStatus.CANCELLED,
      cancelledAt: new Date(),
      cancelledBy: by,
    });
  }
}
