import { Entity, PrimaryGeneratedColumn, Column, Index, CreateDateColumn } from 'typeorm';

/**
 * Cold Store: Append-only historical table for vehicle/EV readings.
 * Every reading is INSERTed (never updated) to build an audit trail.
 */
@Entity('vehicle_readings_history')
@Index('idx_vehicle_history_vehicle_timestamp', ['vehicleId', 'timestamp'])
export class VehicleReadingHistory {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  vehicleId: string;

  @Column('decimal', { precision: 5, scale: 2 })
  soc: number;

  @Column('decimal', { precision: 12, scale: 4 })
  kwhDeliveredDc: number;

  @Column('decimal', { precision: 6, scale: 2 })
  batteryTemp: number;

  @Column({ type: 'timestamptz' })
  timestamp: Date;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
