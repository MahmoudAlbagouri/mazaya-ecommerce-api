import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { decimalColumn } from '../../../common/utils/decimal.transformer';
import { Category } from '../../categories/entities/category.entity';

/** One thing on the shelf. Another size or scent is another product. */
@Entity('products')
export class Product {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ unique: true })
  slug: string;

  /** Barcode or shelf code, for whoever prepares the order. */
  @Column({ type: 'varchar', length: 64, nullable: true, unique: true })
  sku: string | null;

  /** What the customer pays includes VAT. */
  @Column(decimalColumn({ default: 0 }))
  price: number;

  /** Counts only when it is above zero and below `price`. */
  @Column(decimalColumn({ nullable: true }))
  discountPrice: number | null;

  @Column({ type: 'int', default: 0 })
  stock: number;

  @Column({ default: true })
  isActive: boolean;

  // --- Media (relative upload paths) ---
  @Column()
  mainImage: string;

  @Column('text', { array: true, default: [] })
  gallery: string[];

  // --- Relations ---
  @Index()
  @Column({ type: 'uuid', nullable: true })
  categoryId: string | null;

  @ManyToOne(() => Category, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'categoryId' })
  category: Category | null;

  @OneToMany(() => ProductTranslation, (t) => t.product, { cascade: true })
  translations: ProductTranslation[];

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}

@Entity('product_translations')
export class ProductTranslation {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ length: 5 })
  languageCode: string;

  @Column({ length: 200 })
  name: string;

  /** "3 لتر", "750 مل", "12 حبة". */
  @Column({ type: 'varchar', length: 60, nullable: true })
  size: string | null;

  @Column({ type: 'varchar', length: 100, nullable: true })
  brand: string | null;

  /** One or two sentences: the card, search engines, link previews. */
  @Column({ type: 'varchar', length: 400, nullable: true })
  summary: string | null;

  /** The full text of the product page; one paragraph or bullet per line. */
  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Index()
  @ManyToOne(() => Product, (product) => product.translations, {
    onDelete: 'CASCADE',
    orphanedRowAction: 'delete',
  })
  product: Product;
}
