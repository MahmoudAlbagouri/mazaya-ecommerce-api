import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
} from 'typeorm';

/** A wide picture on the home page, optionally leading somewhere. */
@Entity('banners')
export class Banner {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  image: string;

  /** Taller picture for phones; the wide one is used when missing. */
  @Column({ type: 'varchar', nullable: true })
  mobileImage: string | null;

  /** Describes the picture to screen readers and search engines. */
  @Column({ length: 150 })
  titleAr: string;

  @Column({ type: 'varchar', length: 150, nullable: true })
  titleEn: string | null;

  /** A page of the store (`/category/x`) or a full address. */
  @Column({ type: 'varchar', length: 500, nullable: true })
  link: string | null;

  @Column({ type: 'int', default: 0 })
  order: number;

  @Column({ default: true })
  isActive: boolean;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
