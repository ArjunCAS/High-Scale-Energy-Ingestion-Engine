import { Entity, PrimaryGeneratedColumn, Column, Index, CreateDateColumn } from 'typeorm';

/**
 * Cold Store: Append-only historical table for meter readings.
 * Every reading is INSERTed (never updated) to build an audit trail.
 */
@Entity('meter_readings_history')
@Index('idx_meter_history_meter_timestamp', ['meterId', 'timestamp'])
export class MeterReadingHistory {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  meterId: string;

  @Column('decimal', { precision: 12, scale: 4 })
  kwhConsumedAc: number;

  @Column('decimal', { precision: 8, scale: 2 })
  voltage: number;

  @Column({ type: 'timestamptz' })
  timestamp: Date;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
