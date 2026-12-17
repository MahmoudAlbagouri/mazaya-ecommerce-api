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

/** The tree is two levels deep. */
@Entity('categories')
export class Category {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ unique: true })
  slug: string;

  /** Relative upload path of the picture on the category tile. */
  @Column({ type: 'varchar', nullable: true })
  image: string | null;

  @Column({ default: true })
  isActive: boolean;

  /** Gives the category a row of products on the home page. */
  @Column({ default: true })
  showInHome: boolean;

  @Column({ type: 'int', default: 0 })
  order: number;

  @Index()
  @Column({ type: 'uuid', nullable: true })
  parentId: string | null;

  @ManyToOne(() => Category, (category) => category.children, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'parentId' })
  parent: Category | null;

  @OneToMany(() => Category, (category) => category.parent)
  children: Category[];

  @OneToMany(() => CategoryTranslation, (t) => t.category, { cascade: true })
  translations: CategoryTranslation[];

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}

@Entity('category_translations')
export class CategoryTranslation {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ length: 5 })
  languageCode: string;

  @Column({ length: 150 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Index()
  @ManyToOne(() => Category, (category) => category.translations, {
    onDelete: 'CASCADE',
    orphanedRowAction: 'delete',
  })
  category: Category;
}
