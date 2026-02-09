import { Entity, Column, UpdateDateColumn, PrimaryColumn } from 'typeorm';

/**
 * Hot Store: One row per vehicle, always reflects the latest reading.
 * UPSERTed on every ingestion to provide instant dashboard lookups.
 */
@Entity('vehicle_live_status')
export class VehicleLiveStatus {
  @PrimaryColumn()
  vehicleId: string;

  @Column({ nullable: true })
  meterId: string;

  @Column('decimal', { precision: 5, scale: 2 })
  soc: number;

  @Column('decimal', { precision: 12, scale: 4 })
  kwhDeliveredDc: number;

  @Column('decimal', { precision: 6, scale: 2 })
  batteryTemp: number;

  @Column({ type: 'timestamptz' })
  lastTimestamp: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
