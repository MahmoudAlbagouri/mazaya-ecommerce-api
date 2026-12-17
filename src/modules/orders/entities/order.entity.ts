import { Exclude } from 'class-transformer';
import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  OneToMany,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { decimalColumn } from '../../../common/utils/decimal.transformer';
import { OrderItem } from './order-item.entity';

export enum OrderStatus {
  NEW = 'new',
  PREPARING = 'preparing',
  READY = 'ready',
  COMPLETED = 'completed',
  CANCELLED = 'cancelled',
}

/** Waiting for the branch or for the customer; their pieces are set aside. */
export const OPEN_STATUSES = [
  OrderStatus.NEW,
  OrderStatus.PREPARING,
  OrderStatus.READY,
];

export enum CancelledBy {
  CUSTOMER = 'customer',
  STORE = 'store',
}

/** Placed with a mobile number, collected and paid for at the branch. */
@Entity('orders')
export class Order {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /** Six digits the customer says at the counter. */
  @Column({ unique: true, length: 12 })
  number: string;

  /** Saudi mobile in E.164 (`+9665…`). */
  @Index()
  @Column({ length: 20 })
  phone: string;

  @Index()
  @Column({ type: 'enum', enum: OrderStatus, default: OrderStatus.NEW })
  status: OrderStatus;

  /** Language the customer ordered in, for the message that says it is ready. */
  @Column({ length: 5, default: 'ar' })
  language: string;

  /** Sent by the client so a retried request returns the first order. */
  @Exclude()
  @Column({ type: 'uuid', nullable: true, unique: true, select: false })
  idempotencyKey: string | null;

  @OneToMany(() => OrderItem, (item) => item.order, { cascade: true })
  items: OrderItem[];

  /** To be paid at the branch, VAT included. */
  @Column(decimalColumn({ default: 0 }))
  total: number;

  /** What the discounts took off. */
  @Column(decimalColumn({ default: 0 }))
  savings: number;

  @Column({ type: 'varchar', length: 10, nullable: true })
  cancelledBy: CancelledBy | null;

  @Index()
  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @Column({ type: 'timestamptz', nullable: true })
  readyAt: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  completedAt: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  cancelledAt: Date | null;
}
