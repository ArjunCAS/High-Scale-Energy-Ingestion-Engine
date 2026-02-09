import {
  Controller,
  Post,
  Body,
  HttpCode,
  HttpStatus,
  ParseArrayPipe,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBody } from '@nestjs/swagger';
import { IngestionService } from './ingestion.service';
import { MeterReadingDto } from './dto/meter-reading.dto';
import { VehicleReadingDto } from './dto/vehicle-reading.dto';

@ApiTags('Ingestion')
@Controller('ingest')
export class IngestionController {
  constructor(private readonly ingestionService: IngestionService) {}

  @Post('meter')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Ingest a single smart meter reading' })
  async ingestMeter(@Body() dto: MeterReadingDto) {
    return this.ingestionService.ingestMeterReading(dto);
  }

  @Post('meter/batch')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Ingest a batch of smart meter readings' })
  @ApiBody({ type: [MeterReadingDto] })
  async ingestMeterBatch(
    @Body(new ParseArrayPipe({ items: MeterReadingDto }))
    dtos: MeterReadingDto[],
  ) {
    return this.ingestionService.ingestMeterReadingsBatch(dtos);
  }

  @Post('vehicle')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Ingest a single EV/vehicle reading' })
  async ingestVehicle(@Body() dto: VehicleReadingDto) {
    return this.ingestionService.ingestVehicleReading(dto);
  }

  @Post('vehicle/batch')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Ingest a batch of EV/vehicle readings' })
  @ApiBody({ type: [VehicleReadingDto] })
  async ingestVehicleBatch(
    @Body(new ParseArrayPipe({ items: VehicleReadingDto }))
    dtos: VehicleReadingDto[],
  ) {
    return this.ingestionService.ingestVehicleReadingsBatch(dtos);
  }
}
