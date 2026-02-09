import { IsString, IsNumber, IsDateString, IsNotEmpty, Min } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class MeterReadingDto {
  @ApiProperty({ example: 'METER-001', description: 'Smart meter identifier' })
  @IsString()
  @IsNotEmpty()
  meterId: string;

  @ApiProperty({ example: 45.123, description: 'AC energy consumed from grid (kWh)' })
  @IsNumber()
  @Min(0)
  kwhConsumedAc: number;

  @ApiProperty({ example: 230.5, description: 'Grid voltage reading' })
  @IsNumber()
  @Min(0)
  voltage: number;

  @ApiProperty({ example: '2026-02-09T10:00:00Z', description: 'Reading timestamp from device' })
  @IsDateString()
  timestamp: string;
}
