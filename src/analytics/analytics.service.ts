import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { VehicleReadingHistory } from '../ingestion/entities/vehicle-reading-history.entity';
import { MeterReadingHistory } from '../ingestion/entities/meter-reading-history.entity';
import { VehicleLiveStatus } from '../ingestion/entities/vehicle-live-status.entity';

@Injectable()
export class AnalyticsService {
  constructor(
    @InjectRepository(VehicleReadingHistory)
    private vehicleHistoryRepo: Repository<VehicleReadingHistory>,

    @InjectRepository(MeterReadingHistory)
    private meterHistoryRepo: Repository<MeterReadingHistory>,

    @InjectRepository(VehicleLiveStatus)
    private vehicleLiveRepo: Repository<VehicleLiveStatus>,
  ) {}

  /**
   * Returns a 24-hour performance summary for a given vehicle:
   * - Total AC consumed vs DC delivered
   * - Efficiency ratio (DC/AC) with <85% alert
   * - Average battery temperature
   *
   * Uses composite indexes on (deviceId, timestamp) for index-only scans.
   */
  async getVehiclePerformance(vehicleId: string) {
    const vehicleLive = await this.vehicleLiveRepo.findOne({
      where: { vehicleId },
    });

    if (!vehicleLive) {
      throw new NotFoundException(
        `Vehicle ${vehicleId} not found. No telemetry data has been received for this vehicle.`,
      );
    }

    const meterId = vehicleLive.meterId;
    const now = new Date();
    const twentyFourHoursAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);

    // Aggregate 24h vehicle DC stats (index scan on vehicleId + timestamp)
    const vehicleStats = await this.vehicleHistoryRepo
      .createQueryBuilder('v')
      .select('SUM(v.kwhDeliveredDc)', 'totalDcDelivered')
      .addSelect('AVG(v.batteryTemp)', 'avgBatteryTemp')
      .addSelect('COUNT(*)', 'readingCount')
      .where('v.vehicleId = :vehicleId', { vehicleId })
      .andWhere('v.timestamp >= :since', { since: twentyFourHoursAgo })
      .getRawOne();

    // Aggregate 24h meter AC stats if a meter is linked (index scan on meterId + timestamp)
    let meterStats: { totalAcConsumed: string | null; meterReadingCount: string } =
      { totalAcConsumed: null, meterReadingCount: '0' };

    if (meterId) {
      const result = await this.meterHistoryRepo
        .createQueryBuilder('m')
        .select('SUM(m.kwhConsumedAc)', 'totalAcConsumed')
        .addSelect('COUNT(*)', 'meterReadingCount')
        .where('m.meterId = :meterId', { meterId })
        .andWhere('m.timestamp >= :since', { since: twentyFourHoursAgo })
        .getRawOne();
      if (result) {
        meterStats = result;
      }
    }

    const totalDc = parseFloat(vehicleStats.totalDcDelivered) || 0;
    const totalAc = parseFloat(meterStats.totalAcConsumed ?? '0') || 0;
    const efficiencyRatio = totalAc > 0 ? totalDc / totalAc : null;

    return {
      vehicleId,
      meterId: meterId || 'not_linked',
      period: {
        from: twentyFourHoursAgo.toISOString(),
        to: now.toISOString(),
      },
      energy: {
        totalAcConsumedKwh: Math.round(totalAc * 10000) / 10000,
        totalDcDeliveredKwh: Math.round(totalDc * 10000) / 10000,
        efficiencyRatio: efficiencyRatio
          ? Math.round(efficiencyRatio * 10000) / 10000
          : null,
        efficiencyPercent: efficiencyRatio
          ? Math.round(efficiencyRatio * 10000) / 100
          : null,
      },
      battery: {
        avgTemperatureCelsius:
          Math.round(parseFloat(vehicleStats.avgBatteryTemp) * 100) / 100 || null,
        currentSoc: parseFloat(String(vehicleLive.soc)),
      },
      meta: {
        vehicleReadings: parseInt(vehicleStats.readingCount),
        meterReadings: parseInt(meterStats.meterReadingCount),
        alert:
          efficiencyRatio !== null && efficiencyRatio < 0.85
            ? 'LOW_EFFICIENCY: Below 85% threshold. Possible hardware fault or energy leakage.'
            : null,
      },
    };
  }
}
