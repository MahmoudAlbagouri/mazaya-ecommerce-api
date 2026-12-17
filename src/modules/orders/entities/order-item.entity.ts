import {
  Column,
  Entity,
  Index,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { decimalColumn } from '../../../common/utils/decimal.transformer';
import { Product } from '../../products/entities/product.entity';
import { Order } from './order.entity';

/** A line frozen at purchase time: later edits to the product don't change it. */
@Entity('order_items')
export class OrderItem {
  @PrimaryGeneratedColumn()
  id: number;

  @Index()
  @ManyToOne(() => Order, (order) => order.items, { onDelete: 'CASCADE' })
  order: Order;

  /** `null` once the product is deleted. */
  @ManyToOne(() => Product, { nullable: true, onDelete: 'SET NULL' })
  product: Product | null;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'varchar', length: 60, nullable: true })
  size: string | null;

  @Column({ type: 'varchar', length: 64, nullable: true })
  sku: string | null;

  @Column({ type: 'varchar', nullable: true })
  image: string | null;

  @Column({ type: 'int' })
  quantity: number;

  /** Paid per piece. */
  @Column(decimalColumn())
  unitPrice: number;

  /** Before the discount. */
  @Column(decimalColumn())
  regularPrice: number;
}
