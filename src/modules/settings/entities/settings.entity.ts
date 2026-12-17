import { Column, Entity, PrimaryColumn, UpdateDateColumn } from 'typeorm';
import { decimalColumn } from '../../../common/utils/decimal.transformer';

export const SETTINGS_ID = 1;

/**
 * Everything about the branch, edited from the dashboard. A single row; empty
 * fields are simply not shown, so the store never displays invented details.
 */
@Entity('settings')
export class Settings {
  @PrimaryColumn({ type: 'int', default: SETTINGS_ID })
  id: number;

  // --- Branch ---
  @Column({ type: 'varchar', length: 120, nullable: true })
  branchNameAr: string | null;

  @Column({ type: 'varchar', length: 120, nullable: true })
  branchNameEn: string | null;

  @Column({ type: 'varchar', length: 300, nullable: true })
  addressAr: string | null;

  @Column({ type: 'varchar', length: 300, nullable: true })
  addressEn: string | null;

  @Column({ type: 'varchar', length: 200, nullable: true })
  hoursAr: string | null;

  @Column({ type: 'varchar', length: 200, nullable: true })
  hoursEn: string | null;

  /** Link the "directions" button opens (Google Maps). */
  @Column({ type: 'varchar', length: 500, nullable: true })
  mapUrl: string | null;

  // --- Contact ---
  @Column({ type: 'varchar', length: 20, nullable: true })
  phone: string | null;

  @Column({ type: 'varchar', length: 20, nullable: true })
  whatsapp: string | null;

  @Column({ type: 'varchar', length: 300, nullable: true })
  instagram: string | null;

  @Column({ type: 'varchar', length: 300, nullable: true })
  tiktok: string | null;

  @Column({ type: 'varchar', length: 300, nullable: true })
  snapchat: string | null;

  @Column({ type: 'varchar', length: 300, nullable: true })
  x: string | null;

  // --- Ordering ---
  /** Off: the catalog stays open but nothing can be ordered. */
  @Column({ default: true })
  acceptingOrders: boolean;

  /** "Ready within an hour"; shown next to the order button and on the order. */
  @Column({ type: 'varchar', length: 120, nullable: true })
  prepTimeAr: string | null;

  @Column({ type: 'varchar', length: 120, nullable: true })
  prepTimeEn: string | null;

  @Column(decimalColumn({ default: 0 }))
  minOrder: number;

  /** One line above the header. */
  @Column({ type: 'varchar', length: 160, nullable: true })
  announcementAr: string | null;

  @Column({ type: 'varchar', length: 160, nullable: true })
  announcementEn: string | null;

  // --- Legal (shown in the footer) ---
  @Column({ type: 'varchar', length: 30, nullable: true })
  commercialRegister: string | null;

  @Column({ type: 'varchar', length: 30, nullable: true })
  vatNumber: string | null;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
