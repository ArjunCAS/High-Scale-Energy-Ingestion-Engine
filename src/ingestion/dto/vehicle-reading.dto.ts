import { IsString, IsNumber, IsDateString, IsNotEmpty, Min, Max, IsOptional } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class VehicleReadingDto {
  @ApiProperty({ example: 'VH-001', description: 'Vehicle/EV identifier' })
  @IsString()
  @IsNotEmpty()
  vehicleId: string;

  @ApiProperty({ example: 82.5, description: 'State of Charge - battery percentage (0-100)' })
  @IsNumber()
  @Min(0)
  @Max(100)
  soc: number;

  @ApiProperty({ example: 38.75, description: 'DC energy delivered to battery (kWh)' })
  @IsNumber()
  @Min(0)
  kwhDeliveredDc: number;

  @ApiProperty({ example: 32.1, description: 'Battery temperature in Celsius' })
  @IsNumber()
  batteryTemp: number;

  @ApiProperty({ example: '2026-02-09T10:00:00Z', description: 'Reading timestamp from device' })
  @IsDateString()
  timestamp: string;

  @ApiProperty({ example: 'METER-001', description: 'Associated meter ID for AC/DC correlation', required: false })
  @IsString()
  @IsOptional()
  meterId?: string;
}
