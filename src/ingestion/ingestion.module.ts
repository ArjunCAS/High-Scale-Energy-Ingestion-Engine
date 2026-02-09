import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { IngestionController } from './ingestion.controller';
import { IngestionService } from './ingestion.service';
import { MeterReadingHistory } from './entities/meter-reading-history.entity';
import { VehicleReadingHistory } from './entities/vehicle-reading-history.entity';
import { MeterLiveStatus } from './entities/meter-live-status.entity';
import { VehicleLiveStatus } from './entities/vehicle-live-status.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      MeterReadingHistory,
      VehicleReadingHistory,
      MeterLiveStatus,
      VehicleLiveStatus,
    ]),
  ],
  controllers: [IngestionController],
  providers: [IngestionService],
  exports: [TypeOrmModule],
})
export class IngestionModule {}
