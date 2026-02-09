import { Entity, Column, UpdateDateColumn, PrimaryColumn } from 'typeorm';

/**
 * Hot Store: One row per meter, always reflects the latest reading.
 * UPSERTed on every ingestion to provide instant dashboard lookups.
 */
@Entity('meter_live_status')
export class MeterLiveStatus {
  @PrimaryColumn()
  meterId: string;

  @Column('decimal', { precision: 12, scale: 4 })
  kwhConsumedAc: number;

  @Column('decimal', { precision: 8, scale: 2 })
  voltage: number;

  @Column({ type: 'timestamptz' })
  lastTimestamp: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
