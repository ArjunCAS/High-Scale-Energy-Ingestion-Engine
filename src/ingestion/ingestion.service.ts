import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { MeterReadingHistory } from './entities/meter-reading-history.entity';
import { VehicleReadingHistory } from './entities/vehicle-reading-history.entity';
import { MeterLiveStatus } from './entities/meter-live-status.entity';
import { VehicleLiveStatus } from './entities/vehicle-live-status.entity';
import { MeterReadingDto } from './dto/meter-reading.dto';
import { VehicleReadingDto } from './dto/vehicle-reading.dto';

@Injectable()
export class IngestionService {
  constructor(
    @InjectRepository(MeterReadingHistory)
    private meterHistoryRepo: Repository<MeterReadingHistory>,

    @InjectRepository(VehicleReadingHistory)
    private vehicleHistoryRepo: Repository<VehicleReadingHistory>,

    @InjectRepository(MeterLiveStatus)
    private meterLiveRepo: Repository<MeterLiveStatus>,

    @InjectRepository(VehicleLiveStatus)
    private vehicleLiveRepo: Repository<VehicleLiveStatus>,
  ) {}

  /**
   * Dual-write a meter reading to both history (INSERT) and live status (UPSERT).
   */
  async ingestMeterReading(dto: MeterReadingDto) {
    const timestamp = new Date(dto.timestamp);

    const historyRecord = this.meterHistoryRepo.create({
      meterId: dto.meterId,
      kwhConsumedAc: dto.kwhConsumedAc,
      voltage: dto.voltage,
      timestamp,
    });

    await Promise.all([
      this.meterHistoryRepo.save(historyRecord),
      this.meterLiveRepo.upsert(
        {
          meterId: dto.meterId,
          kwhConsumedAc: dto.kwhConsumedAc,
          voltage: dto.voltage,
          lastTimestamp: timestamp,
        },
        ['meterId'],
      ),
    ]);

    return { status: 'ok', meterId: dto.meterId, timestamp: dto.timestamp };
  }

  /**
   * Dual-write a vehicle reading to both history (INSERT) and live status (UPSERT).
   */
  async ingestVehicleReading(dto: VehicleReadingDto) {
    const timestamp = new Date(dto.timestamp);

    const historyRecord = this.vehicleHistoryRepo.create({
      vehicleId: dto.vehicleId,
      soc: dto.soc,
      kwhDeliveredDc: dto.kwhDeliveredDc,
      batteryTemp: dto.batteryTemp,
      timestamp,
    });

    const liveData: Partial<VehicleLiveStatus> = {
      vehicleId: dto.vehicleId,
      soc: dto.soc,
      kwhDeliveredDc: dto.kwhDeliveredDc,
      batteryTemp: dto.batteryTemp,
      lastTimestamp: timestamp,
    };

    if (dto.meterId) {
      liveData.meterId = dto.meterId;
    }

    await Promise.all([
      this.vehicleHistoryRepo.save(historyRecord),
      this.vehicleLiveRepo.upsert(liveData, ['vehicleId']),
    ]);

    return { status: 'ok', vehicleId: dto.vehicleId, timestamp: dto.timestamp };
  }

  /**
   * Batch ingest meter readings.
   * All readings are INSERTed into history; only the latest per meter is UPSERTed into live.
   */
  async ingestMeterReadingsBatch(dtos: MeterReadingDto[]) {
    const historyRecords = dtos.map((dto) =>
      this.meterHistoryRepo.create({
        meterId: dto.meterId,
        kwhConsumedAc: dto.kwhConsumedAc,
        voltage: dto.voltage,
        timestamp: new Date(dto.timestamp),
      }),
    );

    // Deduplicate: keep only the latest reading per meterId for the live UPSERT,
    // since PostgreSQL's ON CONFLICT cannot update the same row twice in one statement.
    const latestByMeter = new Map<string, MeterReadingDto>();
    for (const dto of dtos) {
      const existing = latestByMeter.get(dto.meterId);
      if (!existing || new Date(dto.timestamp) > new Date(existing.timestamp)) {
        latestByMeter.set(dto.meterId, dto);
      }
    }
    const liveRecords = Array.from(latestByMeter.values()).map((dto) => ({
      meterId: dto.meterId,
      kwhConsumedAc: dto.kwhConsumedAc,
      voltage: dto.voltage,
      lastTimestamp: new Date(dto.timestamp),
    }));

    await Promise.all([
      this.meterHistoryRepo.save(historyRecords),
      this.meterLiveRepo.upsert(liveRecords, ['meterId']),
    ]);

    return { status: 'ok', count: dtos.length };
  }

  /**
   * Batch ingest vehicle readings.
   * All readings are INSERTed into history; only the latest per vehicle is UPSERTed into live.
   */
  async ingestVehicleReadingsBatch(dtos: VehicleReadingDto[]) {
    const historyRecords = dtos.map((dto) =>
      this.vehicleHistoryRepo.create({
        vehicleId: dto.vehicleId,
        soc: dto.soc,
        kwhDeliveredDc: dto.kwhDeliveredDc,
        batteryTemp: dto.batteryTemp,
        timestamp: new Date(dto.timestamp),
      }),
    );

    const latestByVehicle = new Map<string, VehicleReadingDto>();
    for (const dto of dtos) {
      const existing = latestByVehicle.get(dto.vehicleId);
      if (!existing || new Date(dto.timestamp) > new Date(existing.timestamp)) {
        latestByVehicle.set(dto.vehicleId, dto);
      }
    }
    const liveRecords = Array.from(latestByVehicle.values()).map((dto) => {
      const record: Partial<VehicleLiveStatus> = {
        vehicleId: dto.vehicleId,
        soc: dto.soc,
        kwhDeliveredDc: dto.kwhDeliveredDc,
        batteryTemp: dto.batteryTemp,
        lastTimestamp: new Date(dto.timestamp),
      };
      if (dto.meterId) record.meterId = dto.meterId;
      return record;
    });

    await Promise.all([
      this.vehicleHistoryRepo.save(historyRecords),
      this.vehicleLiveRepo.upsert(liveRecords, ['vehicleId']),
    ]);

    return { status: 'ok', count: dtos.length };
  }
}
